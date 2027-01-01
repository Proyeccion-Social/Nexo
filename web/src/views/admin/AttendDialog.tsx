import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client.ts';
import type { AdminReportDetail, ReportStatus } from '../../api/types.ts';
import { attendProblem, REPORT_STATUSES, REPORT_TYPES } from '../../format/reports.ts';
import { momentText } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, FormError, Select, Textarea } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useLate } from '../../ui/useLate.ts';
import { useSubmit } from '../../ui/useSubmit.ts';
import frame from '../frame/frame.module.css';
import { Reported } from '../reports/Reported.tsx';
import reports from '../reports/reports.module.css';
import { StatusChip } from '../reports/StatusChip.tsx';
import styles from './admin.module.css';

interface AttendDialogProps {
  id: number;
  onClose: () => void;
  /** Recibe el reporte cada vez que se conoce una versión más nueva. */
  onChange: (report: AdminReportDetail) => void;
}

/** Detalle de un reporte, con su historial y el cambio de estado. */
export function AttendDialog({ id, onClose, onChange }: AttendDialogProps) {
  const [report, setReport] = useState<AdminReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const late = useLate(!report && !error);

  function load(): Promise<void> {
    setError(null);
    return api.admin.report(id).then((fresh) => {
      setReport(fresh);
      onChange(fresh);
    });
  }
  const show = (): void => { load().catch((problem: Error) => setError(problem.message)); };
  useEffect(show, [id]);

  return (
    <Dialog sheet title={`Reporte ${id}`} onClose={onClose}>
      {late && <p className={reports.muted} role="status">Cargando…</p>}
      <FormError message={error} />
      {error && !report && <div><Button onClick={show}>Reintentar</Button></div>}
      {report && (
        <>
          <Detail report={report} />
          <AttendForm report={report} onStale={load} onDone={(fresh) => {
            onChange(fresh);
            onClose();
            toast(`Reporte ${id}: ${REPORT_STATUSES[fresh.status].toLowerCase()}.`);
          }} />
        </>
      )}
    </Dialog>
  );
}

function Detail({ report: { type, status, description, target, context, createdAt, events } }: { report: AdminReportDetail }) {
  return (
    <div className={styles.section}>
      <div className={frame.row}><h3>{REPORT_TYPES[type]}</h3><StatusChip status={status} /></div>
      <p className={reports.free}>{description}</p>
      {target && <Reported target={target} />}
      <div className={reports.muted}>
        <p>Enviado el {momentText(createdAt)} desde {context.path}</p>
        <p>Nexo {context.appVersion}, pantalla de {context.screen.width} × {context.screen.height}</p>
        <p>{context.browser}</p>
      </div>
      {events.length > 0 && (
        <>
          <h3>Historial</h3>
          <ol className={styles.events}>
            {events.map(({ from, to, note, at, by }) => (
              <li key={at + to}>
                <p><b>{REPORT_STATUSES[from]} → {REPORT_STATUSES[to]}</b></p>
                <p className={reports.muted}>{momentText(at)}, {by ?? 'una cuenta eliminada'}</p>
                <p className={reports.free}>{note}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

interface AttendFormProps {
  report: AdminReportDetail;
  onStale: () => Promise<void>;
  onDone: (report: AdminReportDetail) => void;
}

function AttendForm({ report, onStale, onDone }: AttendFormProps) {
  const [status, setStatus] = useState<ReportStatus | ''>('');
  const [note, setNote] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    const problem = attendProblem(status, note);
    if (!status || problem) throw new Error(problem!);
    try {
      onDone(await api.admin.attendReport(report.id, { status, note, version: report.version }));
    } catch (failure) {
      if (!(failure instanceof ApiError) || failure.code !== 'REPORT_CHANGED') throw failure;
      await onStale();
      setStatus('');
      throw new Error('Otro administrador cambió este reporte. Ya ves la versión nueva: revisa el historial antes de guardar.');
    }
  });
  return (
    <form className={styles.section} noValidate onSubmit={submit}>
      <h3>Cambiar estado</h3>
      <Field label="Estado nuevo">
        {(control) => (
          <Select {...control} required value={status} onChange={(event) => setStatus(event.target.value as ReportStatus | '')}>
            <option value="">Elige una opción</option>
            {Object.entries(REPORT_STATUSES).filter(([value]) => value !== report.status)
              .map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Nota" hint="La lee quien envió el reporte. Hasta 1000 caracteres.">
        {(control) => <Textarea {...control} required rows={4} value={note} onChange={(event) => setNote(event.target.value)} />}
      </Field>
      <FormError message={error} />
      <div><Button type="submit" variant="primary" aria-disabled={sending}>Guardar cambio</Button></div>
    </form>
  );
}
