import type { ReportedOffer } from '../../api/types.ts';
import { reportedSession, reportedText } from '../../format/reports.ts';
import styles from './reports.module.css';

/** Lo reportado, como estaba en la oferta al enviarlo. */
export function Reported({ target }: { target: ReportedOffer }) {
  return (
    <div className={styles.muted}>
      <p>{reportedText(target)}</p>
      {target.sessions?.map((session) => <p key={`${session.day}-${session.startHour}`}>{reportedSession(session)}</p>)}
    </div>
  );
}
