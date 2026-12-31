import { CalendarDays, ListChecks, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { Schedule } from '../../api/types.ts';
import { Button } from '../../ui/Button.tsx';
import { CreditLine } from '../schedule/CreditMeter.tsx';
import type { Tryout } from './planning.ts';
import { Crossings } from './Crossings.tsx';
import styles from './parts.module.css';

/** Lo que se ve por debajo de 1024 px, una cosa a la vez (R043). */
export type Part = 'search' | 'schedule' | 'mine';

const PARTS = [
  { part: 'search', name: 'Buscar', icon: Search },
  { part: 'schedule', name: 'Horario', icon: CalendarDays },
  { part: 'mine', name: 'Mis materias', icon: ListChecks },
] as const;

interface PartsBarProps {
  part: Part;
  onPart: (part: Part) => void;
  schedule: Schedule | null;
  /** Materias del horario. */
  count: number;
  /** Grupo que se está viendo en el horario: sus botones ocupan el lugar de las partes. */
  held: Tryout | null;
  onChoose: () => void;
  onBack: () => void;
}

/**
 * Borde inferior del planificador en pantallas angostas: las tres partes, con los créditos siempre a la vista. Publica en
 * `--parts` cuánto mide, para que los avisos salgan por encima y el pie de página le deje su lugar.
 */
export function PartsBar({ part, onPart, schedule, count, held, onChoose, onBack }: PartsBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => style.setProperty('--parts', `${bar.current!.offsetHeight}px`));
    observer.observe(bar.current!);
    return () => {
      observer.disconnect();
      style.removeProperty('--parts');
    };
  }, []);
  return (
    <div ref={bar} className={styles.bar} data-parts>
      {schedule && <CreditLine schedule={schedule} />}
      {held ? <HeldPanel held={held} onChoose={onChoose} onBack={onBack} /> : (
        <nav className={styles.parts} aria-label="Partes del planificador">
          {PARTS.map(({ part: own, name, icon: Icon }) => (
            <button key={own} type="button" className={styles.part} aria-current={own === part ? 'true' : undefined} onClick={() => onPart(own)}>
              <Icon size={20} aria-hidden="true" /><span>{name}{own === 'mine' && ` (${count})`}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

/** Lo que se puede hacer con un grupo mientras se ve punteado en el horario (D243). */
function HeldPanel({ held: { subject, group, reason, conflicts }, onChoose, onBack }: { held: Tryout; onChoose: () => void; onBack: () => void }) {
  const id = useId();
  const text = useRef<HTMLDivElement>(null);
  const back = useRef(onBack);
  useEffect(() => { back.current = onBack; });
  useEffect(() => {
    text.current!.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) back.current(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  return (
    <section className={styles.held} aria-labelledby={id}>
      <div ref={text} className={styles.what} tabIndex={-1}>
        <h2 id={id}>{subject.name}, grupo {group.code}</h2>
        {reason === null ? <p>Así quedaría en tu horario.</p> : <p className={styles.reason}><TriangleAlert size={16} aria-hidden="true" />{conflicts.length ? 'Se cruza' : reason}</p>}
        {conflicts.length > 0 && <Crossings conflicts={conflicts} groupId={group.id} />}
      </div>
      <div className={styles.buttons}>
        <Button onClick={onBack}>Volver</Button>
        {reason === null && <Button variant="primary" onClick={onChoose}>Elegir este grupo</Button>}
      </div>
    </section>
  );
}
