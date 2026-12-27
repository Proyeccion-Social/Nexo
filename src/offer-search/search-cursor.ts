/** Cursor de la búsqueda (D059): la huella de los filtros y la última materia entregada. */
import { createHash } from 'node:crypto';
import { LAST_POSITION } from '../catalog/plan-members.js';

/** En caracteres. Alcanza de sobra para los nombres de la oferta: uno más largo no es de Nexo y se rechaza sin abrirlo. */
export const CURSOR_MAX_LENGTH = 1024;
/** Sube cuando cambia el orden de los resultados: un cursor de antes seguiría en un lugar equivocado. */
const CURSOR_VERSION = 3;

/** Una materia en el orden de los resultados: por plan, y en cada lugar por nombre y código. */
export interface SearchPosition {
  /** `position` de `planMembers`, o 0 si la lista va por nombre. */
  rank: number;
  name: string;
  code: string;
}

/** Huella de los filtros ya normalizados. El orden de las claves no influye. */
export function fingerprint(filters: Record<string, unknown>): string {
  const sorted = Object.keys(filters).sort()
    .filter((key) => filters[key] !== undefined)
    .map((key) => [key, filters[key]]);
  return createHash('sha256').update(JSON.stringify(sorted)).digest('base64url');
}

/** @param filters la huella que da `fingerprint`. */
export function encodeCursor(filters: string, { rank, name, code }: SearchPosition): string {
  return Buffer.from(JSON.stringify([CURSOR_VERSION, filters, rank, name, code])).toString('base64url');
}

/** Posición guardada en el cursor; null si está mal formado o se obtuvo con otros filtros. */
export function decodeCursor(cursor: string, filters: string): SearchPosition | null {
  if (cursor.length > CURSOR_MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  let data: unknown;
  try { data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); } catch { return null; }
  if (!Array.isArray(data) || data.length !== 5) return null;
  const [version, of, rank, name, code] = data as unknown[];
  if (version !== CURSOR_VERSION || of !== filters || !Number.isInteger(rank) || (rank as number) < 0 || (rank as number) > LAST_POSITION
    || typeof name !== 'string' || typeof code !== 'string' || name.includes('\0') || code.includes('\0')) return null;
  return { rank: rank as number, name, code };
}
