import { ChevronDown, Plus } from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { OfferedSubject, SlotTime } from '../../api/types.ts';
import type { Activity } from '../../format/activity.ts';
import { hoursSummary, teachersOf } from '../../format/groupCard.ts';
import { blockOwner, subjectKey } from '../../format/items.ts';
import { fitText } from '../../format/search.ts';
import type { ScheduleSubject } from '../../format/subjects.ts';
import { useSearch } from '../../state/context.ts';
import { prerequisitesOf } from '../../state/prerequisites.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import type { UsedColors } from '../../format/swatch.ts';
import { ColorButton } from '../../ui/ColorPicker.tsx';
import { ElectiveTag } from '../schedule/ElectiveTag.tsx';
import { Highlighted } from '../schedule/GroupClasses.tsx';
import styles from './cards.module.css';
import { GroupCards } from './GroupCards.tsx';
import { usePlanning } from './planning.ts';
import { revealCard } from './reveal.ts';
import { shown } from './shown.ts';
import type { Options } from './useGroupOptions.ts';

interface CardProps {
  /** `subjectKey` de la materia: la une con sus clases al pasar el cursor (`useLit`). */
  owner: string;
  name: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** En qué va la solicitud de sus grupos. Con `loading`, la ficha espera un momento a saber cuáles se pueden elegir, para desplegarse una sola vez. */
  status: Options['status'];
  /** Cambia cada vez que se pide llevar el foco a esta ficha, como al pulsar su clase en el calendario. */
  called?: object | null;
  color?: ReactNode;
  children: ReactNode;
  groups: () => ReactNode;
  /** El navegador no la dibuja mientras esté fuera de la pantalla: la lista puede tener cientos. */
  light?: boolean;
}

/**
 * Ficha de una materia, la misma en «Mis materias» y en la búsqueda. Se abre al pulsar en cualquier parte: el botón de su
 * nombre se extiende sobre toda ella, y los demás controles van por encima.
 */
function Card({ owner, name, open, onToggle, status, called, color, children, groups, light }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const unfolded = open && status !== 'loading';
  useLayoutEffect(() => { if (called) button.current!.focus({ preventScroll: true }); }, [called]);
  // Si tardan, se abre con «Cargando grupos…» y crece cuando llegan: entonces se vuelve a mostrar.
  useLayoutEffect(() => { if (unfolded) revealCard(card.current!); }, [unfolded, status === 'late', called]);
  return (
    <article ref={card} className={classes(styles.card, unfolded && styles.open, light && !open && styles.light)} data-motion="card" data-subject={owner}>
      <div className={classes(styles.face, color !== undefined && styles.withColor)}>
        {color}
        <div className={styles.data}>
          <button ref={button} type="button" className={styles.name} aria-expanded={open} onClick={onToggle}>{name}</button>
          {children}
        </div>
        <ChevronDown size={18} aria-hidden="true" data-unfolded={open || undefined} />
      </div>
      {unfolded && groups()}
    </article>
  );
}

/** Un número grande y lo que cuenta. */
const Fact = ({ count, one }: { count?: number; one: string }) => <span className={count === undefined ? styles.unknown : ''}><b>{count ?? 0}</b> {count === 1 ? one : `${one}s`}</span>;

interface FactsProps {
  /** Cómo distinguirla de otra que se llama igual. */
  told?: string;
  credits: number;
  /** Sin definir si todavía no se sabe: entonces guarda el lugar. */
  groups?: number;
  children: ReactNode;
}

/** Lo que se ve de una materia sin abrirla, igual en la búsqueda y en «Mis materias»: créditos y grupos. `children` es su botón. */
function Facts({ told, credits, groups, children }: FactsProps) {
  return (
    <>
      {told && <p className={styles.muted}>{told}</p>}
      <div className={styles.foot}>
        <p className={styles.facts}>
          {credits > 0 ? <Fact count={credits} one="crédito" /> : <span>Créditos sin registrar</span>}
          <span aria-hidden="true">·</span>
          <Fact count={groups} one="grupo" />
        </p>
        {children}
      </div>
    </>
  );
}

interface MineProps {
  item: ScheduleSubject;
  /** Cuántos grupos tiene y cuántos sirven. Sin definir mientras se cuentan. */
  groups?: number;
  fit?: string | null;
  told?: string;
  open: boolean;
  options: Options;
  taken: SlotTime[];
  used: UsedColors;
  called: object | null;
}

/** Materia del horario, con grupo o sin él. */
export const MineCard = memo(function MineCard({ item, groups, fit, told, open, options, taken, used, called }: MineProps) {
  const { toggleMine, removeSubject, recolorSubject, releaseGroup } = usePlanning();
  const { subject, color, group } = item;
  return (
    <Card owner={subjectKey(subject.id)} name={subject.name} open={open} onToggle={() => toggleMine(subject.id)} status={options.status} called={called}
      color={<ColorButton name={subject.name} color={color} used={used} onTry={tryColor(subjectKey(subject.id))} onPick={(next) => recolorSubject(subject, next)} />}
      groups={() => <GroupCards subject={subject} options={options} chosenId={group?.id ?? null} taken={taken} />}>
      <Facts told={told} credits={subject.credits} groups={groups}>
        <Button variant="quiet" aria-label={`Quitar ${subject.name}`} onClick={() => removeSubject(subject)}>Quitar</Button>
      </Facts>
      {group ? (
        <div className={styles.now}>
          <p>Grupo {group.code} · {teachersOf(group)}</p>
          {hoursSummary(group.sessions).map((line) => <p key={line}>{line}</p>)}
        </div>
      ) : <p className={styles.fit}><b>Sin grupo</b>{fit && ` · ${fit}`}</p>}
      <ElectiveTag type={subject.electiveType} />
      {open && group && (
        <p className={styles.release}><TextButton onClick={() => releaseGroup(subject)}>Sacar del calendario</TextButton> y dejarla aquí, sin grupo.</p>
      )}
    </Card>
  );
});

interface FoundProps {
  subject: OfferedSubject;
  told?: string;
  /** La misma materia en el horario, si ya está. */
  mine: ScheduleSubject | null;
  query: string;
  open: boolean;
  options: Options;
  taken: SlotTime[];
  /** Falta un horario donde agregarla: no se dice si sus grupos se pueden elegir. */
  idle: boolean;
  /** El horario no tiene nada, así que todos sus grupos sirven. */
  empty: boolean;
  /** Número de la búsqueda en que salió, y si sus filtros descartan grupos. */
  round: number;
  folding: boolean;
}

/** Materia encontrada en la oferta. */
export const FoundCard = memo(function FoundCard({ subject, told, mine, query, open, options, taken, idle, empty, round, folding }: FoundProps) {
  const { toggleFound, addSubject } = usePlanning();
  const { studyPlanIds } = useSearch();
  // Se piden al abrir, a la vez que los grupos, para que lleguen juntos y la ficha no cambie de alto después.
  useEffect(() => { if (open) prerequisitesOf(subject.id, studyPlanIds).catch(() => {}); }, [open, subject.id, studyPlanIds]);
  return (
    <Card owner={subjectKey(subject.id)} name={<Highlighted text={subject.name} query={query} />} open={open} onToggle={() => toggleFound(subject.id)}
      status={options.status} light
      groups={() => (
        <GroupCards subject={subject} known={subject.groups} idle={idle} found={{ round, ids: folding ? subject.groups.map(({ id }) => id) : null }} options={options} chosenId={mine?.group?.id ?? null} taken={taken} query={query}
          action={mine?.group ? 'Cambiar a este grupo' : mine ? 'Elegir este grupo' : 'Agregar'} />
      )}>
      <Facts told={told} credits={subject.credits} groups={subject.counts?.total}>
        {!mine && <Button variant="quiet" aria-label={`Agregar ${subject.name}`} onClick={() => addSubject(subject)}><Plus size={16} aria-hidden="true" />Agregar</Button>}
      </Facts>
      {/* La línea está aunque no diga nada: si apareciera al agregar la primera materia, la lista se correría. */}
      {!idle && <p className={classes(styles.fit, subject.counts?.selectable === 0 && styles.without)}>{subject.counts && fitText(subject.counts, empty)}</p>}
      <ElectiveTag type={subject.electiveType} />
      {mine && <p className={styles.inside}>En el horario, {mine.group ? `grupo ${mine.group.code}` : 'sin grupo'}</p>}
    </Card>
  );
});

/** Actividad personal, con todos sus días. Pulsarla en cualquier parte la edita. */
export const ActivityCard = memo(function ActivityCard({ activity, used }: { activity: Activity; used: UsedColors }) {
  const { editActivity, recolorActivity } = usePlanning();
  const { key, label, color, blocks } = activity;
  return (
    <article className={styles.card} data-motion="card" data-subject={blockOwner(activity)}>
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
