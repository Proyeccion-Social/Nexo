/** Qué cambiaría un CSV en Nexo (R130–R132, D162). Función pura: la vista previa y la confirmación usan el mismo resultado. */
import { fold, type ElectiveType, type LineError, type PlanFile, type PlanRow } from './plan-csv.js';

export interface PlanRef { code: string; name: string; version: 'ANTIGUO' | 'NUEVO' }

/** Lo que Nexo ya sabe de las asignaturas y del plan. */
export interface PlanState {
  /** Código del semestre activo, o null si no hay. */
  semester: string | null;
  /** Materias del archivo y sus prerrequisitos, y las que solo difieren en ceros a la izquierda. */
  subjects: KnownSubject[];
  /** Contenido actual del plan. */
  plan: PlannedSubject[];
}
export interface KnownSubject {
  code: string;
  name: string;
  snies: string | null;
  /** 0 es «sin registrar». */
  credits: number;
  /** Si tiene grupos en el semestre activo. */
  offered: boolean;
  /** Otros planes que la incluyen. */
  plans: PlanRef[];
}
export interface PlannedSubject { code: string; level: number | null; type: ElectiveType | null; prerequisites: string[] }

export type Value = string | number | string[] | null;
export interface FieldChange { field: 'snies' | 'credits' | 'level' | 'type' | 'prerequisites'; before: Value; after: Value }
export interface SubjectChange { line: number; code: string; name: string; changes: FieldChange[] }
export interface CreditConflict { line: number; code: string; name: string; current: number; proposed: number; plans: PlanRef[] }
export interface Warning extends LineError { kind: 'NEW_SUBJECT' | 'NAME' | 'NOT_OFFERED' | 'UNKNOWN_PREREQUISITE' }

export interface PlanChanges {
  semester: string | null;
  /** Entran al plan. */
  added: SubjectChange[];
  /** Ya estaban en el plan y cambia algún dato. */
  changed: SubjectChange[];
  /** Créditos distintos de los registrados: hay que elegir (R131). */
  creditConflicts: CreditConflict[];
  /** Materias del archivo que ya estaban igual. */
  unchanged: number;
  /** Materias del plan que el archivo no nombra: se conservan. */
  untouched: number;
  warnings: Warning[];
  errors: LineError[];
}

export type CreditDecision = 'ARCHIVO' | 'NEXO';

/** Deja solo los prerrequisitos que existen. Si no queda ninguno es «sin dato»: no borra los que hubiera. */
function knownPrerequisites(row: PlanRow, exists: Set<string>): string[] | null {
  const known = (row.prerequisites ?? []).filter((code) => exists.has(code)).sort();
  return known.length ? known : null;
}

const existing = (file: PlanFile, state: PlanState) =>
  new Set([...state.subjects.map((subject) => subject.code), ...file.rows.map((row) => row.code)]);

export function planChanges(file: PlanFile, state: PlanState): PlanChanges {
  const result: PlanChanges = { semester: state.semester, added: [], changed: [], creditConflicts: [],
    unchanged: 0, untouched: 0, warnings: [], errors: [...file.errors] };
  const subjects = new Map(state.subjects.map((subject) => [subject.code, subject]));
  const plan = new Map(state.plan.map((subject) => [subject.code, subject]));
  const exists = existing(file, state);
  const byDigits = new Map(state.subjects.map((subject) => [withoutZeros(subject.code), subject]));
  /** Error si Nexo no tiene el código pero sí uno igual salvo por los ceros: crearlo duplicaría la asignatura (R132). */
  const lostZeros = (line: number, label: string, code: string): boolean => {
    const similar = subjects.has(code) ? undefined : byDigits.get(withoutZeros(code));
    if (similar) result.errors.push({ line, message: `${label} ${code} no existe en Nexo y solo se diferencia de ${similar.code}, `
      + `${similar.name}, en los ceros a la izquierda. Excel suele quitarlos: corrige el código en el archivo.` });
    return Boolean(similar);
  };

  for (const row of file.rows) {
    const { line, code } = row;
    const subject = subjects.get(code);
    const planned = plan.get(code);
    const name = subject?.name ?? row.name ?? '';
    const warn = (kind: Warning['kind'], message: string) => result.warnings.push({ line, kind, message });

    const mistyped = lostZeros(line, 'El código', code);
    if (!subject && !mistyped) {
      if (!row.name) result.errors.push({ line, message: `La asignatura ${code} no existe en Nexo y le falta el nombre para crearla.` });
      warn('NEW_SUBJECT', `${code} no está en ${state.semester ? 'la oferta ni en ' : ''}Nexo: se creará la asignatura.`);
    } else if (subject) {
      if (row.name && fold(row.name) !== fold(subject.name)) {
        warn('NAME', `${code} se llama «${subject.name}» en Nexo y «${row.name}» en el archivo. Se conserva el de Nexo.`);
      }
      if (state.semester && !subject.offered) warn('NOT_OFFERED', `${code}, ${name}, no está en la oferta ${state.semester}.`);
    }
    for (const item of row.prerequisites ?? []) {
      if (!lostZeros(line, 'El prerrequisito', item) && !exists.has(item)) {
        warn('UNKNOWN_PREREQUISITE', `${item}, prerrequisito de ${code}, no existe en Nexo ni en el archivo. No se guardará.`);
      }
    }
    if (mistyped) continue;

    const changes: FieldChange[] = [];
    const compare = (field: FieldChange['field'], before: Value, after: Value) => {
      if (after !== null && String(before) !== String(after)) changes.push({ field, before, after });
    };
    const conflict = Boolean(row.credits && subject?.credits && row.credits !== subject.credits);
    if (conflict) result.creditConflicts.push({ line, code, name, current: subject!.credits, proposed: row.credits!, plans: subject!.plans });
    else compare('credits', subject?.credits || null, row.credits);
    compare('level', planned?.level ?? null, row.level);
    compare('type', planned?.type ?? null, row.type);
    compare('snies', subject?.snies ?? null, row.snies);
    compare('prerequisites', planned?.prerequisites.length ? [...planned.prerequisites].sort() : null, knownPrerequisites(row, exists));

    if (!planned) result.added.push({ line, code, name, changes });
    else if (changes.length) result.changed.push({ line, code, name, changes });
    else if (!conflict) result.unchanged++;
  }

  const inFile = new Set(file.rows.map((row) => row.code));
  result.untouched = state.plan.filter((subject) => !inFile.has(subject.code)).length;
  result.errors.push(...cycles(file, state, exists));
  result.errors.sort((a, b) => a.line - b.line);
  return result;
}

const withoutZeros = (code: string) => code.replace(/^0+/, '');

/** Un error por cada ciclo que cierran los prerrequisitos del archivo junto con los que ya tenía el plan. */
function cycles(file: PlanFile, state: PlanState, exists: Set<string>): LineError[] {
  const requires = new Map(state.plan.map((subject) => [subject.code, subject.prerequisites]));
  const lines = new Map<string, number>();
  for (const row of file.rows) {
    const known = knownPrerequisites(row, exists);
    if (!known) continue;
    requires.set(row.code, known);
    lines.set(row.code, row.line);
  }
  const errors: LineError[] = [];
  const done = new Set<string>();
  const path: string[] = [];
  const visit = (code: string): void => {
    const at = path.indexOf(code);
    if (at >= 0) {
      const loop = path.slice(at);
      // Lo que Nexo guardó no tenía ciclos, así que alguna de estas asignaturas está en el archivo.
      const line = Math.min(...loop.flatMap((item) => lines.get(item) ?? []));
      errors.push({ line, message: `Los prerrequisitos forman un ciclo: ${[...loop, code].join(' → ')}.` });
      return;
    }
    if (done.has(code)) return;
    path.push(code);
    for (const next of requires.get(code) ?? []) visit(next);
    path.pop();
    done.add(code);
  };
  for (const code of lines.keys()) visit(code);
  return errors;
}

/** Códigos cuya contradicción de créditos sigue sin una decisión. */
export function undecided(changes: PlanChanges, decisions: Map<string, CreditDecision>): string[] {
  return changes.creditConflicts.map(({ code }) => code).filter((code) => !decisions.has(code));
}

/** Filas que se guardan al confirmar, con las decisiones ya aplicadas; null conserva lo que haya. */
export function planWrites(file: PlanFile, state: PlanState, decisions: Map<string, CreditDecision>): PlanRow[] {
  const exists = existing(file, state);
  return file.rows.map((row) => ({ ...row,
    credits: decisions.get(row.code) === 'NEXO' ? null : row.credits,
    prerequisites: knownPrerequisites(row, exists) }));
}
