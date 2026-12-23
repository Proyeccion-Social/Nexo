import type { Entry, GroupOption } from '../../api/types.ts';
import { placeText, slotText } from '../../format/text.ts';
import { Chip } from '../../ui/Chip.tsx';
import { TextButton } from '../../ui/Button.tsx';
import styles from '../schedule/schedule.module.css';
import { usePlanning } from './planning.ts';
import { usePreview } from './usePreview.ts';

const STATUS = {
  CHOSEN: <Chip small tone="chosen">Elegido</Chip>,
  AVAILABLE: <Chip small tone="highlight">Compatible</Chip>,
  BLOCKED: <Chip small tone="danger">No se puede</Chip>,
};

/** Grupos de una materia que ya está en el horario. Un clic cambia de grupo (R035). */
export function GroupPicker({ entry: { subject, groupId } }: { entry: Entry }) {
  const { optionsOf, retry, choose } = usePlanning();
  const preview = usePreview(subject);
  const { status, groups } = optionsOf(subject.id);
  if (status === 'loading') return <p className={styles.muted} role="status">Cargando grupos…</p>;
  if (status === 'failed') {
    return <p className={styles.muted} role="alert">No se pudieron cargar los grupos. <TextButton onClick={() => retry(subject.id)}>Reintentar</TextButton></p>;
  }

  function option(group: GroupOption) {
    const chosen = group.id === groupId;
    const blocked = !chosen && group.status === 'BLOCKED';
    const places = [...new Set(group.sessions.map(placeText))].join(' · ');
    return (
      <button key={group.id} type="button" className={styles.option} aria-pressed={chosen} aria-disabled={blocked || undefined}
        {...preview(group, blocked)} onClick={() => { if (!chosen) choose(subject, group, blocked ? group.reason : null); }}>
        <span className={styles.optionHead}><b>Grupo {group.code}</b>{chosen ? STATUS.CHOSEN : STATUS[blocked ? 'BLOCKED' : 'AVAILABLE']}</span>
        <span className={styles.optionWhen}>{group.sessions.map((session) => <span key={`${session.day}-${session.startHour}`}>{slotText(session)}</span>)}</span>
        <span className={styles.muted}>{group.teacher} · {places}</span>
        {blocked && <span className={styles.reason}>{group.reason}</span>}
      </button>
    );
  }
  return <div className={styles.picker} role="group" aria-label={`Grupos de ${subject.name}`}>{groups.map(option)}</div>;
}
