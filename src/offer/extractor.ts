import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RawSubject } from './offer-normalize.js';
import { runPython } from './python-process.js';

export const OFFER_EXTRACTOR = Symbol('OFFER_EXTRACTOR');

/** Un PDF de horarios: el nombre solo sirve para mensajes; el contenido son los bytes del archivo. */
export interface OfferPdf { name: string; content: Buffer }

/**
 * Convierte PDF de horarios en asignaturas crudas con el formato del parser de NEXO-UD (D012).
 * La importación depende solo de esta interfaz: el adaptador local usa un subproceso y la
 * feature 15 lo cambiará por una llamada HTTP a la función Python, sin tocar normalize ni import.
 */
export interface OfferExtractor {
  /** @throws Error con un mensaje para quien sube los archivos, si alguno no se puede leer. */
  extract(files: OfferPdf[]): Promise<RawSubject[]>;
}

/** Código con el que extractor_horarios.py avisa que un PDF no trae los títulos de la tabla (MISSING_COLUMNS_EXIT). */
const MISSING_COLUMNS_EXIT = 3;

/** Explica a quien sube los PDF por qué falló la lectura. Recibe el error de `runPython`. */
export function extractionFailure(error: unknown): Error {
  return new Error((error as { code?: unknown } | null)?.code === MISSING_COLUMNS_EXIT
    ? 'El PDF no trae las columnas de sede, edificio, salón y docente. Descarga otra vez el horario oficial.'
    : 'No se pudo procesar el PDF. Verifica que sea un horario válido y que Python y pdfplumber estén instalados.');
}

/**
 * PROVISIONAL (D018), solo para correr en local: ejecuta extractor_horarios.py como subproceso.
 * Los temporales viven y mueren aquí.
 */
export class PythonProcessExtractor implements OfferExtractor {
  async extract(files: OfferPdf[]): Promise<RawSubject[]> {
    const directory = await mkdtemp(join(tmpdir(), 'nexo-offer-'));
    try {
      // Los nombres en disco los elige el servidor, nunca el cliente.
      const paths = await Promise.all(files.map(async (file, index) => {
        const path = join(directory, `horario-${index}.pdf`);
        await writeFile(path, file.content);
        return path;
      }));
      const output = join(directory, 'data.json');
      try {
        await runPython('pdf-extractor/extractor_horarios.py', [...paths, '--out', output]);
      } catch (error) {
        console.error('Extractor de horarios:', error instanceof Error ? error.message : error);
        throw extractionFailure(error);
      }
      return JSON.parse(await readFile(output, 'utf8')) as RawSubject[];
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
