import type { ReportStatus } from '../../api/types.ts';
import { REPORT_STATUSES } from '../../format/reports.ts';
import { Chip } from '../../ui/Chip.tsx';

const TONES = { PENDIENTE: 'neutral', EN_REVISION: 'highlight', RESUELTO: 'chosen', DESCARTADO: 'plain' } as const;

/** Estado de un reporte. */
export function StatusChip({ status }: { status: ReportStatus }) {
  return <Chip small tone={TONES[status]}>{REPORT_STATUSES[status]}</Chip>;
}
