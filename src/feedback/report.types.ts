import type { ReportStatus, ReportType } from './report-rules.js';

/** Copia de lo reportado, como estaba en la oferta al enviarlo (D121). */
export interface ReportTarget {
  kind: 'SUBJECT' | 'GROUP' | 'SESSION';
  semester: string;
  subject: { code: string; name: string };
  group?: { code: string; teacher: string };
  /** Todas las del grupo, o solo la reportada. */
  sessions?: { day: number; startHour: number; endHour: number; campus: string | null; room: string }[];
}

export interface ReportContext {
  path: string;
  appVersion: string;
  browser: string;
  screen: { width: number; height: number };
}

/** Lo que ve quien lo envió: sin contexto ni quién lo atendió (R052). */
export interface OwnReport {
  id: number;
  type: ReportType;
  description: string;
  target: ReportTarget | null;
  status: ReportStatus;
  createdAt: Date;
  /** Última nota del administrador y su fecha; null si nadie lo ha atendido. */
  note: string | null;
  updatedAt: Date | null;
}

/** Lo que ve un administrador. No dice quién lo envió. */
export interface AdminReport extends OwnReport {
  context: ReportContext;
  version: number;
}

export interface ReportEvent {
  from: ReportStatus;
  to: ReportStatus;
  note: string;
  at: Date;
  /** Apodo del administrador; null si borró su cuenta. */
  by: string | null;
}

export interface AdminReportDetail extends AdminReport {
  events: ReportEvent[];
}

export interface ReportPage<T> {
  total: number;
  nextCursor: number | null;
  items: T[];
}
