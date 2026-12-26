import { createHash } from 'node:crypto';
import type { GroupRow, SessionRow } from './offer-normalize.js';

/** Horas de una clase, sin su lugar. */
export type Hours = Pick<SessionRow, 'day' | 'startHour' | 'endHour'>;

/** Grupo que ya está en la base, con lo que hace falta para reconocerlo. */
export interface KnownGroup {
  id: number;
  /** Código interno de su materia. */
  subject: string;
  code: string;
  sessions: Hours[];
}

/** Código nuevo para un grupo que ya está en la base. */
export interface Rename { id: number; code: string }

/** Lo que Nexo agrega a un código: `-S…` si el PDF no trae ninguno, y `~…` si lo repite en la misma materia. */
const ADDED = /(-S|~)[0-9a-f]{6}$/;

/** Si el código lo completó Nexo, y no es tal como lo trae el PDF. */
export const isCompleted = (code: string): boolean => ADDED.test(code);

/** Materia y código sin lo que agrega Nexo: es igual en los grupos que el PDF no distingue. */
const familyOf = ({ subject, code }: { subject: string; code: string }): string =>
  `${subject}|${code.replace(ADDED, (_, kind: string) => (kind === '~' ? '' : kind))}`;

/** Horas de la semana. Es igual aunque una clase esté partida en varias por cambiar de salón. */
function hoursKey(sessions: Hours[]): string {
  const hours = sessions.flatMap(({ day, startHour, endHour }) =>
    Array.from({ length: endHour - startHour }, (_, index) => day * 100 + startHour + index));
  return [...new Set(hours)].sort((a, b) => a - b).join();
}

/** Horas y lugares de un grupo: dos con el mismo texto son el mismo, repetido en los archivos. */
export const sessionsKey = (sessions: SessionRow[]): string =>
  sessions.map(({ day, startHour, endHour, campus, room }) => [day, startHour, endHour, campus, room].join('-')).join('|');

const shortHash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 6);

/** Grupo como lo trae el PDF; `code` es null si no le puso ninguno. */
export type UncodedGroup = Omit<GroupRow, 'code'> & { code: string | null };

/**
 * Da a cada grupo su código definitivo (D195). El que falta o se repite se completa con las horas del grupo, y no con sus
 * salones ni con el orden de los archivos: así no cambia si la universidad corrige un salón. Los salones cuentan solo si otro
 * grupo de los que no se distinguen tiene las mismas horas.
 *
 * @param groups sin repetidos según `sessionsKey`.
 */
export function withCodes(groups: UncodedGroup[]): GroupRow[] {
  const used = new Set<string>();
  return groups.map((group) => ({ group, hours: hoursKey(group.sessions), all: sessionsKey(group.sessions) }))
    .sort((a, b) => a.group.subject.localeCompare(b.group.subject) || (a.group.code ?? '').localeCompare(b.group.code ?? '')
      || a.hours.localeCompare(b.hours) || a.all.localeCompare(b.all))
    .map(({ group, hours, all }) => {
      const completed = (text: string): string => (group.code === null ? `${group.career}-S` : `${group.code}~`) + shortHash(text);
      const free = (code: string): boolean => !used.has(`${group.subject}|${code}`);
      const code = group.code !== null && free(group.code) ? group.code : free(completed(hours)) ? completed(hours) : completed(all);
      used.add(`${group.subject}|${code}`);
      return { ...group, code };
    });
}

function byFamilyAndHours<T extends { subject: string; code: string; sessions: Hours[] }>(groups: T[]): Map<string, T[]> {
  const found = new Map<string, T[]>();
  for (const group of groups) {
    const key = `${familyOf(group)}|${hoursKey(group.sessions)}`;
    found.set(key, [...found.get(key) ?? [], group]);
  }
  return found;
}

/**
 * Reconoce, por su materia y sus horas, los grupos con código de Nexo que ya estaban en la base, para que una carga con los
 * salones corregidos no cree otros (R169). Solo decide cuando hay uno solo de cada lado.
 *
 * @param offered los grupos de los archivos.
 * @param known los de la base en ese semestre.
 * @returns los códigos por cambiar en la base, que dos grupos pueden intercambiar entre sí, y los grupos de los archivos.
 */
export function recognize(offered: GroupRow[], known: KnownGroup[]): { renames: Rename[]; groups: GroupRow[] } {
  const before = byFamilyAndHours(known);
  const pairs = new Map<KnownGroup, GroupRow>();
  for (const [key, same] of byFamilyAndHours(offered)) {
    const candidates = before.get(key) ?? [];
    if (same.length === 1 && candidates.length === 1) pairs.set(candidates[0], same[0]);
  }
  const holders = new Map(known.map((group) => [`${group.subject}|${group.code}`, group]));
  const kept = new Map<GroupRow, string>();
  // Se repite porque un grupo que no cambia de código deja ocupado el suyo, que otro podía estar esperando.
  for (let settled = false; !settled;) {
    settled = true;
    for (const [group, target] of pairs) {
      const holder = holders.get(`${target.subject}|${target.code}`);
      if (!holder || holder === group || pairs.has(holder)) continue;
      // Lo ocupa un grupo que no viene en los archivos, como cuando se sube solo una parte de los PDF: cada uno sigue con el suyo.
      pairs.delete(group);
      kept.set(target, group.code);
      settled = false;
    }
  }
  const renames = [...pairs].filter(([group, target]) => group.code !== target.code).map(([{ id }, { code }]): Rename => ({ id, code }));
  return { renames, groups: offered.map((group) => ({ ...group, code: kept.get(group) ?? group.code })) };
}
