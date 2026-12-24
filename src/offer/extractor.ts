import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { RawSubject } from './offer-normalize.js';

export const OFFER_EXTRACTOR = Symbol('OFFER_EXTRACTOR');

/** Un PDF de horarios: el nombre solo sirve para mensajes; el contenido son los bytes del archivo. */
export interface OfferPdf { name: string; content: Buffer }

/**
 * Convierte PDF de horarios en asignaturas crudas con el formato del parser de NEXO-UD (D012).
 * La importación depende solo de esta interfaz: el adaptador local usa un subproceso y la
 * feature 15 lo cambiará por una llamada HTTP a la función Python, sin tocar normalize ni import.
 */
export interface OfferExtractor {
  extract(files: OfferPdf[]): Promise<RawSubject[]>;
}

const EXTRACTOR_DIR = fileURLToPath(new URL('../../scripts/pdf-extractor/', import.meta.url));

/** PYTHON_BIN, o el entorno virtual del extractor, o el Python del sistema. */
function pythonBinary(): string {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venv = join(EXTRACTOR_DIR, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (existsSync(venv)) return venv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

/**
 * PROVISIONAL (D018), solo para correr en local: ejecuta extractor_horarios.py como subproceso,
 * sin shell y sin heredar secretos del servidor. Los temporales viven y mueren aquí.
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
      const env: NodeJS.ProcessEnv = { PYTHONIOENCODING: 'utf-8' };
      for (const name of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME']) if (process.env[name]) env[name] = process.env[name];
      try {
        await promisify(execFile)(pythonBinary(), [join(EXTRACTOR_DIR, 'extractor_horarios.py'), ...paths, '--out', output],
          { env, timeout: 15 * 60_000, maxBuffer: 20 * 1024 * 1024 });
      } catch (error) {
        console.error('Extractor de horarios:', error instanceof Error ? error.message : error);
        throw new Error('No se pudo procesar el PDF. Verifica que sea un horario válido y que Python y pdfplumber estén instalados.');
      }
      return JSON.parse(await readFile(output, 'utf8')) as RawSubject[];
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
