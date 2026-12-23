import type { Entry } from '../../api/types.ts';
import { creditsText, placeText, slotText } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { ColorPicker } from '../../ui/ColorPicker.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { ElectiveTag } from './ElectiveTag.tsx';
import styles from './schedule.module.css';

interface EntryDialogProps {
  entry: Entry;
  onClose: () => void;
  /** Sin acciones, el detalle es de solo lectura. */
  actions?: { onChangeGroup: () => void; onColor: (color: string) => void; onRemove: () => void };
}

/** Detalle de una materia del horario y de su grupo. */
export function EntryDialog({ entry: { subject, group, color }, onClose, actions }: EntryDialogProps) {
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
      {actions && (
        <>
          <Button variant="primary" onClick={actions.onChangeGroup}>Cambiar grupo</Button>
          <div>
            <span className={styles.label}>Color</span>
            <ColorPicker color={color} onPick={actions.onColor} />
          </div>
          <div className={styles.buttons}><Button variant="danger" onClick={actions.onRemove}>Quitar del horario</Button></div>
        </>
      )}
    </Dialog>
  );
}
