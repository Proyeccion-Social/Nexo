import { Check, ChevronDown, Plus, TriangleAlert, X } from 'lucide-react';
import { memo, useEffect, useId, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent } from 'react';
import type { Group, GroupOption, SlotTime, Subject } from '../../api/types.ts';
import { orderGroups, type GroupOrder } from '../../format/groupOrder.ts';
import { plural } from '../../format/text.ts';
import { stretches } from '../../format/week.ts';
import { TextButton } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { classes } from '../../ui/classes.ts';
import { shake } from '../../ui/motion.ts';
import { useAccount } from '../account/AccountDialogs.tsx';
import { GroupClasses } from '../schedule/GroupClasses.tsx';
import { Prerequisites } from '../schedule/Prerequisites.tsx';
import styles from './cards.module.css';
import { Crossings } from './Crossings.tsx';
import { FEW_GROUPS, QuickFilter } from './QuickFilter.tsx';
import { usePlanning } from './planning.ts';
import { shown, strikeCrossings } from './shown.ts';
import type { Options } from './useGroupOptions.ts';

const STATUS = {
  CHOSEN: <Chip small tone="chosen"><Check size={14} aria-hidden="true" />Elegido</Chip>,
  AVAILABLE: <Chip small tone="highlight"><Check size={14} aria-hidden="true" />Compatible</Chip>,
  CROSSED: <Chip small tone="danger"><X size={14} aria-hidden="true" />Se cruza</Chip>,
  BLOCKED: <Chip small><X size={14} aria-hidden="true" />No se puede</Chip>,
};

interface GroupCardsProps {
  subject: Subject;
  /** Los que se muestran mientras llegan los de `options`, que son todos y con su estado. */
  known?: Group[];
  options: Options;
  /** Grupo que tiene la materia en el horario; null si no está o si está sin grupo. */
  chosenId: number | null;
  /** Lo que ocupa el resto del horario, para señalar las clases que se cruzan. */
  taken: SlotTime[];
  /** Lo que hace elegir uno, si se quiere decir con palabras: «Agregar». */
  action?: string;
  query?: string;
  /** Búsqueda en la que salió la materia, y qué grupos cumplen sus filtros. `ids` es null si ninguno descarta grupos. */
  found?: { round: number; ids: number[] | null };
  /** Sin un horario donde ponerlos, no se dice si se pueden elegir. */
  idle?: boolean;
}

/** Grupos de una materia, uno por tarjeta. Un clic elige; pasar el cursor o el foco muestra cómo quedaría. */
export function GroupCards({ subject, known = [], options, chosenId, taken, action, query = '', found, idle }: GroupCardsProps) {
  const { retry } = usePlanning();
  const [quick, setQuick] = useState<number[] | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const foldId = useId();
  // Si la lista desaparece bajo el cursor, el navegador no avisa que salió.
  useEffect(() => hidePreview, []);
  // El orden se decide cuando llegan los estados y se conserva hasta que se cierra, para que nada se corra bajo el cursor (R181).
  // Con otra búsqueda cambian los grupos que cumplen, y entonces sí se vuelve a decidir.
  const order = useRef<{ round: number | undefined; of: GroupOrder } | null>(null);
  if (options.status === 'ready' && order.current?.round !== found?.round) order.current = null;
  if (options.status === 'ready' && !order.current) order.current = { round: found?.round, of: orderGroups(options.groups, chosenId, found?.ids ?? null) };

  if (options.status === 'failed') {
    return (
      <p className={styles.problem} role="alert" data-motion="fold">
        No se pudieron cargar los grupos. <TextButton onClick={() => retry(subject.id)}>Reintentar</TextButton>
      </p>
    );
  }
  const groups: Group[] = options.groups.length ? options.groups : known;
  if (groups.length === 0) return <p className={styles.problem} role="status" data-motion="fold">Cargando grupos…</p>;
  const { first, folded } = order.current?.of ?? { first: groups.map(({ id }) => id), folded: [] };
  const cards = (ids: number[]) => ids.filter((id) => !quick || quick.includes(id)).flatMap((id) => {
    const group = groups.find((one) => one.id === id);
    if (!group) return [];
    return [<GroupCard key={id} subject={subject} group={group} option={idle ? undefined : options.groups.find((one) => one.id === id)} chosen={id === chosenId}
      taken={taken} action={action} query={query} marked={found !== undefined} />];
  });
  // El que se elige entre los plegados sale de ahí: el elegido siempre está a la vista (R036).
  const apart = unfolded ? undefined : folded.find((id) => id === chosenId);
  const main = cards(apart === undefined ? first : [apart, ...first]);
  const rest = cards(folded.filter((id) => id !== apart));
  return (
    <div className={styles.inner} data-motion="fold">
      <Prerequisites subjectId={subject.id} />
      {options.groups.length > FEW_GROUPS && <QuickFilter subjectId={subject.id} groups={options.groups} onChange={setQuick} />}
      <div className={styles.groups} role="group" aria-label={`Grupos de ${subject.name}`}>
        {main}
        {rest.length > 0 && (
          <button type="button" className={styles.rest} aria-expanded={unfolded} aria-controls={unfolded ? foldId : undefined} onClick={() => setUnfolded(!unfolded)}>
            {plural(rest.length, 'grupo')} que no {rest.length === 1 ? 'cumple' : 'cumplen'} tus filtros<ChevronDown size={18} aria-hidden="true" />
          </button>
        )}
        {unfolded && rest.length > 0 && <div id={foldId} className={styles.others}>{rest}</div>}
      </div>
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

/** Cuánto hay que mantener el dedo, y cuánto puede moverse antes de ser un desplazamiento, en píxeles. */
const PRESS_MS = 500;
const SLACK = 10;

/**
 * Mantener presionada la tarjeta hace lo mismo que «Ver en mi horario» (D243). Al soltar no se elige el grupo, y no sale el menú del
 * navegador.
 */
function useLongPress(action?: () => void) {
  const from = useRef<{ x: number; y: number; timer: number } | null>(null);
  const stop = (): void => {
    clearTimeout(from.current?.timer);
    from.current = null;
  };
  useEffect(() => stop, []);
  if (!action) return {};
  return {
    onPointerDown({ pointerType, isPrimary, clientX, clientY }: PointerEvent) {
      stop();
      if (pointerType !== 'touch' || !isPrimary) return;
      const timer = window.setTimeout(() => {
        from.current = null;
        ignoreRelease();
        action();
      }, PRESS_MS);
      from.current = { x: clientX, y: clientY, timer };
    },
    onPointerMove({ clientX, clientY }: PointerEvent) {
      if (from.current && Math.hypot(clientX - from.current.x, clientY - from.current.y) > SLACK) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu(event: MouseEvent) { if (from.current) event.preventDefault(); },
  };
}

/** El dedo sigue abajo, sobre lo que haya aparecido en ese lugar: lo que haga al soltarse no cuenta, hasta el siguiente toque. */
function ignoreRelease(): void {
  const ignore = (event: Event): void => {
    // Con el teclado no hay dedo que soltar.
    if (event instanceof UIEvent && event.type === 'click' && event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const names = ['click', 'contextmenu'];
  for (const name of names) addEventListener(name, ignore, true);
  addEventListener('pointerdown', () => { for (const name of names) removeEventListener(name, ignore, true); }, { capture: true, once: true });
}

interface GroupCardProps {
  subject: Subject;
  group: Group;
  option?: GroupOption;
  chosen: boolean;
  taken: SlotTime[];
  action?: string;
  query: string;
  /** Si se señalan las clases que son en otra sede. */
  marked: boolean;
}

/** El botón que elige se extiende sobre toda la tarjeta, y «¿Algo está mal?» va por encima (D238). */
const GroupCard = memo(function GroupCard({ subject, group, option, chosen, taken, action, query, marked }: GroupCardProps) {
  // El elegido también se envía: puede haber un cambio sin responder, y entonces elegirlo es volver a él (R058).
  const { choose, tryOut } = usePlanning();
  const { report } = useAccount();
  // Mientras no se sabe si un grupo se puede elegir, se ofrece: el servidor lo revisa de todas formas.
  const reason = !chosen && option?.status === 'BLOCKED' ? option.reason : null;
  const conflicts = (reason !== null && option?.conflicts) || [];
  const status = chosen ? 'CHOSEN' : conflicts.length ? 'CROSSED' : reason !== null ? 'BLOCKED' : option && 'AVAILABLE';
  const viewing = tryOut && !chosen ? (): void => tryOut({ subject, group, reason, conflicts }) : undefined;
  const crossingsId = useId();
  const press = useLongPress(viewing);
  const crossed = (slot: SlotTime): boolean => reason !== null && stretches(slot, taken).some((part) => part.crossed);
  return (
    <div className={classes(styles.option, chosen && styles.chosen, reason !== null && styles.blocked)} {...previewOn(subject, group, reason !== null)} {...press}>
      <button type="button" className={styles.choose} aria-pressed={chosen} aria-disabled={reason !== null || undefined}
        aria-describedby={conflicts.length ? crossingsId : undefined} onClick={({ currentTarget }) => {
        if (conflicts.length) {
          shake(currentTarget.parentElement!);
          strikeCrossings(conflicts);
        }
        choose(subject, group, reason);
      }}>
        <span className={styles.optionHead}><b>Grupo {group.code}</b>{status && STATUS[status]}</span>
        {reason && !conflicts.length && <span className={styles.reason}>{reason}</span>}
        <GroupClasses group={group} query={query} crossed={crossed} marked={marked} />
        {group.openReport && <span className={styles.report}><TriangleAlert size={16} aria-hidden="true" />Hay un reporte en revisión</span>}
        {action && !chosen && reason === null && <span className={styles.action}><Plus size={16} aria-hidden="true" />{action}</span>}
      </button>
      {conflicts.length > 0 && <Crossings id={crossingsId} conflicts={conflicts} groupId={group.id} />}
      <p className={styles.wrong}>
        {viewing && <TextButton aria-label={`Ver en mi horario el grupo ${group.code}`} onClick={viewing}>Ver en mi horario</TextButton>}
        <TextButton aria-label={`¿Algo está mal? Reportar el grupo ${group.code}`} onClick={() => report({ subject, group })}>¿Algo está mal?</TextButton>
      </p>
    </div>
  );
});
