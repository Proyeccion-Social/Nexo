import type { Entry } from '../../api/types.ts';
import { creditsText, placeText, slotText } from '../../format/text.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { ElectiveTag } from './ElectiveTag.tsx';
import styles from './schedule.module.css';

/** Detalle de una materia y de su grupo, en un horario de solo lectura. */
export function EntryDialog({ entry: { subject, group }, onClose }: { entry: Entry; onClose: () => void }) {
  const codes = [`Cód. ${subject.internalCode}`, subject.sniesCode && `SNIES ${subject.sniesCode}`, creditsText(subject.credits)];
  return (
    <Dialog title={subject.name} onClose={onClose}>
      <p className={styles.small}>Grupo {group.code} · {group.teacher}</p>
      <p className={styles.muted}>{codes.filter(Boolean).join(' · ')}</p>
      <ElectiveTag type={subject.electiveType} />
      <ul className={styles.sessions}>
        {group.sessions.map((session) => (
          <li key={`${session.day}-${session.startHour}`}>{slotText(session)} · {placeText(session)}</li>
        ))}
      </ul>
      <p className={styles.muted}>La hora de un grupo es oficial. Solo se mueven los bloques personales.</p>
    </Dialog>
  );
}
