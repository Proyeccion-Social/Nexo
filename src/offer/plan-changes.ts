/**
 * Qué cambiarían en Nexo uno o varios CSV de planes (R041, R130 a R132; D176). Es una función pura: la vista previa, la
 * confirmación y el comando usan el mismo resultado, así que se aplica exactamente lo que se mostró.
 */
import { fold, type ElectiveType, type PlanFile, type PlanRow } from './plan-csv.js';

export interface PlanRef {
  /** Código de la carrera. */
  code: string;
  name: string;
  /** null es la carrera completa. Un archivo siempre va a un plan con número. */
  number: number | null;
}

/** Lo que Nexo ya sabe de las asignaturas y de los planes de los archivos. */
export interface PlanState {
  /** Código del semestre activo, o null si no hay. */
  semester: string | null;
  /** Las que nombran los archivos, también como prerrequisito, y las que solo difieren en ceros a la izquierda. */
  subjects: KnownSubject[];
  /** Contenido actual de cada plan, por `planKey`. Un plan nuevo no está. */
  plans: Map<string, PlannedSubject[]>;
}
export interface KnownSubject {
  code: string;
  name: string;
  snies: string | null;
  /** 0 es «sin registrar». */
  credits: number;
  /** Si tiene grupos en el semestre activo. */
  offered: boolean;
  /** Carreras y planes que la incluyen. */
  plans: PlanRef[];
}
/** Una asignatura como está en un plan. */
export interface PlannedSubject { code: string; level: number | null; type: ElectiveType | null; prerequisites: string[] }

/** Un archivo y el plan al que va. */
export interface PlanUpload {
  /** Posición en la que llegó. */
  file: number;
  /** null si no se sabe de qué plan es: `problems` dice por qué. */
  plan: (PlanRef & { isNew: boolean }) | null;
  content: PlanFile;
  /** Lo que impide cargar el archivo completo. */
  problems: string[];
}

/** El dato de una celda; null es «sin dato». */
export type Value = string | number | string[] | null;
export interface FieldChange { field: 'snies' | 'credits' | 'level' | 'type' | 'prerequisites'; before: Value; after: Value }
export interface SubjectChange { line: number; code: string; name: string; changes: FieldChange[] }
/** Algo que conviene saber y no pide una decisión, a diferencia de un `PlanCase`. */
export interface Warning { line: number; kind: 'NEW_SUBJECT' | 'NAME' | 'NOT_OFFERED' | 'UNKNOWN_PREREQUISITE'; message: string }
/** `line` es null si el problema es de todo el archivo. */
export interface PlanProblem { line: number | null; message: string }

/**
 * - CREDITS: el archivo trae otros créditos (R131).
 * - ZEROS y PREREQUISITE_ZEROS: el código no existe y solo difiere de otro en los ceros a la izquierda.
 * - DUPLICATE: dos filas son la misma asignatura.
 * - NAME: el nombre no se parece al que Nexo tiene para ese código.
 * - SELF: la asignatura se exige a sí misma.
 * - CYCLE: los prerrequisitos forman un ciclo.
 * - LEAVING: está en el plan y el archivo no la trae.
 */
export type CaseKind = 'CREDITS' | 'ZEROS' | 'PREREQUISITE_ZEROS' | 'DUPLICATE' | 'NAME' | 'SELF' | 'CYCLE' | 'LEAVING';

/** Algo que se puede resolver de más de una forma. Siempre hay una opción elegida: si nadie decide, la sugerida. */
export interface PlanCase {
  /** Estable entre revisiones: plan, clase y código. Con él se envía otra elección. */
  id: string;
  kind: CaseKind;
  /** null si el caso no sale de una línea del archivo. */
  line: number | null;
  code: string;
  name: string;
  message: string;
  options: { value: string; text: string }[];
  suggested: string;
  chosen: string;
}

/** Lo que haría un archivo. Con errores no se carga y lo demás viene vacío. */
export interface PlanReview {
  file: number;
  plan: PlanUpload['plan'];
  /** Entran al plan. */
  added: SubjectChange[];
  /** Ya estaban en el plan y cambia algún dato. */
  changed: SubjectChange[];
  /** Salen del plan; la asignatura no se borra. */
  removed: { code: string; name: string }[];
  /** Asignaturas del archivo que ya estaban igual. */
  unchanged: number;
  cases: PlanCase[];
  warnings: Warning[];
  errors: PlanProblem[];
}

/** Lo que se guarda de una asignatura en un plan. null no toca lo que haya; una lista vacía quita los prerrequisitos. */
export interface PlanWrite {
  code: string;
  /** Solo se usa si la asignatura es nueva. */
  name: string;
  snies: string | null;
  credits: number | null;
  level: number | null;
  type: ElectiveType | null;
  prerequisites: string[] | null;
}
/** Lo que se guarda de un plan. `remove` son los códigos que salen de él. */
export interface PlanWrites { plan: PlanRef & { isNew: boolean }; rows: PlanWrite[]; remove: string[] }

export interface PlansReview {
  /** Por código de carrera y número, no en el orden en que llegaron. */
  reviews: PlanReview[];
  /** Solo de los archivos sin errores, en el mismo orden. Deben guardarse todos o ninguno: cada uno cuenta con los anteriores. */
  writes: PlanWrites[];
}

/** La elección enviada no es una de las opciones del caso. */
export class InvalidChoice extends Error {}

/** Las opciones que no son un código. */
const KEEP = 'CONSERVAR';
const FROM_FILE = 'ARCHIVO';
const SKIP = 'OMITIR';
const LOAD = 'CARGAR';
const REMOVE = 'SACAR';
const CLEAR = 'QUITAR';

/** Identifica un plan en `PlanState.plans`: «020-1», o «020-» si es la carrera completa. */
export const planKey = ({ code, number }: Pick<PlanRef, 'code' | 'number'>): string => `${code}-${number ?? ''}`;
const withoutZeros = (code: string): string => code.replace(/^0+/, '');
const credits = (count: number): string => `${count} ${count === 1 ? 'crédito' : 'créditos'}`;
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** De cuatro letras o más: las más cortas no se tienen en cuenta. */
const CONNECTORS = new Set(['para', 'sobre', 'entre', 'desde', 'hacia', 'hasta', 'segun', 'como']);

/** Principios de las palabras importantes: así «PROG. ORIENTADA A OBJETOS» y «Programación Orientada» se reconocen. */
function importantWords(name: string): Set<string> {
  const words = fold(name.replace(/\([^)]*\)/g, ' ')).split(/[^\p{L}\p{N}]+/u);
  return new Set(words.filter((word) => word.length >= 4 && !CONNECTORS.has(word)).map((word) => word.slice(0, 4)));
}

/**
 * Si dos nombres pueden ser de la misma asignatura: basta con una palabra importante en común. Es amplia a propósito,
 * porque el código ya la identifica y el nombre solo sirve para descubrir un código equivocado (D176).
 */
export function sameSubject(a: string, b: string): boolean {
  if (fold(a) === fold(b)) return true;
  const words = importantWords(b);
  return [...importantWords(a)].some((word) => words.has(word));
}

/** Una asignatura como va quedando mientras se revisan los archivos. */
interface Draft extends KnownSubject {
  /** Plan de esta misma carga del que salieron los créditos; null si ya estaban en Nexo. */
  creditsFrom: PlanRef | null;
}

/** Las asignaturas conocidas. Con `parent` es un borrador: no cambia el original hasta `commit`. */
class Subjects {
  private readonly byCode = new Map<string, Draft>();
  private readonly byDigits = new Map<string, Set<string>>();

  constructor(private readonly parent?: Subjects) {}

  get(code: string): Draft | undefined {
    return this.byCode.get(code) ?? this.parent?.get(code);
  }

  /** Las que solo se diferencian de este código en los ceros a la izquierda, sin contarlo a él. */
  similar(code: string): Draft[] {
    const digits = withoutZeros(code);
    const codes = new Set([...(this.parent?.similar(code) ?? []).map((subject) => subject.code), ...(this.byDigits.get(digits) ?? [])]);
    codes.delete(code);
    return [...codes].sort(byText).map((item) => this.get(item)!);
  }

  set(subject: Draft): void {
    this.byCode.set(subject.code, subject);
    const digits = withoutZeros(subject.code);
    this.byDigits.set(digits, (this.byDigits.get(digits) ?? new Set()).add(subject.code));
  }

  commit(): void {
    for (const subject of this.byCode.values()) this.parent!.set(subject);
  }
}

/** Fila que sí se carga, con la asignatura de Nexo que le corresponde. */
interface Loaded {
  row: PlanRow;
  /** Código con el que queda en Nexo. */
  code: string;
  name: string;
  /** El que tenía Nexo antes de este archivo. */
  snies: string | null;
  /** Créditos antes de este archivo; 0 es «sin registrar». */
  creditsBefore: number;
  credits: number | null;
  /** Como vienen en el archivo, sin ella misma. */
  prerequisites: string[];
}

/** Lleva los casos de un archivo y aplica las elecciones. */
class Cases {
  readonly list: PlanCase[] = [];

  constructor(private readonly plan: PlanRef, private readonly choices: ReadonlyMap<string, string>) {}

  /** Registra el caso y devuelve la opción que vale. */
  decide(kind: CaseKind, subject: { line: number | null; code: string; name: string }, message: string,
    options: PlanCase['options'], suggested: string): string {
    const id = `${planKey(this.plan)}/${kind}/${subject.code}`;
    const chosen = this.choices.get(id) ?? suggested;
    if (!options.some(({ value }) => value === chosen)) throw new InvalidChoice(`«${chosen}» no es una opción del caso ${id}`);
    this.list.push({ id, kind, ...subject, message, options, suggested, chosen });
    return chosen;
  }
}

/**
 * Revisa los archivos siempre por carrera y número, sin importar en qué orden llegaron, y cada uno cuenta con lo que dejan
 * los anteriores. Va en dos vueltas porque un prerrequisito puede estar en un archivo que se revisa después.
 *
 * @param choices opción elegida por `id` de caso. Sobra una elección de un caso que ya no existe.
 * @throws InvalidChoice si una elección no es una de las opciones de su caso.
 */
export function reviewPlans(uploads: readonly PlanUpload[], state: PlanState, choices: ReadonlyMap<string, string> = new Map()): PlansReview {
  const subjects = new Subjects();
  for (const subject of state.subjects) subjects.set({ ...subject, creditsFrom: null });
  const files = [...uploads].sort((a, b) => byText(a.plan?.code ?? '', b.plan?.code ?? '')
    || (a.plan?.number ?? 0) - (b.plan?.number ?? 0) || a.file - b.file);
  const times = new Map<string, number>();
  for (const { plan } of files) if (plan) times.set(planKey(plan), (times.get(planKey(plan)) ?? 0) + 1);

  const prepared = files.map((upload) => {
    const review: PlanReview = { file: upload.file, plan: upload.plan, added: [], changed: [], removed: [], unchanged: 0, cases: [],
      warnings: [], errors: [...upload.problems.map((message) => ({ line: null, message })), ...upload.content.errors] };
    if (upload.plan && times.get(planKey(upload.plan))! > 1) {
      review.errors.unshift({ line: null, message: 'Hay otro archivo para este mismo plan. Quita uno.' });
    }
    if (!upload.plan || review.errors.length) return { review, loaded: null };
    const cases = new Cases(upload.plan, choices);
    const draft = new Subjects(subjects);
    const step = matchRows(upload.plan, upload.content.rows, draft, state.semester, cases);
    if (step.errors.length) {
      review.errors.push(...step.errors);
      return { review, loaded: null };
    }
    draft.commit();
    review.warnings.push(...step.warnings);
    return { review, loaded: { plan: upload.plan, cases, ...step } };
  });

  const writes: PlanWrites[] = [];
  for (const { review, loaded } of prepared) {
    if (loaded) writes.push(finish(review, loaded, state.plans.get(planKey(loaded.plan)) ?? [], subjects));
  }
  return { reviews: prepared.map(({ review }) => review), writes };
}

interface Matched {
  rows: Loaded[];
  /** Códigos de las filas que no se cargan: el archivo sí las nombra, así que no salen del plan. */
  skipped: Set<string>;
  /** Con qué código quedó cada uno de los que escribe el archivo. */
  aliases: Map<string, string>;
  warnings: Warning[];
  errors: PlanProblem[];
}

/** Primera vuelta: a qué asignatura corresponde cada fila, cuáles se crean y qué créditos quedan. */
function matchRows(plan: PlanRef, rows: PlanRow[], subjects: Subjects, semester: string | null, cases: Cases): Matched {
  const result: Matched = { rows: [], skipped: new Set(), aliases: new Map(), warnings: [], errors: [] };
  const inFile = new Set(rows.map((row) => row.code));
  const skip = (row: PlanRow, code = row.code) => { result.skipped.add(row.code).add(code); };

  // Las filas de una misma asignatura, por el código que tiene en Nexo o por sus cifras si es nueva.
  const same = new Map<string, { code: string | null; rows: PlanRow[] }>();
  for (const row of rows) {
    let code: string | null = subjects.get(row.code) ? row.code : null;
    const similar = code ? [] : subjects.similar(row.code);
    if (similar.length === 1 && inFile.has(similar[0].code)) code = similar[0].code; // Es la misma dos veces: se decide abajo.
    else if (similar.length) {
      const chosen = zeros(cases, 'ZEROS', row.line, row.code, row.name, similar);
      for (const subject of similar) if (chosen === SKIP) skip(row, subject.code);
      if (chosen === SKIP) continue;
      code = chosen;
    }
    const key = code ?? `nueva ${withoutZeros(row.code)}`;
    const group = same.get(key) ?? { code, rows: [] };
    group.rows.push(row);
    same.set(key, group);
  }

  for (const group of same.values()) {
    let [row] = group.rows;
    if (group.rows.length > 1) {
      const known = group.code ? subjects.get(group.code) : undefined;
      const chosen = cases.decide('DUPLICATE', { line: row.line, code: group.code ?? row.code, name: known?.name ?? row.name ?? '' },
        `Las líneas ${group.rows.map(({ line }) => line).join(' y ')} son la misma asignatura: sus códigos solo se diferencian en los ceros a la izquierda.`,
        group.rows.map((item) => ({ value: item.code, text: `Cargar la línea ${item.line}: ${item.code}${item.name ? `, ${item.name}` : ''}` })),
        (group.rows.find((item) => item.code === group.code) ?? row).code);
      row = group.rows.find((item) => item.code === chosen)!;
    }
    for (const item of group.rows) result.aliases.set(item.code, group.code ?? row.code);
    matchRow(plan, row, group.code, subjects, semester, cases, result, () => skip(row, group.code ?? row.code));
  }
  result.rows.sort((a, b) => a.row.line - b.row.line);
  return result;
}

/** Pregunta cuál es un código al que le faltan o le sobran ceros. Con varias, sugiere la única que se llama parecido. */
function zeros(cases: Cases, kind: 'ZEROS' | 'PREREQUISITE_ZEROS', line: number, code: string, name: string | null, similar: Draft[]): string {
  const alike = similar.length === 1 ? similar : similar.filter((subject) => name !== null && sameSubject(subject.name, name));
  const what = kind === 'ZEROS' ? 'El código' : 'El prerrequisito';
  return cases.decide(kind, { line, code, name: name ?? '' },
    `${what} ${code} no existe en Nexo y solo se diferencia de ${similar.map((subject) => subject.code).join(' y de ')} en los ceros a la izquierda. Excel suele quitarlos.`,
    [...similar.map((subject) => ({ value: subject.code, text: `Es ${subject.code}, ${subject.name}` })),
      { value: SKIP, text: kind === 'ZEROS' ? 'No cargar esta fila' : 'No guardar ese prerrequisito' }],
    alike.length === 1 ? alike[0].code : SKIP);
}

/** @param code el que tiene en Nexo, o null si hay que crearla. */
function matchRow(plan: PlanRef, row: PlanRow, code: string | null, subjects: Subjects, semester: string | null, cases: Cases,
  result: Matched, skip: () => void): void {
  const { line } = row;
  const known = code ? subjects.get(code)! : null;
  const warn = (kind: Warning['kind'], message: string) => result.warnings.push({ line, kind, message });
  const target = known?.code ?? row.code;
  const name = known?.name ?? row.name;
  if (name === null) {
    result.errors.push({ line, message: `La asignatura ${target} no existe en Nexo y le falta el nombre para crearla.` });
    return;
  }
  const about = { line, code: target, name };

  const alike = !known || row.name === null || sameSubject(row.name, known.name);
  if (!alike && cases.decide('NAME', about, `En Nexo, ${target} es «${name}», y el archivo dice «${row.name}».`, [
    { value: SKIP, text: 'No cargar esta fila' }, { value: LOAD, text: 'Es la misma asignatura: cargarla con el nombre de Nexo' },
  ], SKIP) === SKIP) return skip();

  const itself = (item: string) => item === row.code || item === target
    || (!subjects.get(item) && withoutZeros(item) === withoutZeros(target));
  const prerequisites = (row.prerequisites ?? []).filter((item) => !itself(item));
  if (prerequisites.length < (row.prerequisites ?? []).length && cases.decide('SELF', about, 'El archivo la trae como prerrequisito de sí misma.', [
    { value: LOAD, text: 'Cargarla sin ese prerrequisito' }, { value: SKIP, text: 'No cargar esta fila' },
  ], LOAD) === SKIP) return skip();

  if (!known) warn('NEW_SUBJECT', `${target} no está en ${semester ? 'la oferta ni en ' : ''}Nexo: se creará la asignatura.`);
  else {
    if (alike && row.name && fold(row.name) !== fold(known.name)) {
      warn('NAME', `${target} se llama «${known.name}» en Nexo y «${row.name}» en el archivo. Se conserva el de Nexo.`);
    }
    if (semester && !known.offered) warn('NOT_OFFERED', `${target}, ${name}, no está en la oferta ${semester}.`);
  }

  const before = known?.credits ?? 0;
  let after = row.credits;
  if (known && before && after && before !== after) {
    const from = known.creditsFrom;
    const shared = sharedPlans(known, plan);
    const chosen = cases.decide('CREDITS', about,
      `${from ? `El plan ${from.number} de ${from.name}` : 'Nexo'} tiene ${credits(before)} y este archivo dice ${credits(after)}. `
        + `Los créditos son de la asignatura: lo que elijas vale para todos sus planes.${shared.length ? ` También está en ${shared.join('; ')}.` : ''}`,
      [{ value: KEEP, text: `Conservar ${credits(before)}` }, { value: FROM_FILE, text: `Cambiar a ${credits(after)}` }], KEEP);
    if (chosen === KEEP) after = null;
  }
  subjects.set({ code: target, name, offered: known?.offered ?? false, snies: row.snies ?? known?.snies ?? null,
    credits: after ?? before, creditsFrom: after && after !== before ? plan : known?.creditsFrom ?? null, plans: [...(known?.plans ?? []), plan] });
  result.rows.push({ row, code: target, name, snies: known?.snies ?? null, creditsBefore: before, credits: after, prerequisites });
}

/** Los otros planes que la incluyen. Una carrera completa solo se nombra si ninguno de sus planes la trae. */
function sharedPlans({ plans }: KnownSubject, own: PlanRef): string[] {
  const numbered = new Set([own.code, ...plans.filter(({ number }) => number !== null).map(({ code }) => code)]);
  return [...new Set(plans.filter((plan) => plan.number === null ? !numbered.has(plan.code) : planKey(plan) !== planKey(own))
    .map(({ code, name, number }) => `${code} · ${name}${number === null ? '' : `, plan ${number}`}`))].sort(byText);
}

/** Segunda vuelta: prerrequisitos, ciclos y lo que sale del plan. Completa `review` y devuelve lo que se guarda. */
function finish(review: PlanReview, { plan, cases, rows, skipped, aliases }: Matched & { plan: PlanRef & { isNew: boolean }; cases: Cases },
  stored: PlannedSubject[], subjects: Subjects): PlanWrites {
  const planned = new Map(stored.map((subject) => [subject.code, subject]));
  const loaded = new Set(rows.map(({ code }) => code));
  const nameOf = (code: string) => subjects.get(code)?.name ?? '';

  // El mismo código equivocado puede estar en varias filas: se pregunta una vez.
  const resolved = new Map<string, string | null>();
  const resolve = (item: string, line: number): string | null => {
    if (subjects.get(item)) return item;
    const alias = aliases.get(item);
    if (alias && loaded.has(alias)) return alias;
    if (!resolved.has(item)) {
      const similar = subjects.similar(item);
      const chosen = similar.length ? zeros(cases, 'PREREQUISITE_ZEROS', line, item, null, similar) : null;
      resolved.set(item, chosen === SKIP ? null : chosen);
    }
    return resolved.get(item)!;
  };
  const required = new Map<string, string[] | null>();
  for (const { row, code, prerequisites } of rows) {
    const found = new Set<string>();
    for (const item of prerequisites) {
      const known = resolve(item, row.line);
      if (known) found.add(known);
      else if (!subjects.similar(item).length) {
        review.warnings.push({ line: row.line, kind: 'UNKNOWN_PREREQUISITE',
          message: `${item}, prerrequisito de ${code}, no existe en Nexo ni en los archivos. No se guardará.` });
      }
    }
    // Si no queda ninguno es «sin dato»: no borra los que hubiera.
    required.set(code, found.size ? [...found].sort(byText) : null);
  }
  breakCycles(rows, planned, required, cases, nameOf);

  const writes: PlanWrites = { plan, rows: [], remove: [] };
  for (const { row, code, name, snies, creditsBefore, credits: value } of rows) {
    const before = planned.get(code);
    const changes: FieldChange[] = [];
    const compare = (field: FieldChange['field'], old: Value, next: Value) => {
      if (next !== null && String(old ?? '') !== String(next)) changes.push({ field, before: old, after: next });
    };
    compare('credits', creditsBefore || null, value);
    compare('level', before?.level ?? null, row.level);
    compare('type', before?.type ?? null, row.type);
    compare('snies', snies, row.snies);
    compare('prerequisites', before?.prerequisites.length ? [...before.prerequisites].sort(byText) : null, required.get(code)!);
    if (!before) review.added.push({ line: row.line, code, name, changes });
    else if (changes.length) review.changed.push({ line: row.line, code, name, changes });
    else review.unchanged++;
    writes.rows.push({ code, name, snies: row.snies, credits: value, level: row.level, type: row.type, prerequisites: required.get(code)! });
  }

  for (const { code } of [...stored].sort((a, b) => byText(a.code, b.code))) {
    if (loaded.has(code) || skipped.has(code)) continue;
    const name = nameOf(code);
    if (cases.decide('LEAVING', { line: null, code, name }, 'Está en el plan y el archivo no la trae.', [
      { value: REMOVE, text: 'Sacarla del plan' }, { value: KEEP, text: 'Dejarla en el plan' },
    ], REMOVE) === REMOVE) {
      review.removed.push({ code, name });
      writes.remove.push(code);
    }
  }
  review.cases = cases.list.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity) || 0);
  review.warnings.sort((a, b) => a.line - b.line);
  return writes;
}

/**
 * Un caso por cada grupo de asignaturas que se exigen entre sí, contando los prerrequisitos que ya tenía el plan. Si se
 * elige no guardarlos, quita de `required` los que quedan dentro del grupo.
 */
function breakCycles(rows: Loaded[], planned: Map<string, PlannedSubject>, required: Map<string, string[] | null>, cases: Cases,
  nameOf: (code: string) => string): void {
  const graph = new Map([...planned.values()].map((subject) => [subject.code, subject.prerequisites]));
  for (const [code, list] of required) if (list) graph.set(code, list);
  const lines = new Map(rows.map(({ code, row }) => [code, row.line]));
  for (const loop of loops(graph)) {
    // Los que no toca el archivo ya se aceptaron en otra carga.
    const touched = [...loop].filter((code) => required.get(code)?.some((item) => loop.has(item)));
    if (!touched.length) continue;
    const path = shortestLoop(loop, graph);
    const chosen = cases.decide('CYCLE', { line: Math.min(...touched.map((code) => lines.get(code)!)), code: path[0], name: nameOf(path[0]) },
      `Los prerrequisitos forman un ciclo: ${path.join(' → ')}.`,
      [{ value: KEEP, text: 'Guardarlos como vienen' }, { value: CLEAR, text: 'Cargar las asignaturas sin esos prerrequisitos' }], KEEP);
    if (chosen === KEEP) continue;
    for (const code of touched) {
      const outside = (list: string[]) => list.filter((item) => !loop.has(item));
      const rest = outside(required.get(code)!);
      // Sin nada más en el archivo quedan los que tenía, también sin los del ciclo.
      required.set(code, rest.length ? rest : outside(planned.get(code)?.prerequisites ?? []));
    }
  }
}

/** Grupos de dos o más asignaturas que se exigen entre sí, directa o indirectamente (algoritmo de Tarjan). */
function loops(graph: Map<string, string[]>): Set<string>[] {
  const found: Set<string>[] = [];
  const order = new Map<string, number>();
  const lowest = new Map<string, number>();
  const stack: string[] = [];
  const open = new Set<string>();
  const visit = (code: string): void => {
    order.set(code, order.size);
    lowest.set(code, order.get(code)!);
    stack.push(code);
    open.add(code);
    for (const next of graph.get(code) ?? []) {
      if (!order.has(next)) visit(next);
      if (open.has(next)) lowest.set(code, Math.min(lowest.get(code)!, lowest.get(next)!));
    }
    if (lowest.get(code) !== order.get(code)) return;
    const group = new Set(stack.splice(stack.lastIndexOf(code)));
    for (const item of group) open.delete(item);
    if (group.size > 1) found.push(group);
  };
  for (const code of [...graph.keys()].sort(byText)) if (!order.has(code)) visit(code);
  return found;
}

/** El recorrido más corto que sale del menor código del grupo y vuelve a él, para mostrarlo. */
function shortestLoop(group: Set<string>, graph: Map<string, string[]>): string[] {
  const start = [...group].sort(byText)[0];
  const paths = [[start]];
  const seen = new Set<string>();
  for (const path of paths) {
    for (const next of graph.get(path.at(-1)!) ?? []) {
      if (next === start) return [...path, start];
      if (!group.has(next) || seen.has(next)) continue;
      seen.add(next);
      paths.push([...path, next]);
    }
  }
  return [start];
}
