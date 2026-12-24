import type { ReportStatus, ReportType, ReportedOffer } from '../api/types.ts';
import { placeText, slotText } from './text.ts';

// Los objetos conservan el orden en que se muestran las opciones.
export const REPORT_TYPES: Record<ReportType, string> = {
  ERROR_HORARIO: 'Error en el horario',
  CAMBIO_SALON: 'Cambio de salón',
  INFORMACION_INCORRECTA: 'Información incorrecta',
  FALLO_APP: 'Falla de Nexo',
  SUGERENCIA: 'Sugerencia',
};

export const REPORT_STATUSES: Record<ReportStatus, string> = {
  PENDIENTE: 'Pendiente',
  EN_REVISION: 'En revisión',
  RESUELTO: 'Resuelto',
  DESCARTADO: 'Descartado',
};

/** Largo como lo cuenta la API: un emoji es un carácter. */
const lengthOf = (text: string): number => Array.from(text.trim()).length;

/** Lo que falta para poder enviar un reporte, o null. */
export function reportProblem(type: ReportType | '', description: string): string | null {
  if (!type) return 'Elige qué quieres reportar.';
  const length = lengthOf(description);
  if (length < 10) return 'Describe el problema con al menos 10 caracteres.';
  return length > 2000 ? `La descripción tiene ${length} caracteres y el máximo es 2000.` : null;
}

/** Lo que falta para poder cambiar el estado de un reporte, o null. */
export function attendProblem(status: ReportStatus | '', note: string): string | null {
  if (!status) return 'Elige el estado nuevo.';
  const length = lengthOf(note);
  if (length === 0) return 'Escribe una nota para quien reportó.';
  return length > 1000 ? `La nota tiene ${length} caracteres y el máximo es 1000.` : null;
}

/** Comienzo de una descripción, en una sola línea; el resto se lee en el detalle. */
export function excerpt(description: string): string {
  const chars = Array.from(description.replace(/\s+/g, ' '));
  return chars.length > 160 ? `${chars.slice(0, 160).join('').trimEnd()}…` : chars.join('');
}

/** Página que acompaña al reporte. Una dirección mal escrita no debe impedir enviarlo. */
export function reportPath(pathname: string): string {
  return `/${pathname.replace(/[^A-Za-z0-9/_-]/g, '').replace(/^\/+/, '')}`.slice(0, 200);
}

/** «Cálculo Diferencial (cód. 1001), grupo 020-81 con Ana Pérez. 2027-1». */
export function reportedText({ semester, subject, group }: ReportedOffer): string {
  const teacher = group?.teacher ? ` con ${group.teacher}` : '';
  return `${subject.name} (cód. ${subject.code})${group ? `, grupo ${group.code}${teacher}` : ''}. ${semester}`;
}

/** «Lun 7:00 a 9:00, Macarena A, Aula 301». */
export function reportedSession({ campus, ...slot }: NonNullable<ReportedOffer['sessions']>[number]): string {
  return [slotText(slot), placeText({ ...slot, campus: campus === null ? null : { id: 0, name: campus } })].filter(Boolean).join(', ');
}
