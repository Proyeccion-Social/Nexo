/** Cursor de la búsqueda (D059): la huella de los filtros y la última materia entregada. */
import { createHash } from 'node:crypto';

export const CURSOR_MAX_LENGTH = 1024;

export interface SearchPosition {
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

export function encodeCursor(filters: string, { rank, name, code }: SearchPosition): string {
  return Buffer.from(JSON.stringify([1, filters, rank, name, code])).toString('base64url');
}

/** Posición guardada en el cursor; null si está mal formado o se obtuvo con otros filtros. */
export function decodeCursor(cursor: string, filters: string): SearchPosition | null {
  if (cursor.length > CURSOR_MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  let data: unknown;
  try { data = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); } catch { return null; }
  if (!Array.isArray(data) || data.length !== 5) return null;
  const [version, of, rank, name, code] = data as unknown[];
  if (version !== 1 || of !== filters || !Number.isInteger(rank) || (rank as number) < 0 || (rank as number) > 200
    || typeof name !== 'string' || typeof code !== 'string' || name.includes('\0') || code.includes('\0')) return null;
  return { rank: rank as number, name, code };
}
