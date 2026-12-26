// Carga en DATABASE_URL los planes de estudio de data/study-plans/, con sus carreras y los electivos extrínsecos (R168).
// Uso: pnpm run db:import-plans [plan-<carrera>-<número>.csv]...
// Sin archivos carga todos los planes. No pregunta nada: cada caso queda con la opción que la pantalla sugiere.
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importAllPlans, LIST_FILES, loadableFiles, readPlanLists } from '../dist/offer/all-plans-import.js';
import { withDatabase } from './lib/pg-executor.mjs';

const DATA = fileURLToPath(new URL('../data/study-plans/', import.meta.url));
const requested = process.argv.slice(2);
const url = process.env.DATABASE_URL;

const planName = ({ code, number }) => `${code}-${number}`;
/** Título con el total y un renglón por elemento; nada si no hay. */
const section = (title, items) => { if (items.length) console.log(`\n${title} (${items.length}):\n${items.map((item) => `  ${item}`).join('\n')}`); };
/** Cada materia una vez, aunque esté en varios planes. */
const subjects = (title, refs) => {
  const plans = new Map();
  for (const { career, number, code, name } of refs) {
    const key = `${code} ${name}`;
    plans.set(key, [...(plans.get(key) ?? []), number === null ? career : planName({ code: career, number })]);
  }
  section(title, [...plans].map(([subject, list]) => `${subject}: ${list.slice(0, 4).join(', ')}${list.length > 4 ? ` y ${list.length - 4} más` : ''}`));
};
/** Con todos los planes son miles: un renglón por carrera, solo con los códigos. */
const codes = (title, refs) => {
  const careers = new Map();
  for (const { career, code } of refs) careers.set(career, (careers.get(career) ?? new Set()).add(code));
  const total = new Set(refs.map(({ code }) => code)).size;
  if (total) console.log(`\n${title} (${total}):\n${[...careers].map(([career, list]) => `  ${career}: ${[...list].join(', ')}`).join('\n')}`);
};
const describe = ({ line, message }, file) => `${file}${line === null ? '' : `, línea ${line}`}: ${message}`;
const describeCase = (file) => ({ line, message, options, chosen }) =>
  `${describe({ line, message }, file)} → ${options.find(({ value }) => value === chosen).text}.`;

function print({ careers, electives, semester, plans, failed, excluded, subjects: pending }) {
  codes(`Materias de los planes que no se ofrecen en ${semester}`, pending.notOffered);
  subjects('Materias de la carrera que no están en ningún plan', pending.inNoPlan);
  subjects('Materias sin tipo', pending.withoutType);
  const unknown = plans.flatMap(({ plan, warnings }) => warnings.filter(({ kind }) => kind === 'UNKNOWN_PREREQUISITE')
    .map((warning) => describe(warning, planName(plan))));
  section('Prerrequisitos que no se guardaron', unknown);
  const cases = [...electives.cases.map(describeCase(LIST_FILES.electives)), ...plans.flatMap(({ plan, cases: list }) => list.map(describeCase(planName(plan))))];
  section('Cómo se resolvió cada caso', cases);
  section('Carreras repetidas que se conservan', careers.kept.map(({ code, repeats, reason }) => `${code} repite a ${repeats}: ${reason}.`));
  section('Planes que no se cargan', excluded.map(({ file, reason }) => `${file}: ${reason}`));
  section('Archivos que no se pudieron cargar', failed.flatMap(({ file, errors }) => errors.map((error) => describe(error, file))));

  const sum = (key) => plans.reduce((total, { totals }) => total + totals[key], 0);
  const list = (codes) => (codes.length ? `${codes.length} (${codes.join(', ')})` : 'ninguna');
  console.log(`
Carreras agregadas: ${list(careers.added)}. Corregidas: ${list(careers.changed)}. Repetidas que se quitaron: ${list(careers.removed)}.
Electivos extrínsecos: ${electives.loaded}.
Planes cargados: ${plans.length}. Materias que entran: ${sum('added')}, cambian: ${sum('changed')}, salen: ${sum('removed')}, siguen igual: ${sum('unchanged')}.
Archivos que no se pudieron cargar: ${failed.length}.`);
  if (semester === null) console.log('No hay un semestre activo: no se sabe qué materias se ofrecen.');
}

if (!url) {
  console.error('Define DATABASE_URL. Uso: pnpm run db:import-plans [plan-<carrera>-<número>.csv]...');
  process.exitCode = 1;
} else {
  try {
    const [careers, plans, electives] = await Promise.all([LIST_FILES.careers, LIST_FILES.plans, LIST_FILES.electives].map((name) => readFile(resolve(DATA, name))));
    const lists = readPlanLists({ careers, plans, electives });
    const paths = requested.length ? requested.map((path) => resolve(path)) : loadableFiles(lists.plans).map((name) => resolve(DATA, name));
    const files = await Promise.all(paths.map(async (path) => ({ name: basename(path), content: await readFile(path) })));
    const report = await withDatabase(url, (sql) => importAllPlans(sql, lists, files, requested.length > 0));
    print(report);
    if (report.failed.length) process.exitCode = 1;
  } catch (error) {
    const missing = error?.code === 'ENOENT' ? `no existe el archivo ${error.path}` : null;
    console.error('No se pudieron cargar los planes:', missing ?? (error instanceof Error ? error.message : error));
    process.exitCode = 1;
  }
}
