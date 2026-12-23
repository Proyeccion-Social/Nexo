import { ChevronDown } from 'lucide-react';
import type { Group, OfferedSubject } from '../../api/types.ts';
import { creditsText, highlight, slotText } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { ElectiveTag } from '../schedule/ElectiveTag.tsx';
import { usePlanning } from './planning.ts';
import styles from './search.module.css';
import { usePreview } from './usePreview.ts';

function Highlighted({ text, query }: { text: string; query: string }) {
  return highlight(text, query).map((part, index) => (part.hit ? <mark key={index}>{part.text}</mark> : part.text));
}

interface SubjectCardProps {
  subject: OfferedSubject;
  query: string;
  open: boolean;
  onToggle: () => void;
}

/** Materia encontrada, que al abrirla muestra sus grupos. */
export function SubjectCard({ subject, query, open, onToggle }: SubjectCardProps) {
  const { schedule } = usePlanning();
  const inside = schedule?.entries.find((entry) => entry.subject.id === subject.id);
  const codes = [`Cód. ${subject.internalCode}`, subject.sniesCode && `SNIES ${subject.sniesCode}`, creditsText(subject.credits)];
  return (
    <article className={styles.subject}>
      <button type="button" className={styles.head} aria-expanded={open} onClick={onToggle}>
        <span>
          <strong><Highlighted text={subject.name} query={query} /></strong>
          <span className={styles.muted}>{codes.filter(Boolean).join(' · ')}</span>
          <ElectiveTag type={subject.electiveType} />
          {inside && <span className={styles.inside}>En el horario, grupo {inside.group.code}</span>}
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && <Groups subject={subject} query={query} chosenId={inside?.groupId ?? null} />}
    </article>
  );
}

function Groups({ subject, query, chosenId }: { subject: OfferedSubject; query: string; chosenId: number | null }) {
  const { schedule, optionsOf, choose } = usePlanning();
  const preview = usePreview(subject);
  const options = optionsOf(subject.id).groups;
  const action = chosenId === null ? 'Agregar' : 'Cambiar';

  function row(group: Group) {
    // Mientras no se sabe si un grupo se puede elegir, se ofrece: el servidor lo revisa de todas formas al
    // agregarlo.
    const option = options.find(({ id }) => id === group.id);
    const reason = option?.status === 'BLOCKED' ? option.reason : null;
    const chosen = group.id === chosenId;
    return (
      <li key={group.id} className={styles.group} {...(schedule && preview(group, reason !== null))}>
        <div className={styles.info}>
          <b>Grupo {group.code}</b> · <Highlighted text={group.teacher} query={query} />
          {group.sessions.map((session) => (
            <div key={`${session.day}-${session.startHour}`}>{[slotText(session), session.campus?.name].filter(Boolean).join(', ')}</div>
          ))}
          {reason && !chosen && <div className={styles.reason}>{reason}</div>}
        </div>
        {chosen
          ? <Chip tone="highlight">Agregado</Chip>
          : (
            <Button aria-label={`${action} ${subject.name}, grupo ${group.code}`} disabled={!schedule} aria-disabled={reason ? true : undefined}
              onClick={() => choose(subject, group, reason)}>
              {action}
            </Button>
          )}
      </li>
    );
  }
  return <ul>{subject.groups.map(row)}</ul>;
}
