import type { Block, Entry, Schedule, Session, SlotTime } from '../api/types.ts';

/** Clase o bloque que se dibuja en el calendario, en la imagen y en la impresión. */
export interface CalendarItem extends SlotTime {
  key: string;
  color: string;
  title: string;
  detail: string;
  /** Vacío en los bloques personales. */
  place: string;
  /** De dónde sale: siempre está `entry` o `block`, nunca los dos. */
  entry?: Entry;
  block?: Block;
}

/** «Calle 40 · Aula 301»: sin las palabras que ya se entienden, para que quepa en una columna. */
export function shortPlace({ campus, room }: Session): string {
  const name = campus?.name.replace(/^(Sede|Edificio) /, '').replace(/^Ingeniería \((.*)\)$/, '$1');
  return [name, room].filter(Boolean).join(' · ');
}

/** Un elemento por cada clase de la semana y por cada bloque personal. */
export function calendarItems({ entries, blocks }: Pick<Schedule, 'entries' | 'blocks'>): CalendarItem[] {
  return [
    ...entries.flatMap((entry) => entry.group.sessions.map((session, index) => ({
      key: `g${entry.subject.id}-${index}`, entry, color: entry.color, title: entry.subject.name,
      detail: `Grupo ${entry.group.code}`, place: shortPlace(session),
      day: session.day, startHour: session.startHour, endHour: session.endHour,
    }))),
    ...blocks.map((block) => ({
      key: `b${block.id}`, block, color: block.color, title: block.label, detail: 'Bloque personal', place: '',
      day: block.day, startHour: block.startHour, endHour: block.endHour,
    })),
  ];
}
