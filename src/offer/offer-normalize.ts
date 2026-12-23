import { createHash } from 'node:crypto';

/** Convierte la salida del extractor (data.json de NEXO-UD) a las filas de Nexo. */
export interface RawSubject {
  codigo: string;
  nombre: string;
  facultad: string;
  carrera: string;
  carrera_codigo: string;
  grupos: { grupo: string; docente: string; horarios: { dia: string; horaInicio: number; horaFin: number; ubicacion: string }[] }[];
}

export interface SessionRow { day: number; startHour: number; endHour: number; campus: string | null; room: string }
export interface GroupRow { subject: string; career: string; code: string; teacher: string; sessions: SessionRow[] }
export interface Offer {
  plans: { code: string; name: string; faculty: string }[];
  subjects: { code: string; name: string }[];
  planSubjects: { plan: string; subject: string }[];
  groups: GroupRow[];
}

const DAYS = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO', 'DOMINGO'];

/** El PDF trae la sede como prefijo de la ubicación; se asocia a las sedes de referencia. */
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

export function campusFor(location: string): string | null {
  return CAMPUSES.find(([pattern]) => pattern.test(location.toUpperCase()))?.[1] ?? null;
}

/** Une horas seguidas del mismo día y salón (el PDF lista una fila por hora). */
function sessionsFrom(horarios: RawSubject['grupos'][number]['horarios']): SessionRow[] {
  const rows = horarios.flatMap((h) => {
    const day = DAYS.indexOf(String(h.dia).toUpperCase()) + 1;
    const [start, end] = [Number(h.horaInicio), Number(h.horaFin)];
    if (!day || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || start >= end) return [];
    const room = clip(h.ubicacion, 255);
    return [{ day, startHour: start, endHour: end, campus: campusFor(room), room }];
  }).sort((a, b) => a.day - b.day || a.startHour - b.startHour);
  const merged: SessionRow[] = [];
  for (const row of rows) {
    const last = merged.at(-1);
    if (last && last.day === row.day && last.room === row.room && row.startHour <= last.endHour) {
      last.endHour = Math.max(last.endHour, row.endHour);
    } else merged.push(row);
  }
  return merged;
}

const signature = (sessions: SessionRow[]) => sessions.map((s) => `${s.day}-${s.startHour}-${s.endHour}-${s.room}`).join('|');

export function normalizeOffer(raw: RawSubject[]): Offer {
  const plans = new Map<string, Offer['plans'][number]>();
  const subjects = new Map<string, Offer['subjects'][number]>();
  const planSubjects = new Map<string, Offer['planSubjects'][number]>();
  const candidates = new Map<string, Omit<GroupRow, 'code'> & { rawCode: string; signature: string }>();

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
      // Los grupos sin código ("IMPL-n") se identifican por su horario para que la recarga sea estable.
      const rawCode = String(group.grupo).startsWith('IMPL') ? `${career}-S` : clip(group.grupo, 13);
      const key = `${code}|${rawCode}|${signature(sessions)}`;
      candidates.set(key, { subject: code, career, rawCode, signature: signature(sessions),
        teacher: clip(group.docente, 255) || 'POR ASIGNAR', sessions });
    }
  }

  const used = new Map<string, number>();
  const groups = [...candidates.values()]
    .sort((a, b) => `${a.subject}|${a.rawCode}|${a.signature}`.localeCompare(`${b.subject}|${b.rawCode}|${b.signature}`))
    .map(({ rawCode, signature, ...group }): GroupRow => {
      const key = `${group.subject}|${rawCode}`;
      const count = (used.get(key) ?? 0) + 1;
      used.set(key, count);
      // El sufijo sale del horario, no del orden: no cambia si se sube solo una parte de los PDF.
      const hash = createHash('sha256').update(signature).digest('hex').slice(0, 6);
      const code = rawCode.endsWith('-S') ? `${rawCode}${hash}` : count === 1 ? rawCode : `${rawCode}~${hash}`;
      return { ...group, code };
    });
  return { plans: [...plans.values()], subjects: [...subjects.values()], planSubjects: [...planSubjects.values()], groups };
}
