import { writeCareers, writePlanList } from '../offer/plan-lists.js';
import { planFileName, writePlanCsv, writeTable } from '../offer/plan-csv.js';
import type { Notice, StudyPlans } from './plan-normalize.js';

const NOTICE_COLUMNS = ['carrera', 'numero', 'codigo', 'aviso', 'detalle'] as const;

/** Todos los archivos de `data/study-plans/` que escribe el módulo, por nombre (D175). */
export function planFiles({ careers, plans, files, electives, notices }: StudyPlans): Map<string, string> {
  return new Map([
    ['carreras.csv', writeCareers(careers)],
    ['planes.csv', writePlanList(plans)],
    ['avisos.csv', writeNotices(notices)],
    ['electivos-extrinsecos.csv', writePlanCsv(electives)],
    ...files.map(({ career, number, rows }): [string, string] => [planFileName(career, number), writePlanCsv(rows)]),
  ]);
}

const writeNotices = (notices: Notice[]): string => writeTable(NOTICE_COLUMNS, notices.map(({ career, number, code, kind, detail }) => ({
  carrera: career || null, numero: number, codigo: code, aviso: kind, detalle: detail })));
