import type { ElectiveType, Session, SlotTime } from '../api/types.ts';

/** Índice 1 = lunes, como los entrega la API. */
export const DAYS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** «Lun». */
export const shortDay = (day: number): string => DAYS[day].slice(0, 3);
/**
 * «Lun, lunes»: nombre de un botón que muestra «Lun». Quien lo maneja con la voz dice lo que ve, y un lector de pantalla lee el
 * día completo.
 */
export const dayLabel = (day: number): string => `${shortDay(day)}, ${DAYS[day].toLowerCase()}`;
/** «7:00». */
export const hour = (value: number): string => `${value}:00`;
/** «7:00 a 9:00». */
export const hourRange = ({ startHour, endHour }: SlotTime): string => `${hour(startHour)} a ${hour(endHour)}`;

/** «Lun 7:00 a 9:00». */
export const slotText = (slot: SlotTime): string => `${shortDay(slot.day)} ${hourRange(slot)}`;

/** «Lunes de 7:00 a 9:00», para leer en voz alta. */
export const slotSpoken = (slot: SlotTime): string => `${DAYS[slot.day]} de ${hourRange(slot)}`;

/** «Sede Macarena A, Aula 301»; omite lo que falte. */
export const placeText = ({ campus, room }: Session): string => [campus?.name, room].filter(Boolean).join(', ');

/** «1 materia», «3 materias». `many` es para los plurales que no se forman con una s al final. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** «Lun», «Lun y Mié», «Lun, Mié y Vie», «Química e Ingeniería». */
export const joined = (words: string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${/^h?i(?!e)/.test(fold(words.at(-1)!)) ? 'e' : 'y'} ${words.at(-1)}`;

/** 0 créditos significa que la oferta no los trae (R072). */
export function creditsText(credits: number): string {
  return credits > 0 ? plural(credits, 'crédito') : 'Créditos sin registrar';
}

/** null si es obligatoria o si no se sabe el tipo. */
export function electiveText(type: ElectiveType | null): string | null {
  if (type === 'INTRINSECA') return 'Electiva intrínseca';
  if (type === 'EXTRINSECA') return 'Electiva extrínseca';
  if (type === 'PROPEDEUTICA') return 'Propedéutica';
  return null;
}

/** Aclara los tipos que no se explican solos. null si el nombre basta. */
export const electiveNote = (type: ElectiveType | null): string | null =>
  type === 'PROPEDEUTICA' ? 'Opcional para el título de tecnólogo y necesaria para seguir a la ingeniería.' : null;

/** «5 de enero de 2027». */
export function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** «5 de enero de 2027, 3:05 p. m.». */
export function momentText(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' });
}

/** Texto sin tildes ni mayúsculas, para comparar. */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Parte un texto en tramos y marca los que coinciden con la búsqueda, sin distinguir tildes ni mayúsculas. Mira
 * hasta seis palabras, como la API, y no marca las de una o dos letras.
 */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const chars = Array.from(text.normalize('NFC'));
  const folded = chars.map((char) => fold(char).charAt(0));
  const hits = new Array<boolean>(chars.length).fill(false);
  for (const term of query.trim().split(/\s+/).filter((word) => word.length > 2).slice(0, 6)) {
    const needle = Array.from(fold(term));
    for (let at = 0; at + needle.length <= folded.length; at++) {
      if (needle.every((char, index) => folded[at + index] === char)) hits.fill(true, at, at + needle.length);
    }
  }
  const parts: { text: string; hit: boolean }[] = [];
  chars.forEach((char, index) => {
    const last = parts.at(-1);
    if (last && last.hit === hits[index]) last.text += char;
    else parts.push({ text: char, hit: hits[index] });
  });
  return parts;
}
