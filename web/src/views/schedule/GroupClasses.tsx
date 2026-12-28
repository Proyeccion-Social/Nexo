import { MapPin, User } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Group, SlotTime } from '../../api/types.ts';
import { groupParts } from '../../format/groupCard.ts';
import { highlight, hourRange, shortDay } from '../../format/text.ts';
import { classes } from '../../ui/classes.ts';
import styles from './GroupClasses.module.css';
import { Words } from './Words.tsx';

/** Marca lo que coincide con la búsqueda. */
export function Highlighted({ text, query }: { text: string; query: string }): ReactNode {
  return query ? highlight(text, query).map((part, index) => (part.hit ? <mark key={index}>{part.text}</mark> : part.text)) : text;
}

interface GroupClassesProps {
  group: Group;
  /** Se marca en el nombre del docente. */
  query?: string;
  /** Si una clase se cruza con algo del horario: se ve en rojo. */
  crossed?: (slot: SlotTime) => boolean;
  /** Señala las clases que son en una sede distinta de las buscadas (R034). */
  marked?: boolean;
}

/** Docente, sede y clases de un grupo, igual en su tarjeta y en la ventana de una clase. Solo usa `span`, porque la tarjeta es un botón. */
export function GroupClasses({ group, query = '', crossed, marked }: GroupClassesProps) {
  return groupParts(group).map(({ teacher, places }) => (
    <span key={teacher} className={styles.part}>
      <span className={styles.teacher}><User size={16} aria-hidden="true" /><span><Highlighted text={teacher} query={query} /></span></span>
      {places.map(({ campus, other, classes: list }) => (
        <span key={campus} className={classes(styles.place, marked && other && styles.other)}>
          <span className={styles.campus}>
            <MapPin size={16} aria-hidden="true" /><span>{campus ?? 'Sede sin registrar'}{marked && other && <> · <b>otra sede</b></>}</span>
          </span>
          {list.map((slot) => (
            <span key={`${slot.day}-${slot.startHour}-${slot.room}`} className={classes(styles.class, crossed?.(slot) && styles.crossed)}>
              <span className={styles.day}>{shortDay(slot.day)}</span>
              <span>{hourRange(slot)}</span>
              <b><Words text={slot.room || 'Sin salón'} /></b>
            </span>
          ))}
        </span>
      ))}
    </span>
  ));
}
