import { ChevronDown } from 'lucide-react';
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Entry, OfferedSubject, SlotTime } from '../../api/types.ts';
import type { Activity } from '../../format/activity.ts';
import { hoursSummary, teachersOf } from '../../format/groupCard.ts';
import { creditsText } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import type { UsedColors } from '../../format/swatch.ts';
import { ColorButton } from '../../ui/ColorPicker.tsx';
import { ElectiveTag } from '../schedule/ElectiveTag.tsx';
import styles from './cards.module.css';
import { GroupCards, Highlighted } from './GroupCards.tsx';
import { usePlanning } from './planning.ts';
import { revealCard } from './reveal.ts';
import { shown, subjectKey } from './shown.ts';
import type { Options } from './useGroupOptions.ts';

interface CardProps {
  name: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** Se está abriendo: la ficha espera un momento a saber qué grupos se pueden elegir, para desplegarse una sola vez. */
  waiting: boolean;
  /** Cambia cada vez que se pide llevar el foco a esta ficha, como al pulsar su clase en el calendario. */
  called?: object | null;
  color?: ReactNode;
  children: ReactNode;
  groups: () => ReactNode;
}

/**
 * Ficha de una materia, la misma en «Mis materias» y en la búsqueda. Se abre al pulsar en cualquier parte: el botón de su
 * nombre se extiende sobre toda ella, y los demás controles van por encima.
 */
function Card({ name, open, onToggle, waiting, called, color, children, groups }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const unfolded = open && !waiting;
  useLayoutEffect(() => { if (called) button.current!.focus({ preventScroll: true }); }, [called]);
  useLayoutEffect(() => { if (unfolded) revealCard(card.current!); }, [unfolded, called]);
  return (
    <article ref={card} className={classes(styles.card, unfolded && styles.open)} data-motion="card">
      <div className={classes(styles.face, color !== undefined && styles.withColor)}>
        {color}
        <div className={styles.data}>
          <button ref={button} type="button" className={styles.name} aria-expanded={open} onClick={onToggle}>{name}</button>
          {children}
        </div>
        <ChevronDown size={18} aria-hidden="true" />
      </div>
      {unfolded && groups()}
    </article>
  );
}

interface MineProps {
  entry: Entry;
  open: boolean;
  options: Options;
  taken: SlotTime[];
  used: UsedColors;
  called: object | null;
}

/** Materia del horario. */
export const MineCard = memo(function MineCard({ entry, open, options, taken, used, called }: MineProps) {
  const { toggleMine, removeSubject, recolorSubject } = usePlanning();
  const { subject, group } = entry;
  const codes = [subject.internalCode, subject.sniesCode].filter(Boolean).join(' / ');
  return (
    <Card name={subject.name} open={open} onToggle={() => toggleMine(subject.id)} waiting={options.status === 'loading'} called={called}
      color={<ColorButton name={subject.name} color={entry.color} used={used} onTry={tryColor(subjectKey(subject.id))} onPick={(color) => recolorSubject(entry, color)} />}
      groups={() => <GroupCards subject={subject} groups={options.groups} options={options} chosenId={entry.groupId} taken={taken} />}>
      <div className={styles.now}>
        <p>Grupo {group.code} · {teachersOf(group)}</p>
        {hoursSummary(group.sessions).map((line) => <p key={line}>{line}</p>)}
      </div>
      <ElectiveTag type={subject.electiveType} />
      <div className={styles.foot}>
        <p className={styles.muted}>{creditsText(subject.credits)} · {codes}</p>
        <Button variant="quiet" aria-label={`Quitar ${subject.name}`} onClick={() => removeSubject(entry)}>Quitar</Button>
      </div>
    </Card>
  );
});

interface FoundProps {
  subject: OfferedSubject;
  /** La misma materia en el horario, si ya está. */
  entry: Entry | null;
  query: string;
  open: boolean;
  options: Options;
  taken: SlotTime[];
  /** Falta un horario donde agregarla: no hay estados que esperar. */
  idle: boolean;
}

/** Materia encontrada en la oferta. */
export const FoundCard = memo(function FoundCard({ subject, entry, query, open, options, taken, idle }: FoundProps) {
  const { toggleFound } = usePlanning();
  const codes = [`Cód. ${subject.internalCode}`, subject.sniesCode && `SNIES ${subject.sniesCode}`, creditsText(subject.credits)];
  return (
    <Card name={<Highlighted text={subject.name} query={query} />} open={open} onToggle={() => toggleFound(subject.id)}
      waiting={!idle && options.status === 'loading'}
      groups={() => (
        <GroupCards subject={subject} groups={subject.groups} options={options} chosenId={entry?.groupId ?? null} taken={taken} query={query}
          action={entry ? 'Cambiar a este grupo' : 'Agregar'} />
      )}>
      <p className={styles.muted}>{codes.filter(Boolean).join(' · ')}</p>
      <ElectiveTag type={subject.electiveType} />
      {entry && <p className={styles.inside}>En el horario, grupo {entry.group.code}</p>}
    </Card>
  );
});

/** Actividad personal, con todos sus días. Pulsarla en cualquier parte la edita. */
export const ActivityCard = memo(function ActivityCard({ activity, used }: { activity: Activity; used: UsedColors }) {
  const { editActivity, recolorActivity } = usePlanning();
  const { key, label, color, blocks } = activity;
  return (
    <article className={styles.card} data-motion="card">
      <div className={classes(styles.face, styles.withColor)}>
        <ColorButton name={label} color={color} used={used} onTry={tryColor(key)} onPick={(next) => recolorActivity(activity, next)} />
        <div className={styles.data}>
          <h3 className={styles.name}>{label}</h3>
          {hoursSummary(blocks).map((line) => <p key={line}>{line}</p>)}
          <div className={styles.foot}>
            <p className={styles.muted}>Bloque personal</p>
            <Button variant="quiet" className={styles.whole} aria-label={`Editar ${label}`} onClick={() => editActivity(activity)}>Editar</Button>
          </div>
        </div>
      </div>
    </article>
  );
});

/** Muestra en el calendario un color sin aplicarlo; null lo quita. */
const tryColor = (key: string) => (color: string | null): void => shown.set({ trial: color ? { key, color } : null });
