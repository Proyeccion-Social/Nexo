import { sessionsKey, withCodes, type UncodedGroup } from './group-codes.js';

/** Materia de una carrera, como la entrega `OfferExtractor`: textos sin corregir y una fila por cada hora de clase. */
export interface RawSubject {
  codigo: string;
  nombre: string;
  facultad: string;
  carrera: string;
  carrera_codigo: string;
  grupos: { grupo: string; docente: string; horarios: RawHour[] }[];
}

/** Una hora de clase. El lugar viene en tres columnas del PDF, cada una tal como la escribe la universidad (D193). */
export interface RawHour {
  dia: string;
  horaInicio: number;
  horaFin: number;
  sede: string;
  edificio: string;
  salon: string;
}

export interface SessionRow {
  day: number;
  startHour: number;
  endHour: number;
  /** Nombre de la sede en Nexo; null si está por asignar o Nexo no la conoce. */
  campus: string | null;
  /** Edificio y salón, sin repetir la sede. */
  room: string;
}
export interface GroupRow {
  subject: string;
  career: string;
  /** Único en su materia y semestre. Si el PDF no lo trae, o lo repite, lo completa Nexo. */
  code: string;
  teacher: string;
  sessions: SessionRow[];
}
export interface Offer {
  plans: { code: string; name: string; faculty: string }[];
  subjects: { code: string; name: string }[];
  planSubjects: { plan: string; subject: string }[];
  groups: GroupRow[];
}

const DAYS = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];

/** Cómo escribe cada sede el PDF y cuál es en Nexo. */
const CAMPUSES: [RegExp, string][] = [
  [/^CALLE 40\b/, 'Sede Ingeniería (Calle 40)'],
  // Un «MACARENA» sin letra queda sin sede: elegir una de las dos sería inventar el dato (D063).
  [/^MACARENA\s*-\s*A\b/, 'Sede Macarena A'],
  [/^MACARENA\s*-\s*B\b/, 'Sede Macarena B'],
  [/^TECNOLOGICA\b/, 'Sede Tecnológica'],
  [/PORVENIR/, 'Ciudadela Universitaria Bosa Porvenir'],
  [/^ACADEMIA\b|ASAB/, 'Sede ASAB'],
  [/CRISANTO LUQUE/, 'Edificio Crisanto Luque'],
  [/^VIVERO\b/, 'Sede Vivero'],
  [/^CALLE 34\b/, 'Edificio Calle 34'],
  [/^ADUANILLA\b/, 'Aduanilla de Paiba'],
];

const clip = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Sede de Nexo según la columna de sede del PDF; null si está por asignar o no es ninguna de las conocidas. */
export function campusFor(sede: string): string | null {
  return CAMPUSES.find(([pattern]) => pattern.test(sede.toUpperCase()))?.[1] ?? null;
}

const PENDING = 'POR ASIGNAR';

/**
 * Sede y salón de una hora (D194). El salón lleva el edificio solo si no se llama igual que la sede, y el nombre de una sede
 * que Nexo no conoce, para que no se pierda. Lo que está por asignar se dice una sola vez.
 */
export function placeOf({ sede, edificio, salon }: Pick<RawHour, 'sede' | 'edificio' | 'salon'>): Pick<SessionRow, 'campus' | 'room'> {
  const [site, building, room] = [sede, edificio, salon].map((text) => {
    const name = clip(text, 255);
    return name.toUpperCase() === PENDING ? '' : name;
  });
  const campus = campusFor(site);
  const own = building.toUpperCase() === site.toUpperCase() ? '' : building;
  return { campus, room: clip([campus ? '' : site, own, room || PENDING].filter(Boolean).join(' '), 255) };
}

/** Une horas seguidas del mismo día y lugar (el PDF lista una fila por hora). */
function sessionsFrom(horarios: RawSubject['grupos'][number]['horarios']): SessionRow[] {
  const rows = horarios.flatMap((h) => {
    const day = DAYS.indexOf(String(h.dia).toUpperCase()) + 1;
    const [start, end] = [Number(h.horaInicio), Number(h.horaFin)];
    if (!day || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || start >= end) return [];
    return [{ day, startHour: start, endHour: end, ...placeOf(h) }];
  }).sort((a, b) => a.day - b.day || a.startHour - b.startHour);
  const merged: SessionRow[] = [];
  for (const row of rows) {
    const last = merged.at(-1);
    if (last && last.day === row.day && last.campus === row.campus && last.room === row.room && row.startHour <= last.endHour) {
      last.endHour = Math.max(last.endHour, row.endHour);
    } else merged.push(row);
  }
  return merged;
}

/**
 * Convierte lo que entrega el extractor en las filas que se guardan, sin repetidos. Deja por fuera las materias sin código, sin
 * nombre o sin carrera, y los grupos sin ninguna hora válida.
 */
export function normalizeOffer(raw: RawSubject[]): Offer {
  const plans = new Map<string, Offer['plans'][number]>();
  const subjects = new Map<string, Offer['subjects'][number]>();
  const planSubjects = new Map<string, Offer['planSubjects'][number]>();
  const groups = new Map<string, UncodedGroup>();

  for (const item of raw) {
    const code = clip(item.codigo, 20);
    const career = clip(item.carrera_codigo, 10);
    const name = clip(item.nombre, 255);
    if (!code || !career || !name) continue;
    for (const group of item.grupos ?? []) {
      const sessions = sessionsFrom(group.horarios ?? []);
      if (sessions.length === 0) continue;
      subjects.set(code, { code, name });
      plans.set(career, { code: career, name: clip(item.carrera, 255) || `Carrera ${career}`,
        faculty: clip(`Facultad de ${item.facultad}`, 120) });
      planSubjects.set(`${career}|${code}`, { plan: career, subject: code });
      // «IMPL-n» es lo que entrega el extractor cuando el PDF no trae el código del grupo.
      const own = String(group.grupo).startsWith('IMPL') ? null : clip(group.grupo, 13);
      groups.set(`${code}|${own ?? career}|${sessionsKey(sessions)}`, { subject: code, career, code: own,
        teacher: clip(group.docente, 255) || PENDING, sessions });
    }
  }

  return { plans: [...plans.values()], subjects: [...subjects.values()], planSubjects: [...planSubjects.values()],
    groups: withCodes([...groups.values()]) };
}
