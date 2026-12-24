import { api } from '../../api/client.ts';
import type { Report } from '../../api/types.ts';
import { REPORT_TYPES } from '../../format/reports.ts';
import { dateText } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { usePages } from '../../state/usePages.ts';
import { Button } from '../../ui/Button.tsx';
import { useAccount } from '../account/AccountDialogs.tsx';
import { LoginRequired } from '../account/LoginRequired.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { Reported } from './Reported.tsx';
import { ReportList } from './ReportList.tsx';
import styles from './reports.module.css';
import { StatusChip } from './StatusChip.tsx';

/** Reportes propios y qué pasó con cada uno (R123). */
export default function MyReportsPage() {
  const { user } = useSession();
  if (!user) return <LoginRequired title="Mis reportes" message="Inicia sesión para ver los reportes que has enviado y su respuesta." />;
  return <OwnReports key={user.id} />;
}

function OwnReports() {
  const { report, sent } = useAccount();
  const pages = usePages<Report>(String(sent), api.myReports);
  return (
    <div className={frame.page}>
      <Heading title="Mis reportes" />
      <div><Button variant="primary" onClick={() => report()}>Reportar un problema</Button></div>
      <ReportList pages={pages} empty={(
        <p className={frame.empty}>
          Aún no has enviado reportes. Si ves un salón equivocado, un horario con errores o algo que no funciona, repórtalo y aquí verás
          su estado y la respuesta.
        </p>
      )}>
        {(item) => <Card key={item.id} report={item} />}
      </ReportList>
    </div>
  );
}

function Card({ report: { type, status, description, target, createdAt, note, updatedAt } }: { report: Report }) {
  return (
    <article className={styles.card}>
      <div className={frame.row}><h2>{REPORT_TYPES[type]}</h2><StatusChip status={status} /></div>
      {target && <Reported target={target} />}
      <p className={styles.free}>{description}</p>
      <p className={styles.muted}>Enviado el {dateText(createdAt)}</p>
      {note && (
        <div className={styles.answer}>
          <p><b>Respuesta del {dateText(updatedAt!)}</b></p>
          <p className={styles.free}>{note}</p>
        </div>
      )}
    </article>
  );
}
