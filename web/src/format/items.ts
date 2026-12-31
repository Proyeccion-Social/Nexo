import type { Block, Entry, Group, Schedule, Session, SlotTime } from '../api/types.ts';
import { hour } from './text.ts';

/** Lo que dice una clase o un bloque, cada cosa en su línea. */
export interface ItemText {
  title: string;
  /** «Grupo 020-81 · Macarena A». */
  detail: string;
  /**
   * «Salón 301», o una línea por cada cambio de salón: «6:00 Aula 804», «7:00 Aula 101». Vacía en los bloques personales y en
   * las clases que no lo traen.
   */
  rooms: string[];
}

/** Clase o bloque que se dibuja en el calendario, en la imagen y en la impresión. */
export interface CalendarItem extends SlotTime, ItemText {
  key: string;
  color: string;
  /** De dónde sale: siempre está `entry` o `block`, nunca los dos. */
  entry?: Entry;
  block?: Block;
  /** Aclaración al comparar dos horarios: «Solo aquí» u «Otro grupo». */
  note?: string;
  /** Resaltado un momento, porque se cruza con lo que se quiso elegir. */
  struck?: boolean;
}

/** «Macarena A», «Calle 40»: sin las palabras que ya se entienden, para que quepa en una columna. */
export const shortCampus = (name: string): string => name.replace(/^(Sede|Edificio) /, '').replace(/^Ingeniería \((.*)\)$/, '$1');

/** Une las palabras con un espacio que no se parte, para que «Grupo» no quede lejos de su código. */
const together = (text: string): string => text.replaceAll(' ', '\u00a0');

/** Une cada número con la palabra de antes: «Calle 40» no se parte, y un nombre largo sí puede pasar a otra línea. */
const withNumber = (text: string): string => text.replace(/ (?=\d)/g, '\u00a0');

/** Une las dos últimas palabras de un salón si la última es un número o una letra suelta: «Aula 804», «Bloque B». */
const roomText = (room: string): string => room.replace(/ (?=(?:\S*\d\S*|\S{1,2})$)/, '\u00a0');

/** Lo que escribe la carga de la oferta cuando el PDF no trae ni la sede ni el salón. */
const PENDING = 'POR ASIGNAR';

/** Clase como se dibuja: una sola aunque el PDF la traiga en varias, por horas. */
export interface Meeting extends SlotTime {
  /** Las que la forman, en orden y sin horas libres entre ellas. */
  parts: Session[];
}

/** Junta las clases de un grupo que van seguidas el mismo día, aunque cambien de salón (D198). */
export function meetings(sessions: Session[]): Meeting[] {
  const joined: Meeting[] = [];
  for (const part of sessions.toSorted((a, b) => a.day - b.day || a.startHour - b.startHour)) {
    const last = joined.at(-1);
    if (last?.day === part.day && last.endHour === part.startHour) {
      last.endHour = part.endHour;
      last.parts.push(part);
    } else {
      joined.push({ day: part.day, startHour: part.startHour, endHour: part.endHour, parts: [part] });
    }
  }
  return joined;
}

/**
 * Texto de una clase. El salón va aparte porque es lo que más se busca y nunca se omite. La sede va junto al grupo si es una
 * sola; si cambia de una hora a otra, va con cada salón.
 *
 * @param parts las clases seguidas que se dibujan juntas.
 */
export function sessionText(subject: string, group: Group, parts: Session[]): ItemText {
  const campusOf = ({ campus }: Session): string | null => campus && withNumber(shortCampus(campus.name));
  // Una hora por asignar no cambia de sede. Una con salón y sin sede sí: es de una que Nexo no conoce, y la dice el salón.
  const campuses = new Set(parts.filter(({ campus, room }) => campus || (room && room !== PENDING)).map(campusOf));
  const several = campuses.size > 1;
  const places = parts.map((part) => ({ startHour: part.startHour, text: [several && campusOf(part), roomText(part.room)].filter(Boolean).join(', ') }));
  const changes = places.filter(({ text }, index) => index === 0 || text !== places[index - 1].text);
  return {
    title: subject,
    detail: [together(`Grupo ${group.code}`), !several && [...campuses][0]].filter(Boolean).join(' · '),
    rooms: changes.length > 1
      ? changes.map(({ startHour, text }) => `${hour(startHour)} ${text || 'Sin salón'}`)
      : changes.map(({ text }) => text).filter(Boolean),
  };
}

/** Un elemento por cada clase de la semana y por cada bloque personal. */
export function calendarItems({ entries, blocks }: Pick<Schedule, 'entries' | 'blocks'>): CalendarItem[] {
  return [
    ...entries.flatMap((entry) => meetings(entry.group.sessions).map(({ day, startHour, endHour, parts }, index) => ({
      key: `g${entry.subject.id}-${index}`, entry, color: entry.color, ...sessionText(entry.subject.name, entry.group, parts), day, startHour, endHour,
    }))),
    ...blocks.map((block) => ({
      key: `b${block.id}`, block, color: block.color, title: block.label, detail: 'Bloque personal', rooms: [],
      day: block.day, startHour: block.startHour, endHour: block.endHour,
    })),
  ];
}

/** Identifica una materia entre lo que se dibuja en el calendario; las actividades tienen su propia clave. */
export const subjectKey = (subjectId: number): string => `s${subjectId}`;
/** Lo mismo de un bloque personal: todos los de una actividad tienen el nombre y el color iguales. */
export const blockOwner = ({ label, color }: Pick<Block, 'label' | 'color'>): string => `b${color} ${label}`;
