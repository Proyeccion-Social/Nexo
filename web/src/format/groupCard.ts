import type { Group, Session, SlotTime } from '../api/types.ts';
import { shortCampus } from './items.ts';
import { hourRange, joined, shortDay } from './text.ts';

/** Clase con su docente. Hoy la oferta trae uno solo por grupo; si algún día trae uno por clase, basta con llenarlo. */
type TaughtSession = Session & { teacher?: string };

/** Clases de un mismo docente en una misma sede. */
interface Place {
  /** null si la oferta no trae la sede. */
  campus: string | null;
  /** Una por cada clase de la semana. El salón queda vacío si la oferta no lo trae. */
  classes: (SlotTime & { room: string })[];
  /** Se buscó por sede y esta no es ninguna de las pedidas. */
  other?: true;
}

/** Parte de la tarjeta de un grupo: un docente y lo que dicta. */
export interface GroupPart {
  teacher: string;
  places: Place[];
}

const inOrder = <T extends SlotTime>(slots: T[]): T[] => [...slots].sort((a, b) => a.day - b.day || a.startHour - b.startHour);

/**
 * Convierte un grupo en las partes de su tarjeta. El docente y la sede que comparten varias clases se dicen una sola vez, y
 * cada clase conserva su línea con su salón. Una clase repetida en la oferta sale una vez.
 */
export function groupParts({ teacher, sessions }: { teacher: string; sessions: TaughtSession[] }): GroupPart[] {
  const parts: GroupPart[] = [];
  for (const { day, startHour, endHour, campus, room, campusStatus, teacher: own = teacher } of inOrder(sessions)) {
    let part = parts.find((known) => known.teacher === own);
    if (!part) parts.push(part = { teacher: own, places: [] });
    const name = campus?.name ?? null;
    let place = part.places.find((known) => known.campus === name);
    if (!place) part.places.push(place = { campus: name, classes: [], ...(campusStatus === 'OTHER' && { other: true as const }) });
    const repeated = place.classes.some((known) =>
      known.day === day && known.startHour === startHour && known.endHour === endHour && known.room === room);
    if (!repeated) place.classes.push({ day, startHour, endHour, room });
  }
  return parts;
}

/** Los días de cada par de horas, en orden: «Lun y Mié» con «8:00 a 10:00». */
export function daysByHours(slots: SlotTime[]): { days: string; hours: string }[] {
  const lines = new Map<string, Set<string>>();
  for (const slot of inOrder(slots)) {
    const range = hourRange(slot);
    lines.set(range, (lines.get(range) ?? new Set()).add(shortDay(slot.day)));
  }
  return [...lines].map(([hours, days]) => ({ days: joined([...days]), hours }));
}

/** «Lun y Mié 8:00 a 10:00»: una línea por cada par de horas, con todos sus días. */
export const hoursSummary = (slots: SlotTime[]): string[] => daysByHours(slots).map(({ days, hours }) => `${days} ${hours}`);

/**
 * «Lun y Mié 8:00 a 10:00 · Macarena A, Salón 301»: una línea por cada par de horas y lugar, con todos sus días. Es para
 * donde hay poco espacio, como la tabla. El salón de cada clase siempre sale.
 */
export function classLines(sessions: Session[]): string[] {
  const lines = new Map<string, Set<string>>();
  for (const session of inOrder(sessions)) {
    const { campus, room } = session;
    const place = [campus && shortCampus(campus.name), room || 'Sin salón'].filter(Boolean).join(', ');
    const text = `${hourRange(session)} · ${place}`;
    lines.set(text, (lines.get(text) ?? new Set()).add(shortDay(session.day)));
  }
  return [...lines].map(([text, days]) => `${joined([...days])} ${text}`);
}

/** Todos los docentes de un grupo, para la ficha cerrada y la impresión. */
export const teachersOf = (group: Pick<Group, 'teacher' | 'sessions'>): string => joined(groupParts(group).map(({ teacher }) => teacher));
