/** Lectura y escritura de los CSV de planes de estudio (R135, D161, D173). Sin base de datos ni reglas del plan. */
import type { ElectiveType } from '../catalog/catalog.types.js';

export type { ElectiveType };

/** Fila válida; null es «sin dato». */
export interface PlanRow {
  line: number;
  code: string;
  name: string | null;
  snies: string | null;
  credits: number | null;
  level: number | null;
  type: ElectiveType | null;
  prerequisites: string[] | null;
}

export interface LineError { line: number; message: string }
/** Un CSV ya leído. Una fila con errores no está en `rows`. */
export interface PlanFile { rows: PlanRow[]; errors: LineError[] }

/** Filas de un CSV ya separadas por columna. Con un error de estructura no trae filas y el error lleva la línea 1. */
export interface Table<C extends string> {
  rows: { line: number; cell: (name: C) => string }[];
  errors: LineError[];
}

const COLUMNS = ['codigo', 'nombre', 'snies', 'creditos', 'semestre', 'tipo', 'prerrequisitos'] as const;
type Column = typeof COLUMNS[number];

const MAX_ROWS = 1000;
const CODE = /^[A-Za-z0-9-]{1,20}$/;
const TYPES: readonly string[] = ['NINGUNA', 'INTRINSECA', 'EXTRINSECA', 'PROPEDEUTICA'];

/** Sin tildes, mayúsculas ni espacios repetidos, para comparar textos escritos a mano. */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const failed = (line: number, message: string) => ({ rows: [], errors: [{ line, message }] });

/**
 * Lee un CSV que debe tener exactamente estas columnas, en cualquier orden y con coma o punto y coma. Una fila con celdas
 * de más o de menos es un error de esa línea; las demás se leen. `item` es cómo se llaman las filas en los mensajes.
 */
export function readTable<C extends string>(content: Uint8Array, names: readonly C[], item = 'asignaturas'): Table<C> {
  let text: string;
  try {
    // `fatal` rechaza otra codificación en lugar de cambiar las tildes por símbolos. También quita el BOM.
    text = new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    return failed(1, 'El archivo no está en UTF-8. En Excel, guárdalo como «CSV UTF-8 (delimitado por comas)».');
  }
  const separator = text.trimStart().split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
  const { records, openQuote } = split(text, separator);
  if (openQuote) return failed(openQuote, 'Hay unas comillas que no se cierran.');

  const [header, ...rest] = records;
  const cells = header?.cells ?? [];
  // Sin las celdas vacías del final, que Excel añade a todas las filas.
  const columns = cells.slice(0, cells.findLastIndex((cell) => cell.trim() !== '') + 1).map(fold);
  const missing = names.filter((name) => !columns.includes(name));
  if (missing.length) return failed(1, `Faltan columnas en la primera línea: ${missing.join(', ')}.`);
  if (columns.length > names.length) return failed(1, `La primera línea debe tener solo estas columnas: ${names.join(', ')}.`);
  if (rest.length === 0) return failed(1, `El archivo no tiene ${item}.`);
  if (rest.length > MAX_ROWS) return failed(1, `El archivo tiene ${rest.length} ${item} y el máximo es ${MAX_ROWS}.`);

  const table: Table<C> = { rows: [], errors: [] };
  for (const { line, cells } of rest) {
    // Una celda de más o de menos corre las demás: sin esto, un semestre podría quedar guardado como créditos.
    if (cells.length !== header.cells.length) {
      table.errors.push({ line, message: cells.length > header.cells.length
        ? 'Hay más datos que columnas. Si un nombre lleva el separador o hay varios prerrequisitos, escribe la celda entre comillas.'
        : `Hay ${cells.length} datos y se esperaban ${header.cells.length}. Deja vacía la celda que no tenga dato, sin quitar el separador.` });
      continue;
    }
    table.rows.push({ line, cell: (name) => cells[columns.indexOf(name)].replace(/\s+/g, ' ').trim() });
  }
  return table;
}

/** Lee el plan y revisa cada celda. No compara con Nexo: eso lo hace `reviewPlans`. */
export function parsePlanCsv(content: Uint8Array): PlanFile {
  const table = readTable(content, COLUMNS);
  const file: PlanFile = { rows: [], errors: [...table.errors] };
  const seen = new Map<string, number>();
  for (const { line, cell } of table.rows) {
    const { row, problems } = readRow(line, cell);
    const previous = seen.get(row.code);
    if (previous) problems.push(`El código ${row.code} ya está en la línea ${previous}.`);
    else if (row.code) seen.set(row.code, line);
    file.errors.push(...problems.map((message) => ({ line, message })));
    if (problems.length === 0) file.rows.push(row);
  }
  file.errors.sort((a, b) => a.line - b.line);
  return file;
}

/**
 * Escribe un CSV que `readTable` lee igual: UTF-8 sin BOM, separado por comas y con saltos de una sola clase, para que los
 * mismos datos den siempre los mismos bytes. `null` es una celda vacía.
 */
export function writeTable<C extends string>(names: readonly C[], rows: readonly Record<C, string | number | null>[]): string {
  const cell = (value: string | number | null) => {
    const text = value === null ? '' : String(value);
    // El punto y coma va entre comillas: Excel en español lo toma como separador.
    return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [names.join(','), ...rows.map((row) => names.map((name) => cell(row[name])).join(','))].map((line) => `${line}\n`).join('');
}

/** `plan-<carrera>-<número>.csv`. Del nombre se sabe a qué plan va el archivo. */
export const planFileName = (career: string, number: number): string => `plan-${career}-${number}.csv`;

/** El contrario de `planFileName`; null si el nombre no dice de qué plan es. */
export function planOfFile(name: string): { code: string; number: number } | null {
  const [, code, number] = /^plan-([0-9a-z]{1,10})-([1-9]\d{0,8})\.csv$/i.exec(name) ?? [];
  return code ? { code: code.toUpperCase(), number: Number(number) } : null;
}

/** El CSV de un plan, en el orden en que llegan las filas. No escribe el número de línea. */
export function writePlanCsv(rows: readonly Omit<PlanRow, 'line'>[]): string {
  return writeTable(COLUMNS, rows.map((row) => ({
    codigo: row.code, nombre: row.name, snies: row.snies, creditos: row.credits, semestre: row.level, tipo: row.type,
    prerrequisitos: row.prerequisites?.join(';') ?? null,
  })));
}

function readRow(line: number, cell: (name: Column) => string): { row: PlanRow; problems: string[] } {
  const problems: string[] = [];
  const text = (name: Column, max: number): string | null => {
    const value = cell(name);
    if (value.length > max) problems.push(`La columna ${name} admite hasta ${max} caracteres.`);
    if (/\p{Cc}/u.test(value)) problems.push(`La columna ${name} tiene caracteres que no se pueden leer.`);
    return value || null;
  };
  const integer = (name: Column, max: number): number | null => {
    const value = cell(name);
    if (!value) return null;
    if (/^\d{1,2}$/.test(value) && Number(value) >= 1 && Number(value) <= max) return Number(value);
    problems.push(`La columna ${name} debe ser un número entero de 1 a ${max}, y dice «${value.slice(0, 30)}».`);
    return null;
  };

  const code = cell('codigo');
  if (!code) problems.push('Falta el código.');
  else if (!CODE.test(code)) problems.push(`El código «${code.slice(0, 30)}» no es válido: usa solo letras, números y guiones, hasta 20.`);

  const type = fold(cell('tipo')).toUpperCase();
  if (type && !TYPES.includes(type)) problems.push(`El tipo debe ser NINGUNA, INTRINSECA, EXTRINSECA o PROPEDEUTICA, y dice «${cell('tipo').slice(0, 30)}».`);

  const prerequisites = [...new Set(cell('prerrequisitos').split(';').map((item) => item.trim()).filter(Boolean))];
  const invalid = prerequisites.filter((item) => !CODE.test(item));
  if (invalid.length) problems.push(`Los prerrequisitos van separados por punto y coma. No es un código válido: «${invalid[0].slice(0, 30)}».`);

  return { problems, row: {
    line, code, name: text('nombre', 255), snies: text('snies', 30),
    credits: integer('creditos', 30), level: integer('semestre', 12),
    type: (type || null) as ElectiveType | null, prerequisites: prerequisites.length ? prerequisites : null,
  } };
}

/** Separa filas y celdas; cada fila recuerda en qué línea del archivo empieza. Omite las filas vacías. */
function split(text: string, separator: string): { records: { line: number; cells: string[] }[]; openQuote: number | null } {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quote: number | null = null;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some((value) => value.trim() !== '')) records.push({ line: start, cells });
    cells = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\n') line++;
    if (quote !== null) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quote = null;
    } else if (char === '"' && cell.trim() === '') {
      cell = '';
      quote = line;
    } else if (char === separator) {
      cells.push(cell);
      cell = '';
    } else if (char === '\n') {
      endRow();
      start = line;
    } else if (char !== '\r') cell += char;
  }
  endRow();
  return { records, openQuote: quote };
}
