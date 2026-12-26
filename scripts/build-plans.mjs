// Arma los CSV de data/study-plans/ con las páginas guardadas del SGA (R167). No usa la base de datos ni entra al SGA.
// Uso: pnpm run plans:build <carpeta de páginas>
// Los archivos de data/study-plans/ los escribe este comando: lo que se cambie a mano en ellos se pierde la próxima vez.
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { parseCareers } from '../dist/offer/plan-lists.js';
import { planFiles } from '../dist/study-plans/plan-files.js';
import { normalizePlans } from '../dist/study-plans/plan-normalize.js';
import { PythonPlanReader } from '../dist/study-plans/plan-reader.js';

const DATA = new URL('../data/study-plans/', import.meta.url);
const [folder, ...extra] = process.argv.slice(2);

const count = (items, key) => {
  const totals = new Map();
  for (const item of items) totals.set(key(item), (totals.get(key(item)) ?? 0) + 1);
  return [...totals].map(([name, total]) => `${name} ${total}`).join(', ') || 'ninguno';
};

if (!folder || extra.length) {
  console.error('Uso: pnpm run plans:build <carpeta de páginas>');
  process.exitCode = 1;
} else {
  try {
    const current = parseCareers(await readFile(new URL('carreras.csv', DATA)));
    if (current.errors.length) throw new Error(`carreras.csv, línea ${current.errors[0].line}: ${current.errors[0].message}`);
    const result = normalizePlans(await new PythonPlanReader().read(folder), current.careers);
    const files = planFiles(result);
    // Hasta aquí no se ha escrito nada: si algo falla antes, los archivos que había siguen iguales.
    for (const [name, content] of files) await writeFile(new URL(name, DATA), content);
    const old = (await readdir(DATA)).filter((name) => /^plan-.+\.csv$/.test(name) && !files.has(name));
    for (const name of old) await rm(new URL(name, DATA));
    // La semilla de carreras sale de carreras.csv (D178).
    await import('./generate-demo-seed.mjs');

    console.log(`Carreras: ${result.careers.length} (${count(result.careers, ({ kind }) => kind ?? 'SIN CLASE')}).`);
    console.log(`Planes: ${result.plans.length} (${count(result.plans, ({ state }) => state)}); ${result.plans.filter((plan) => plan.current).length} vigentes.`);
    for (const plan of result.plans.filter(({ state }) => state !== 'LISTO')) {
      console.log(`  ${plan.career}-${plan.number}: ${plan.state}, ${plan.read} de ${plan.declared ?? 'sin'} créditos declarados. ${plan.detail ?? ''}`.trimEnd());
    }
    console.log(`Electivos extrínsecos: ${result.electives.length}.`);
    console.log(`Avisos: ${count(result.notices, ({ kind }) => kind)}. Están en avisos.csv y no hay que hacer nada con ellos.`);
    if (old.length) console.log(`Se quitaron: ${old.join(', ')}.`);
  } catch (error) {
    console.error('No se armaron los planes:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
