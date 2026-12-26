import { Check, MapPin, Plus, User, X } from 'lucide-react';
import { memo, useEffect, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import type { Group, GroupOption, SlotTime, Subject } from '../../api/types.ts';
import { groupParts } from '../../format/groupCard.ts';
import { highlight, hourRange, shortDay } from '../../format/text.ts';
import { stretches } from '../../format/week.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { classes } from '../../ui/classes.ts';
import { Words } from '../schedule/Words.tsx';
import styles from './cards.module.css';
import { usePlanning } from './planning.ts';
import { shown } from './shown.ts';
import type { Options } from './useGroupOptions.ts';

/** Marca lo que coincide con la búsqueda. */
export function Highlighted({ text, query }: { text: string; query: string }): ReactNode {
  return query ? highlight(text, query).map((part, index) => (part.hit ? <mark key={index}>{part.text}</mark> : part.text)) : text;
}

const STATUS = {
  CHOSEN: <Chip small tone="chosen"><Check size={14} aria-hidden="true" />Elegido</Chip>,
  AVAILABLE: <Chip small tone="highlight"><Check size={14} aria-hidden="true" />Compatible</Chip>,
  BLOCKED: <Chip small tone="danger"><X size={14} aria-hidden="true" />No se puede</Chip>,
};

interface GroupCardsProps {
  subject: Subject;
  groups: Group[];
  options: Options;
  /** Grupo que tiene la materia en el horario; null si no está. */
  chosenId: number | null;
  /** Lo que ocupa el resto del horario, para señalar las clases que se cruzan. */
  taken: SlotTime[];
  /** Lo que hace elegir uno, si se quiere decir con palabras: «Agregar». */
  action?: string;
  query?: string;
}

/** Grupos de una materia, uno por tarjeta. Un clic elige; pasar el cursor o el foco muestra cómo quedaría. */
export function GroupCards({ subject, groups, options, chosenId, taken, action, query = '' }: GroupCardsProps) {
  const { retry } = usePlanning();
  // Si la lista desaparece bajo el cursor, el navegador no avisa que salió.
  useEffect(() => hidePreview, []);
  if (options.status === 'failed') {
    return (
      <p className={styles.problem} role="alert" data-motion="fold">
        No se pudieron cargar los grupos. <TextButton onClick={() => retry(subject.id)}>Reintentar</TextButton>
      </p>
    );
  }
  if (groups.length === 0) return <p className={styles.problem} role="status" data-motion="fold">Cargando grupos…</p>;
  return (
    <div className={styles.groups} role="group" aria-label={`Grupos de ${subject.name}`} data-motion="fold">
      {groups.map((group) => (
        <GroupCard key={group.id} subject={subject} group={group} option={options.groups.find(({ id }) => id === group.id)} chosen={group.id === chosenId}
          taken={taken} action={action} query={query} />
      ))}
    </div>
  );
}

const hidePreview = (): void => { if (shown.get().preview) shown.set({ preview: null }); };

/**
 * Eventos que muestran la vista previa con el cursor o con el foco del teclado. Con toque no hay vista previa. Cuenta que el
 * cursor se mueva, no que entre: si la lista se corre y otro grupo queda bajo el cursor quieto, nadie lo está señalando.
 */
const previewOn = (subject: Subject, group: Group, blocked: boolean) => {
  const show = (): void => {
    const { preview } = shown.get();
    if (preview?.group !== group || preview.blocked !== blocked) shown.set({ preview: { subject, group, blocked } });
  };
  return {
    onPointerMove: ({ pointerType }: PointerEvent) => { if (pointerType !== 'touch') show(); },
    onPointerLeave: hidePreview,
    onFocus: ({ target }: FocusEvent) => { if (target.matches(':focus-visible')) show(); },
    onBlur: hidePreview,
  };
};

const GroupCard = memo(function GroupCard({ subject, group, option, chosen, taken, action, query }: {
  subject: Subject; group: Group; option?: GroupOption; chosen: boolean; taken: SlotTime[]; action?: string; query: string;
}) {
  // El elegido también se envía: puede haber un cambio sin responder, y entonces elegirlo es volver a él (R058).
  const { choose } = usePlanning();
  // Mientras no se sabe si un grupo se puede elegir, se ofrece: el servidor lo revisa de todas formas.
  const reason = !chosen && option?.status === 'BLOCKED' ? option.reason : null;
  const status = chosen ? 'CHOSEN' : reason !== null ? 'BLOCKED' : option && 'AVAILABLE';
  const crossed = (slot: SlotTime): boolean => reason !== null && stretches(slot, taken).some((part) => part.crossed);
  return (
    <button type="button" className={styles.option} aria-pressed={chosen} aria-disabled={reason !== null || undefined}
      {...previewOn(subject, group, reason !== null)} onClick={() => choose(subject, group, reason)}>
      <span className={styles.optionHead}><b>Grupo {group.code}</b>{status && STATUS[status]}</span>
      {reason && <span className={styles.reason}>{reason}</span>}
      {groupParts(group).map(({ teacher, places }) => (
        <span key={teacher} className={styles.part}>
          <span className={styles.teacher}><User size={16} aria-hidden="true" /><span><Highlighted text={teacher} query={query} /></span></span>
          {places.map(({ campus, classes: list }) => (
            <span key={campus} className={styles.place}>
              <span className={styles.campus}><MapPin size={16} aria-hidden="true" /><span>{campus ?? 'Sede sin registrar'}</span></span>
              {list.map((slot) => (
                <span key={`${slot.day}-${slot.startHour}-${slot.room}`} className={classes(styles.class, crossed(slot) && styles.crossed)}>
                  <span className={styles.day}>{shortDay(slot.day)}</span>
                  <span>{hourRange(slot)}</span>
                  <b><Words text={slot.room || 'Sin salón'} /></b>
                </span>
              ))}
            </span>
          ))}
        </span>
      ))}
      {action && status !== 'CHOSEN' && status !== 'BLOCKED' && <span className={styles.action}><Plus size={16} aria-hidden="true" />{action}</span>}
    </button>
  );
});
