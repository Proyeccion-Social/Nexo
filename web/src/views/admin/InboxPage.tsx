import { useEffect, useState } from 'react';
import { api, type ReportFilter } from '../../api/client.ts';
import type { AdminReport } from '../../api/types.ts';
import { excerpt, REPORT_STATUSES, REPORT_TYPES, reportedText } from '../../format/reports.ts';
import { dateText } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { usePages } from '../../state/usePages.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Input, Select } from '../../ui/Field.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import MissingPage from '../missing/MissingPage.tsx';
import { ReportList } from '../reports/ReportList.tsx';
import reports from '../reports/reports.module.css';
import { StatusChip } from '../reports/StatusChip.tsx';
import { AdminNav } from './AdminNav.tsx';
import styles from './admin.module.css';
import { AttendDialog } from './AttendDialog.tsx';

const ALL: ReportFilter = { status: '', type: '', subject: '' };

/** Bandeja de reportes (R124). La API comprueba el rol en cada solicitud. */
export default function InboxPage() {
  const { ready, user } = useSession();
  if (!ready) return null;
  return user?.role === 'ADMINISTRADOR' ? <Inbox /> : <MissingPage />;
}

function Inbox() {
  const [filter, setFilter] = useState(ALL);
  const [subject, setSubject] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const pages = usePages<AdminReport>(JSON.stringify(filter), (cursor) => api.admin.reports(filter, cursor));
  // La asignatura se busca cuando se deja de escribir.
  useEffect(() => {
    const timer = setTimeout(() => setFilter((old) => (old.subject === subject.trim() ? old : { ...old, subject: subject.trim() })), 300);
    return () => clearTimeout(timer);
  }, [subject]);
  const filtered = Object.values(filter).some(Boolean);

  function clear(): void {
    setSubject('');
    setFilter(ALL);
    // El botón se va con el aviso: el foco pasa al primer filtro.
    document.querySelector<HTMLElement>('[role=search] select')?.focus();
  }
  return (
    <div className={frame.page}>
      <Heading title="Reportes recibidos" />
      <AdminNav />
      <div className={styles.filters} role="search" aria-label="Filtrar reportes">
        <Field label="Estado">
          {(control) => (
            <Select {...control} value={filter.status} onChange={(event) => setFilter({ ...filter, status: event.target.value as ReportFilter['status'] })}>
              <option value="">Todos</option>
              {Object.entries(REPORT_STATUSES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Tipo">
          {(control) => (
            <Select {...control} value={filter.type} onChange={(event) => setFilter({ ...filter, type: event.target.value as ReportFilter['type'] })}>
              <option value="">Todos</option>
              {Object.entries(REPORT_TYPES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Asignatura">
          {(control) => <Input {...control} type="search" placeholder="Nombre o código" maxLength={100} value={subject}
            onChange={(event) => setSubject(event.target.value)} />}
        </Field>
      </div>
      <ReportList pages={pages} empty={(
        <div className={frame.empty}>
          <p>{filtered ? 'Ningún reporte coincide con los filtros.' : 'Aún no hay reportes.'}</p>
          {filtered && <Button onClick={clear}>Quitar filtros</Button>}
        </div>
      )}>
        {(report) => <Row key={report.id} report={report} onOpen={() => setOpen(report.id)} />}
      </ReportList>
      {open !== null && <AttendDialog id={open} onClose={() => setOpen(null)} onChange={pages.replace} />}
    </div>
  );
}

function Row({ report: { id, type, status, target, description, createdAt }, onOpen }: { report: AdminReport; onOpen: () => void }) {
  return (
    <article className={reports.card}>
      <div className={frame.row}><h2>{REPORT_TYPES[type]}</h2><StatusChip status={status} /></div>
      {target && <p className={reports.muted}>{reportedText(target)}</p>}
      <p className={reports.free}>{excerpt(description)}</p>
      <p className={reports.muted}>N.º {id} · {dateText(createdAt)}</p>
      <Button aria-label={`Atender el reporte ${id}`} onClick={onOpen}>Atender</Button>
    </article>
  );
}
