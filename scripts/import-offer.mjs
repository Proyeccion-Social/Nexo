// Carga la oferta desde los PDF de horarios, sin pasar por la interfaz.
// Uso: pnpm run db:import-offer <semestre> [--activate] [--prune] <archivo.pdf | carpeta>...
// --prune retira grupos ausentes; úsalo solo con todos los PDF del semestre.
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { PythonProcessExtractor } from '../dist/offer/extractor.js';
import { importOffer } from '../dist/offer/offer-import.js';
import { withDatabase } from './lib/pg-executor.mjs';

const args = process.argv.slice(2);
const activate = args.includes('--activate');
const prune = args.includes('--prune');
const [semester, ...inputs] = args.filter((arg) => !arg.startsWith('--'));
const url = process.env.DATABASE_URL;

async function pdfs(input) {
  const path = resolve(input);
  if (!(await stat(path)).isDirectory()) return [path];
  return (await readdir(path)).filter((name) => name.toLowerCase().endsWith('.pdf')).map((name) => join(path, name));
}

if (!url || !/^\d{4}-[13]$/.test(semester ?? '') || inputs.length === 0) {
  console.error('Define DATABASE_URL. Uso: pnpm run db:import-offer 2026-1 [--activate] <pdf o carpeta>...');
  process.exitCode = 1;
} else {
  try {
    const files = (await Promise.all(inputs.map(pdfs))).flat();
    console.log(`Procesando ${files.length} PDF; puede tardar varios minutos…`);
    const pdfFiles = await Promise.all(files.map(async (path) => ({ name: basename(path), content: await readFile(path) })));
    const raw = await new PythonProcessExtractor().extract(pdfFiles);
    console.log(await withDatabase(url, (sql) => importOffer(sql, semester, raw, activate, prune)));
  } catch (error) {
    console.error('No se pudo cargar la oferta:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
