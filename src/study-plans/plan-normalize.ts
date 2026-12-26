/**
 * Reglas que convierten las páginas del SGA en los CSV de `data/study-plans/` (R167; D174, D178). Funciones puras: con las
 * mismas páginas y la misma lista de carreras dan siempre lo mismo, y aplicarlas sobre su propio resultado no cambia nada.
 * Ninguna pide una respuesta: lo que no resuelven queda por fuera y sale en los avisos.
 */
import { fold, type ElectiveType, type PlanRow } from '../offer/plan-csv.js';
import type { Career, CareerKind, ListedPlan } from '../offer/plan-lists.js';
import type { RawCareer, RawPlan, RawPlans, RawSection } from './plan-reader.js';

/** Fila que se va a escribir: el número de línea lo da el archivo. */
export type NewPlanRow = Omit<PlanRow, 'line'>;

/**
 * - CARRERA: la lista de carreras no se pudo resolver del todo.
 * - TIPO_DEDUCIDO: el SGA dice «Electivo», sin aclarar cuál.
 * - DATO_SIN_RESOLVER: el reporte se contradice o trae un valor que no sirve, y esa celda queda vacía.
 * - REQUISITO_PROPIO: la materia se exige a sí misma. No se escribe.
 * - REQUISITOS_EN_CIRCULO: se escriben como están.
 * - REQUISITO_SIN_APROBAR: basta con haberla cursado. Se escribe como los demás, porque el CSV no lo distingue.
 * - REQUISITO_SIN_MATERIA: es de una materia que no está en el plan. No hay dónde escribirlo.
 */
export type NoticeKind = 'CARRERA' | 'TIPO_DEDUCIDO' | 'DATO_SIN_RESOLVER' | 'REQUISITO_PROPIO' | 'REQUISITOS_EN_CIRCULO'
  | 'REQUISITO_SIN_APROBAR' | 'REQUISITO_SIN_MATERIA';

/** Fila de `avisos.csv`. Solo informa. */
export interface Notice {
  /** Vacío si es de la lista de electivos extrínsecos. */
  career: string;
  /** null si es de la carrera. */
  number: number | null;
  /** Código de la materia, o null si es de todo el plan. */
  code: string | null;
  kind: NoticeKind;
  detail: string;
}

export interface StudyPlans {
  careers: Career[];
  /** Por carrera y número. */
  plans: ListedPlan[];
  /** Uno por cada plan con materias, en el mismo orden. */
  files: { career: string; number: number; rows: NewPlanRow[] }[];
  electives: NewPlanRow[];
  notices: Notice[];
}

/** Un plan con menos de esta parte de los créditos que declara está incompleto. */
const COMPLETE = 0.9;
/** Los planes de los énfasis de una carrera se crearon juntos: sus números están a menos de esta distancia. */
const SAME_GENERATION = 10;

/** @param nexo la lista de carreras que hay hoy; la que se devuelve la reemplaza. */
export function normalizePlans(raw: RawPlans, nexo: readonly Career[]): StudyPlans {
  const { careers, bySga, notices } = normalizeCareers(raw, nexo);
  const plans: ListedPlan[] = [];
  const files: StudyPlans['files'] = [];
  const perPlan: Notice[] = [];
  for (const source of raw.careers) {
    const career = bySga.get(source.code);
    if (!career) continue;
    const own = raw.plans.filter((plan) => plan.career === source.code);
    const listed = own.map((plan) => describePlan(plan, source, career));
    for (const number of currentPlans(listed, own, source)) listed.find((plan) => plan.number === number)!.current = true;
    plans.push(...listed);
    for (const plan of own) {
      const { rows, notices: found } = planRows(plan, career);
      if (rows.length === 0) continue;
      files.push({ career: career.code, number: plan.number, rows });
      perPlan.push(...found);
    }
  }
  const electives = electiveRows(raw.electives);
  const byPlan = (a: { career: string; number: number | null }, b: typeof a) => byText(a.career, b.career) || a.number! - b.number!;
  return { careers, plans: plans.sort(byPlan), files: files.sort(byPlan), electives: electives.rows,
    notices: [...notices, ...electives.notices, ...perPlan.sort(byPlan)] };
}

// ── Carreras (D178) ─────────────────────────────────────────────────────────────────────────────────────────────────

const CONNECTORS = new Set(['de', 'del', 'en', 'la', 'el', 'los', 'las', 'y', 'e', 'con', 'por']);
/** Unos nombres lo dicen y otros no, para la misma carrera. */
const CYCLES = new Set(['ciclos', 'propedeuticos']);

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const words = (name: string): string[] => fold(name).split(/[^\p{L}\p{N}]+/u)
  .filter((word) => word && !CONNECTORS.has(word) && !CYCLES.has(word));
const withoutParentheses = (name: string): string => name.replace(/\([^)]*\)/g, ' ');
/** «ILUD - Instituto de Lenguas» e «Instituto de Lenguas - ILUD» son el mismo nombre. */
const withoutAcronym = (name: string): string => name.replace(/^\p{Lu}+\s-\s|\s-\s\p{Lu}+\s*$/gu, '');

/** Las mismas palabras y en el mismo orden. Una abreviada vale por la completa: «CONSTRUC. CIVILES». */
const sameWords = (a: string[], b: string[]): boolean => a.length === b.length
  && a.every((word, index) => word.startsWith(b[index]) || b[index].startsWith(word));
/** Si dos nombres son de la misma carrera. Lo que va entre paréntesis no cuenta. */
const sameCareer = (a: string, b: string): boolean => {
  const [first, second] = [a, b].map((name) => words(withoutParentheses(withoutAcronym(name))));
  return first.length > 0 && sameWords(first, second);
};
/** Si dos nombres son del mismo plan: aquí lo que va entre paréntesis sí cuenta, porque puede ser el énfasis. */
const samePlan = (a: string, b: string): boolean => sameWords(words(withoutAcronym(a)), words(withoutAcronym(b)));

const tidy = (name: string): string => name.replace(/\s+/g, ' ').replace(/ \)/g, ')').replace(/[ .]+$/, '').trim();

/** Títulos de los planes de una carrera, del más nuevo al más antiguo. */
const titles = (raw: RawPlans, code: string): string[] => raw.plans.filter((plan) => plan.career === code)
  .sort((a, b) => b.number - a.number).map(({ name }) => tidy(name)).filter(Boolean);

/** El nombre que le da el SGA. La lista viene en mayúsculas y casi sin tildes, así que se toma del título de sus planes. */
function careerName(raw: RawPlans, { code, name }: RawCareer): string {
  const options = titles(raw, code);
  const same = options.find((title) => sameCareer(title, name));
  if (same) return same;
  // El título agrega el énfasis: «Artes Escénicas Opción Teatro Énfasis Actuación».
  const [newest = tidy(name)] = options;
  const parts = newest.split(' ');
  const length = parts.findIndex((_, index) => sameCareer(parts.slice(0, index + 1).join(' '), name));
  return length < 0 ? newest : parts.slice(0, length + 1).join(' ');
}

/**
 * Compara la lista de Nexo con la del SGA. El código de una carrera es siempre el de Nexo, que es con el que la
 * universidad abre los grupos.
 *
 * @returns `bySga`: a qué carrera va cada código del SGA. Una sin facultad conocida no está, y sus planes no se arman.
 */
export function normalizeCareers(raw: RawPlans, nexo: readonly Career[]): { careers: Career[]; bySga: Map<string, Career>; notices: Notice[] } {
  const notices: Notice[] = [];
  const notice = (career: string, detail: string) => notices.push({ career, number: null, code: null, kind: 'CARRERA', detail });
  const inNexo = new Map(nexo.map((career) => [career.code, career]));
  const inSga = new Map(raw.careers.map((career) => [career.code, career]));
  const onlyNexo = nexo.filter(({ code }) => !inSga.has(code));

  // Cada facultad del SGA es la de Nexo que ya tienen sus demás carreras.
  const faculties = new Map<string, Set<string>>();
  for (const { code, faculty } of raw.careers) {
    const known = inNexo.get(code);
    if (known) faculties.set(faculty, (faculties.get(faculty) ?? new Set()).add(known.faculty));
  }

  const result = new Map<string, Career>();
  const bySga = new Map<string, Career>();
  for (const source of raw.careers) {
    const { code, name } = source;
    const known = inNexo.get(code);
    let career: Career;
    if (known) {
      const agrees = sameCareer(known.name, name) || titles(raw, code).some((title) => sameCareer(known.name, title));
      career = { ...known, sgaCode: null, repeats: null, name: agrees ? known.name.replace(/\s*\(plan \d+\)/, '') : careerName(raw, source) };
    } else {
      const [faculty, ...others] = faculties.get(source.faculty) ?? [];
      if (!faculty || others.length) {
        notice(code, `${tidy(name)} no se agregó: no se sabe a qué facultad de Nexo corresponde «${source.faculty}».`);
        continue;
      }
      const candidates = onlyNexo.filter((other) => other.faculty === faculty && sameCareer(other.name, name));
      if (candidates.length > 1) notice(code, `Se agregó con su código: en Nexo hay varias con ese nombre (${candidates.map((other) => other.code).join(', ')}).`);
      career = candidates.length === 1 ? { ...candidates[0], sgaCode: code, repeats: null }
        : { code, name: careerName(raw, source), faculty, kind: null, sgaCode: null, repeats: null };
    }
    career.kind = careerKind(raw, code, career.name);
    result.set(career.code, career);
    bySga.set(code, career);
  }

  for (const career of onlyNexo) {
    if (result.has(career.code)) continue;
    const same = raw.careers.map(({ code, name }) => ({ name, known: inNexo.get(code) }))
      .filter(({ name, known }) => known?.faculty === career.faculty && sameCareer(career.name, name));
    if (same.length === 1) {
      const original = result.get(same[0].known!.code)!;
      result.set(career.code, { ...career, kind: original.kind, sgaCode: null, repeats: original.code });
    } else {
      notice(career.code, `${career.name} no está en el SGA. Se conserva como estaba.`);
      result.set(career.code, career);
    }
  }
  // Primero las que ya estaban, en su orden; las nuevas al final.
  const added = [...result.keys()].filter((code) => !inNexo.has(code)).sort(byText);
  return { careers: [...inNexo.keys(), ...added].map((code) => result.get(code)!), bySga, notices };
}

/** Los créditos distinguen una oficina, que abre grupos sin ser una carrera; el nombre, una tecnología. */
function careerKind(raw: RawPlans, sgaCode: string, name: string): CareerKind {
  if (raw.plans.every((plan) => plan.career !== sgaCode || plan.declared === null)) return 'OFICINA';
  return fold(name).startsWith('tecnolog') ? 'TECNOLOGIA' : 'PROFESIONAL';
}

// ── Planes (D174) ───────────────────────────────────────────────────────────────────────────────────────────────────

const creditsOf = ({ subjects, slots }: RawSection): number => subjects.reduce((sum, { credits, option }) => sum + (option ? 0 : credits), 0)
  + slots.reduce((sum, credits) => sum + credits, 0);

/** Un plan de la lista, sin decir todavía si es vigente. */
function describePlan(plan: RawPlan, source: RawCareer, career: Career): ListedPlan {
  const read = plan.sections.reduce((sum, section) => sum + creditsOf(section), 0);
  const wrong = plan.sections.filter((section) => creditsOf(section) !== section.total);
  const empty = plan.sections.every(({ subjects }) => subjects.length === 0);
  const state = empty ? 'SIN_MATERIAS' : wrong.length ? 'NO_CUADRA'
    : plan.declared !== null && read < COMPLETE * plan.declared ? 'INCOMPLETO' : 'LISTO';
  const last = Math.max(...plan.sections.filter((section) => section.level && creditsOf(section)).map(({ level }) => level!));
  return {
    career: career.code, number: plan.number,
    // Casi todos se llaman como su carrera, unos en mayúsculas y otros sin tildes: entonces vale el de la carrera.
    name: !plan.name || samePlan(plan.name, source.name) || samePlan(plan.name, career.name) ? career.name : tidy(plan.name),
    current: false, state, incompleteTo: state === 'INCOMPLETO' && Number.isFinite(last) ? last : null,
    declared: plan.declared, read, savedOn: plan.savedOn,
    detail: state !== 'NO_CUADRA' ? null : wrong.map((section) => `${section.level === null ? 'Componente propedéutico' : `Semestre ${section.level}`
    }: se leyeron ${creditsOf(section)} créditos y el reporte dice ${section.total}.`).join(' '),
  };
}

/** Números de los planes vigentes: el completo más alto y, si la carrera se divide en énfasis, el de cada uno. */
function currentPlans(listed: ListedPlan[], own: RawPlan[], source: RawCareer): number[] {
  const title = (number: number): string => own.find((plan) => plan.number === number)!.name;
  const [newest, ...older] = listed.filter(({ state, declared }) => state === 'LISTO' && declared !== null).sort((a, b) => b.number - a.number);
  if (!newest) return [];
  const chosen = [newest.number];
  if (samePlan(title(newest.number), source.name)) return chosen;
  for (const { number } of older) {
    const near = newest.number - number < SAME_GENERATION;
    if (near && !chosen.some((other) => samePlan(title(other), title(number)))) chosen.push(number);
  }
  return chosen;
}

/** Tipo de una materia según la clasificación del SGA; null si no hay cómo saberlo. */
function electiveType(kind: string, career: CareerKind | null): { type: ElectiveType | null; deduced?: boolean } {
  const text = fold(kind);
  if (text.startsWith('obligatorio')) return { type: 'NINGUNA' };
  if (text === 'electivo intrinseco') return { type: 'INTRINSECA' };
  if (text === 'electivo extrinseco') return { type: 'EXTRINSECA' };
  // Las extrínsecas van en la lista común, así que en el plan de una carrera es intrínseca. Una oficina no tiene cómo saberse.
  if (text === 'electivo') return career === 'OFICINA' ? { type: null } : { type: 'INTRINSECA', deduced: true };
  // En una ingeniería es obligatorio. En una tecnología es opcional: solo hace falta para seguir a la ingeniería.
  if (text === 'componente propedeutico') return { type: career === 'TECNOLOGIA' ? 'PROPEDEUTICA' : 'NINGUNA' };
  return { type: null };
}

/** Las apariciones de cada materia, en el orden en que salen por primera vez. */
function byCodeOf<T extends { code: string }>(subjects: T[]): Map<string, T[]> {
  const found = new Map<string, T[]>();
  for (const subject of subjects) found.set(subject.code, [...(found.get(subject.code) ?? []), subject]);
  return found;
}

/** El único valor de la lista, o null si no hay o hay varios. */
const only = <T>(values: T[]): T | null => (new Set(values).size === 1 ? values[0] : null);

/** Materias de un plan, en el orden del reporte, con sus requisitos. */
function planRows(plan: RawPlan, career: Career): { rows: NewPlanRow[]; notices: Notice[] } {
  const notices: Notice[] = [];
  const notice = (kind: NoticeKind, code: string, detail: string) => notices.push({ career: career.code, number: plan.number, code, kind, detail });
  // El periodo 0 y el componente propedéutico no son un semestre.
  const found = byCodeOf(plan.sections.flatMap(({ level, subjects }) => subjects.map((subject) => ({ ...subject, level: level || null }))));
  const rows = [...found].map(([code, all]): NewPlanRow => {
    // Una electiva sale en cada cupo donde se puede escoger. Si además es fija en un semestre, vale ese.
    const fixed = all.filter(({ option }) => !option);
    const uses = fixed.length ? fixed : all;
    const [{ name }] = all;
    const types = uses.map(({ kind }) => electiveType(kind, career.kind));
    const row: NewPlanRow = { code, name, snies: null, credits: validCredits(only(all.map(({ credits }) => credits))),
      level: only(uses.map(({ level }) => level)), type: only(types.map(({ type }) => type)), prerequisites: null };
    const kinds = [...new Set(uses.map(({ kind }) => kind))].join(', ');
    if (row.credits === null) notice('DATO_SIN_RESOLVER', code, `${name}: créditos ${[...new Set(all.map(({ credits }) => credits))].join(' y ')}.`);
    if (row.type === null) notice('DATO_SIN_RESOLVER', code, `${name}: tipo «${kinds}».`);
    else if (types.some(({ deduced }) => deduced)) notice('TIPO_DEDUCIDO', code, `${name}: el SGA dice «${kinds}» y quedó como ${row.type}.`);
    const levels = [...new Set(fixed.map(({ level }) => level ?? 'sin número'))];
    if (levels.length > 1) notice('DATO_SIN_RESOLVER', code, `${name}: semestres ${levels.join(' y ')}.`);
    return row;
  });

  const byCode = new Map(rows.map((row) => [row.code, row]));
  const read = new Set<string>();
  for (const { code, prerequisite, mustPass } of plan.requirements) {
    // El reporte repite algunas filas.
    if (read.has(`${code} ${prerequisite}`)) continue;
    read.add(`${code} ${prerequisite}`);
    const row = byCode.get(code);
    if (!row) notice('REQUISITO_SIN_MATERIA', code, `Exige ${prerequisite}, pero no está en el plan.`);
    else if (code === prerequisite) notice('REQUISITO_PROPIO', code, `${row.name} se exige a sí misma. Se quitó ese requisito.`);
    else {
      row.prerequisites = [...(row.prerequisites ?? []), prerequisite];
      if (!mustPass) notice('REQUISITO_SIN_APROBAR', code, `${row.name} exige haber cursado ${prerequisite}, no haberla aprobado.`);
    }
  }
  for (const circle of circles(rows)) notice('REQUISITOS_EN_CIRCULO', circle[0], `Se exigen entre sí: ${circle.join(', ')}.`);
  return { rows, notices };
}

/** El CSV admite de 1 a 30. */
const validCredits = (credits: number | null): number | null => (credits !== null && credits >= 1 && credits <= 30 ? credits : null);

/** Grupos de materias que se exigen en círculo: dos están en el mismo si desde cada una se llega a la otra. */
function circles(rows: NewPlanRow[]): string[][] {
  const requires = new Map(rows.map(({ code, prerequisites }) => [code, prerequisites ?? []]));
  const reach = (start: string): Set<string> => {
    const seen = new Set<string>();
    const pending = [...(requires.get(start) ?? [])];
    for (let code = pending.pop(); code !== undefined; code = pending.pop()) {
      if (seen.has(code)) continue;
      seen.add(code);
      pending.push(...(requires.get(code) ?? []));
    }
    return seen;
  };
  const inCircle = new Map(rows.map(({ code }) => [code, reach(code)] as const).filter(([code, seen]) => seen.has(code)));
  const done = new Set<string>();
  return [...inCircle].flatMap(([code, seen]) => {
    if (done.has(code)) return [];
    const circle = [...inCircle.keys()].filter((other) => seen.has(other) && inCircle.get(other)!.has(code));
    circle.forEach((other) => done.add(other));
    return [circle];
  });
}

/** La lista común de electivos extrínsecos, por código. */
function electiveRows(subjects: RawPlans['electives']): { rows: NewPlanRow[]; notices: Notice[] } {
  const notices: Notice[] = [];
  const found = byCodeOf(subjects);
  const rows = [...found].sort(([a], [b]) => a.length - b.length || byText(a, b)).map(([code, all]): NewPlanRow => {
    const [{ name }] = all;
    const credits = validCredits(only(all.map((subject) => subject.credits)));
    if (credits === null) {
      notices.push({ career: '', number: null, code, kind: 'DATO_SIN_RESOLVER',
        detail: `${name}, electivo extrínseco: créditos ${[...new Set(all.map((subject) => subject.credits))].join(' y ')}.` });
    }
    return { code, name, snies: null, credits, level: null, type: 'EXTRINSECA', prerequisites: null };
  });
  return { rows, notices };
}
