import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const SCRIPTS = fileURLToPath(new URL('../../scripts/', import.meta.url));

/** PYTHON_BIN, o el entorno virtual del extractor de horarios, o el Python del sistema. */
function pythonBinary(): string {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venv = join(SCRIPTS, 'pdf-extractor/.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (existsSync(venv)) return venv;
  return process.platform === 'win32' ? 'python' : 'python3';
}

/**
 * PROVISIONAL (D018), solo para correr en local: ejecuta un script de `scripts/` como subproceso, sin shell y sin heredar
 * secretos del servidor.
 *
 * @throws el error de `execFile`, con `stderr`, si el script no termina bien o pasa de 15 minutos.
 */
export async function runPython(script: string, args: string[]): Promise<void> {
  const env: NodeJS.ProcessEnv = { PYTHONIOENCODING: 'utf-8' };
  for (const name of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME']) if (process.env[name]) env[name] = process.env[name];
  await promisify(execFile)(pythonBinary(), [join(SCRIPTS, script), ...args], { env, timeout: 15 * 60_000, maxBuffer: 20 * 1024 * 1024 });
}
