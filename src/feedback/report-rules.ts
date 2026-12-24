/** Reglas de los reportes (HOR-15, ADMIN-07) que no necesitan base de datos. */
export const REPORT_TYPES = ['ERROR_HORARIO', 'CAMBIO_SALON', 'INFORMACION_INCORRECTA', 'FALLO_APP', 'SUGERENCIA'] as const;
export const REPORT_STATUSES = ['PENDIENTE', 'EN_REVISION', 'RESUELTO', 'DESCARTADO'] as const;
export type ReportType = typeof REPORT_TYPES[number];
export type ReportStatus = typeof REPORT_STATUSES[number];

export const REPORTS_PER_DAY = 10;

/** Solo el camino: los parámetros y lo que va tras `#` pueden llevar tokens o un horario (R050). */
export function pathOnly(path: string): string {
  return path.split(/[?#]/, 1)[0];
}

export type StatusConflict = 'REPORT_CHANGED' | 'REPORT_STATUS_UNCHANGED';

/** Por qué no se puede aplicar un cambio de estado; null si se puede (D125). */
export function statusConflict(current: { status: ReportStatus; version: number },
  change: { status: ReportStatus; version: number }): StatusConflict | null {
  if (change.version !== current.version) return 'REPORT_CHANGED';
  return change.status === current.status ? 'REPORT_STATUS_UNCHANGED' : null;
}
