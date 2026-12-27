/** Reglas de la búsqueda de la oferta (HOR-02) que no necesitan base de datos. */
import type { PlannedBlock, PlannedGroup } from '../planner/domain/schedule.js';

export type TimeBand = 'MANANA' | 'TARDE' | 'NOCHE';

/** Parte de la lista en la que sale una materia: su semestre, las electivas o las que no tienen semestre (R177). */
export type Section = number | 'ELECTIVES' | 'UNPLACED';

/** @param rank el lugar de `planMembers`, que explica cada número. null si la lista no se separa por semestres. */
export function sectionOf(rank: number): Section | null {
  if (rank === 0) return null;
  if (rank < 100) return rank;
  return rank === 100 ? 'ELECTIVES' : 'UNPLACED';
}

/** Hora en que empieza y en que termina cada franja; la última no se incluye. */
export const TIME_BANDS: Record<TimeBand, readonly [number, number]> = {
  MANANA: [6, 12], TARDE: [12, 18], NOCHE: [18, 22],
};

/** Las franjas elegidas, uniendo las contiguas: una sesión de 11 a 13 cabe en mañana más tarde (R030). */
export function bandRanges(bands: TimeBand[]): { a: number; b: number }[] {
  const ranges: { a: number; b: number }[] = [];
  for (const [a, b] of bands.map((band) => TIME_BANDS[band]).sort((x, y) => x[0] - y[0])) {
    const last = ranges.at(-1);
    if (last && a <= last.b) last.b = Math.max(last.b, b);
    else ranges.push({ a, b });
  }
  return ranges;
}

/** `020-81` es el código completo; `81`, solo el número, en cualquier proyecto. */
export function groupTerm(value: string): { full: boolean; value: string } {
  return { full: value.includes('-'), value };
}

/** `día-inicio-fin`, como viaja un bloque personal en la URL. El DTO ya validó la forma. */
export function parseBlock(text: string): { day: number; startHour: number; endHour: number } {
  const [day, startHour, endHour] = text.split('-').map(Number);
  return { day, startHour, endHour };
}

/** Tramo ocupado de un horario. Los de una materia no cuentan para sus propios grupos; los bloques, siempre. */
export interface BusySlot {
  subject: number | null;
  day: number;
  a: number;
  z: number;
}

/** Lo que un horario ya tiene ocupado, para descartar los grupos que se cruzan con él. */
export function busySlots(schedule: { groups: PlannedGroup[]; blocks: PlannedBlock[] }): BusySlot[] {
  return [
    ...schedule.groups.flatMap((group) => group.sessions.map((session) => (
      { subject: group.subjectId, day: session.day, a: session.startHour, z: session.endHour }))),
    ...schedule.blocks.map((block) => ({ subject: null, day: block.day, a: block.startHour, z: block.endHour })),
  ];
}
