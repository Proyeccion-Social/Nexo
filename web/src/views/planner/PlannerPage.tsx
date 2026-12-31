import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group, GroupOption, Schedule, SlotTime, Subject } from '../../api/types.ts';
import { activityOf } from '../../format/activity.ts';
import { scheduleSubjects } from '../../format/subjects.ts';
import { suggestedColor } from '../../format/swatch.ts';
import { useOffer, usePlanner, useSearch, useSession } from '../../state/context.ts';
import { loadOffer } from '../../state/offer.ts';
import { guestImport, openPlanner } from '../../state/guest-import.ts';
import { addSubject } from '../../state/planner.ts';
import { countingKey, countOwn, followSchedule, runSearch } from '../../state/search.ts';
import { useStore } from '../../state/store.ts';
import { visit } from '../../state/visit.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Moving } from '../../ui/Moving.tsx';
import { flushSync } from 'react-dom';
import { dismissAction, toast } from '../../ui/Toast.tsx';
import { useLate } from '../../ui/useLate.ts';
import { useMedia } from '../../ui/useMedia.ts';
import { useSky } from '../../ui/useSky.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { BlockForm, formTitle, suggestedSlot, type FormTarget } from './BlockForm.tsx';
import { CalendarPane, type Offered } from './CalendarPane.tsx';
import { Column, type Tab } from './Column.tsx';
import { KeepPlace, type Places } from './KeepPlace.tsx';
import { MySubjects } from './MySubjects.tsx';
import { PartsBar, type Part } from './PartsBar.tsx';
import styles from './planner.module.css';
import { PlanningContext, type Planning, type Tryout } from './planning.ts';
import { changed, run } from './run.ts';
import { SearchPane } from './SearchPane.tsx';
import { shown, showNothing } from './shown.ts';
import { useAddress, useWantedSchedule } from './useAddress.ts';
import { useGroupOptions } from './useGroupOptions.ts';
import { useLit } from './useLit.ts';
import { useSearchAddress, useWriteAddress } from './useSearchAddress.ts';
import { useUndoKeys } from './useUndoKeys.ts';

/**
 * Planificador. Aquí se resuelven la espera, los errores y la falta de semestre; lo demás está en `Planner`.
 */
export function PlannerPage() {
  useSky();
  const { status, semester } = useOffer();
  const { ready, user } = useSession();
  const { status: loaded, error, schedule } = usePlanner();
  const wanted = useWantedSchedule();
  const [opened, setOpened] = useState(false);
  const { turn } = useStore(visit);
  const saving = useStore(guestImport).status === 'saving';
  // Al llegar con otro horario en la dirección, no se muestra antes el que estaba abierto.
  const other = !opened && wanted !== undefined && schedule?.id !== wanted;
  const waiting = saving || !ready || status === 'loading' || loaded === 'loading' || (loaded === 'ready' && other);
  const late = useLate(waiting);
  const userId = user?.id;
  const first = useRef(wanted);
  useEffect(() => {
    if (!ready || status !== 'ready') return;
    let current = true;
    setOpened(false);
    void openPlanner(first.current).then(() => { if (current) setOpened(true); });
    return () => { current = false; };
  }, [ready, userId, status, semester?.id]);
  useEffect(() => { first.current = wanted; }, [wanted]);
  const openSchedule = useAddress(opened);
  useSearchAddress(ready && status === 'ready', userId);

  if (status === 'failed' || loaded === 'failed') {
    return (
      <div className={`${frame.page} ${frame.text}`}>
        <Heading title="No se pudo abrir el planificador" />
        <p role="alert">{error instanceof Error ? error.message : 'No se pudo cargar la oferta. Revisa tu conexión e inténtalo de nuevo.'}</p>
        <div><Button variant="primary" onClick={() => { void (status === 'failed' ? loadOffer() : openPlanner()); }}>Reintentar</Button></div>
      </div>
    );
  }
  // Mientras el horario de invitado pasa a la cuenta no se puede cambiar: lo que se hiciera en ese momento se perdería.
  if (waiting) {
    return (
      <div className={frame.page}>
        <Heading title="Planificador" />
        <p className={frame.muted} role="status">{late && (saving ? 'Guardando en tu cuenta el horario que armaste…' : 'Cargando…')}</p>
      </div>
    );
  }
  if (!semester) {
    return (
      <div className={`${frame.page} ${frame.text}`}>
        <Heading title="Planificador" />
        <p className={frame.empty}>No hay un semestre activo con oferta cargada.</p>
      </div>
    );
  }
  // Las materias abiertas y lo que se estaba escribiendo son de quien terminó su visita.
  return <Planner key={turn} onSchedule={openSchedule} />;
}

/** Abre o cierra una materia. `shown` son las que se ven abiertas, que en pantallas angostas es solo una. La última queda al final. */
const toggled = (shown: number[], id: number): number[] => (shown.includes(id) ? shown.filter((other) => other !== id) : [...shown, id]);

/**
 * Une la búsqueda, las materias del horario y el calendario, y guarda lo que comparten: qué parte se ve, las materias abiertas, el
 * día que se ve en el celular y el bloque que se arma. Desde 1024 px el calendario está siempre y a su izquierda va la columna; en
 * pantallas más angostas se ve una parte a la vez, y las demás siguen en la página, ocultas (D241).
 */
function Planner({ onSchedule }: { /** Abre otro horario de la cuenta. */ onSchedule: (id: number) => void }) {
  const { schedule } = usePlanner();
  const { results, campusIds } = useSearch();
  const wide = useMedia('(min-width: 1024px)');
  // Con el ancho, lo que se ve cambia y el estado no: `tab` es la última parte que no fue el calendario, y es la que abre la columna.
  const [{ part, tab }, setPlace] = useState<{ part: Part; tab: Tab }>(() => {
    const filled = schedule && schedule.entries.length + schedule.ungrouped.length + schedule.blocks.length > 0;
    return filled ? { part: 'schedule', tab: 'mine' } : { part: 'search', tab: 'search' };
  });
  const places = useRef<Places>({});
  const [mine, setMine] = useState<number[]>([]);
  const [found, setFound] = useState<number[]>([]);
  const [called, setCalled] = useState<{ subjectId: number } | null>(null);
  const [asked, setAsked] = useState<object | null>(null);
  const [held, setHeld] = useState<(Tryout & { from: Part; opener: Element | null }) | null>(null);
  const [day, setDay] = useState(1);
  const root = useRef<HTMLDivElement>(null);
  const { form, openForm, closeForm } = useForm();
  useSearchOnChange();
  useRoom(root);
  useLit(root);
  useUndoKeys();
  useEffect(() => showNothing, []);
  // «Deshacer» es del horario en que se hizo el cambio.
  useEffect(() => dismissAction, [schedule?.id]);
  const subjects = useMemo(() => (schedule ? scheduleSubjects(schedule) : []), [schedule]);

  // En la columna caben varias materias abiertas; en pantallas más angostas, solo la última. Una que se quitó ya no cuenta.
  const openMine = useMemo(() => mine.filter((id) => subjects.some(({ subject }) => subject.id === id)).slice(wide ? 0 : -1), [mine, subjects, wide]);
  const openFound = useMemo(() => found.slice(wide ? 0 : -1), [found, wide]);
  const needed = [...new Set([...openMine, ...openFound])];
  const { optionsOf, retry, version } = useGroupOptions(needed, schedule, campusIds);
  // Una copia por cada cambio, para que las fichas sepan cuándo volver a dibujarse.
  const options = useMemo(() => new Map(needed.map((id) => [id, optionsOf(id)])), [needed.join(), version, schedule, campusIds]);

  // Lo que se puede llegar a ver en el calendario: los grupos de las materias abiertas en la lista que está a la vista.
  const offered = useMemo((): Offered[] => {
    if (form || !wide) return [];
    const known = (subject: Subject): GroupOption[] => options.get(subject.id)?.groups ?? [];
    const offer = (subject: Subject, groups: Group[]): Offered =>
      ({ subject, groups: groups.map((group) => ({ group, blocked: known(subject).some(({ id, status }) => id === group.id && status === 'BLOCKED') })) });
    if (tab === 'search') return results.filter(({ id }) => openFound.includes(id)).map((subject) => {
      const groups = known(subject);
      return offer(subject, groups.length ? groups : subject.groups);
    });
    return subjects.filter(({ subject }) => openMine.includes(subject.id)).map(({ subject }) => offer(subject, known(subject)));
  }, [form, wide, tab, results, openFound, openMine, subjects, options]);

  const latest = useRef({ schedule, openMine, openFound, part, held });
  useLayoutEffect(() => { latest.current = { schedule, openMine, openFound, part, held }; });
  /** Muestra una parte. Lo que se estaba viendo en el horario sin elegirlo se quita. */
  const show = useCallback((next: Part): void => {
    // Al ver un grupo, la página bajó hasta él: el horario conserva la posición de antes.
    if (!latest.current.held) places.current[latest.current.part] = scrollY;
    shown.set({ held: null });
    setHeld(null);
    setPlace((now) => ({ part: next, tab: next === 'schedule' ? now.tab : next }));
  }, []);
  const tryOut = useCallback((tryout: Tryout): void => {
    const [from, opener] = [latest.current.part, document.activeElement];
    show('schedule');
    shown.set({ held: { subject: tryout.subject, group: tryout.group, blocked: tryout.reason !== null } });
    setHeld({ ...tryout, from, opener });
    // En la vista por día, el primero que tenga clase.
    const days = tryout.group.sessions.map(({ day: own }) => own);
    if (days.length) setDay(Math.min(...days));
  }, [show]);
  useKeptFocus(part);
  // Al ensanchar la ventana el grupo ya se ve con el cursor, y lo de otro horario no aplica a este.
  useEffect(() => () => { shown.set({ held: null }); setHeld(null); }, [wide, schedule?.id]);
  const planning = useMemo((): Planning => ({
    choose: (subject, group, reason) => choose(latest.current.schedule, subject, group, reason),
    ...(!wide && schedule && { tryOut }),
    addSubject: (subject) => { void add(latest.current.schedule, subject); },
    releaseGroup: ({ id, name }) => { void run({ type: 'releaseGroup', subjectId: id }, `${name} salió del calendario. Sigue en «Mis materias», sin grupo.`); },
    removeSubject: ({ id }) => { void run({ type: 'removeSubject', subjectId: id }, 'Materia quitada.'); },
    recolorSubject: ({ id }, color) => { void run({ type: 'recolorSubject', subjectId: id, color }, 'Color cambiado.'); },
    recolorActivity: ({ blocks }, color) => {
      void run({ type: 'changeActivity', change: { remove: [], create: [], update: blocks.map((block) => ({ block, changes: { color } })) } }, 'Color cambiado.');
    },
    editActivity: (activity) => openForm({ activity }),
    toggleMine: (id) => setMine(toggled(latest.current.openMine, id)),
    toggleFound: (id) => setFound(toggled(latest.current.openFound, id)),
    retry,
  }), [openForm, retry, wide, schedule === null, tryOut]);

  const showSubject = useCallback((subjectId: number): void => {
    closeForm();
    show('mine');
    setMine((open) => [...open.filter((id) => id !== subjectId), subjectId]);
    setCalled({ subjectId });
  }, [closeForm, show]);
  const openSearch = useCallback((): void => {
    show('search');
    setAsked({});
  }, [show]);
  const actions = useMemo(() => ({
    onDay: setDay,
    onSubject: showSubject,
    onBlock: (block: Parameters<typeof activityOf>[1]) => openForm({ activity: activityOf(latest.current.schedule!.blocks, block) }),
    onSlot: (slot: SlotTime) => openForm({ activity: null, slots: [slot] }),
    onSchedule,
  }), [showSubject, openForm, onSchedule]);
  const building = form !== null;
  const onBuild = useCallback((): void => {
    if (building) closeForm();
    // En el celular se propone primero el día que se está viendo.
    else openForm({ activity: null, slots: [suggestedSlot(latest.current.schedule!, matchMedia('(max-width: 767px)').matches ? day : 1)] });
  }, [building, day, openForm, closeForm]);

  const mySubjects = <MySubjects schedule={schedule} open={openMine} options={options} called={called} column={wide} onSearch={openSearch} onBuild={onBuild} />;
  const searchPane = <SearchPane schedule={schedule} open={openFound} options={options} called={wide ? asked : null} />;
  const blockForm = form && schedule && (
    <BlockForm key={form.key} target={form.target} schedule={schedule} column={wide} onClose={(saved) => {
      closeForm();
      if (saved) setDay(saved);
    }} />
  );
  return (
    <PlanningContext value={planning}>
      <Moving page className={styles.planner} box={root}>
        {!wide && <KeepPlace part={part} places={places} root={root} />}
        {wide && (
          <Column tab={tab} count={subjects.length} search={searchPane} mine={mySubjects} form={blockForm}
            onTab={(next, focus) => { show(next); if (focus) setAsked({}); }} />
        )}
        <CalendarPane visible={wide || part === 'schedule'} held={held !== null && !wide} schedule={schedule} guest={schedule?.id === 'guest'} day={day} offered={offered} {...actions} />
        {!wide && (
          <>
            <section className={styles.found} aria-label="Buscar materias" hidden={part !== 'search'}>{searchPane}</section>
            <section className={styles.below} aria-label="Mis materias" hidden={part !== 'mine'}>{mySubjects}</section>
          </>
        )}
      </Moving>
      {!wide && (
        <PartsBar part={part} onPart={show} schedule={schedule} count={subjects.length} held={held}
          onChoose={() => {
            const { subject, group } = held!;
            flushSync(() => show('schedule'));
            focusPart();
            choose(schedule, subject, group, null);
          }}
          onBack={() => {
            const { from, opener } = held!;
            flushSync(() => show(from));
            if (opener instanceof HTMLElement && opener !== document.body) opener.focus({ preventScroll: true });
            else focusPart();
          }} />
      )}
      {blockForm && !wide && <Dialog sheet title={formTitle(form.target)} onClose={closeForm}>{blockForm}</Dialog>}
    </PlanningContext>
  );
}

const focusPart = (): void => document.querySelector<HTMLElement>('[data-parts] [aria-current]')?.focus({ preventScroll: true });

/** Si el foco estaba en algo que se ocultó al cambiar de parte, pasa al botón de la que se ve y no al comienzo de la página. */
function useKeptFocus(part: Part): void {
  useLayoutEffect(() => { if (document.activeElement?.closest('[hidden]')) focusPart(); }, [part]);
}

/** Formulario de bloque personal abierto. Al cerrarlo, el foco vuelve a lo que lo abrió. */
function useForm() {
  const [form, setForm] = useState<{ key: number; target: FormTarget } | null>(null);
  const opener = useRef<Element | null>(null);
  const count = useRef(0);
  const openForm = useCallback((target: FormTarget): void => {
    // Un bloque abierto desde otro formulario reemplaza a ese: lo que lo abrió sigue siendo lo de antes.
    if (!document.activeElement?.closest('form')) opener.current = document.activeElement;
    setForm({ key: ++count.current, target });
  }, []);
  const closeForm = useCallback((): void => setForm(null), []);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (!form && wasOpen.current && document.activeElement === document.body && opener.current instanceof HTMLElement && opener.current.isConnected) {
      opener.current.focus({ preventScroll: true });
    }
    wasOpen.current = form !== null;
  }, [form]);
  return { form, openForm, closeForm };
}

/**
 * Desde 1024 px el planificador mide lo que queda de pantalla debajo de la cabecera, para que el calendario siempre esté a la
 * vista. Lo que hay encima cambia de alto, por ejemplo al cerrar el aviso legal.
 */
function useRoom(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const planner = root.current!;
    const measure = (): void => {
      const top = planner.getBoundingClientRect().top + scrollY;
      planner.style.setProperty('--room', `${Math.max(MIN_ROOM, innerHeight - top)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (let above = planner.closest('main')?.previousElementSibling; above; above = above.previousElementSibling) observer.observe(above);
    addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      removeEventListener('resize', measure);
    };
  }, [root]);
}
/** Con menos alto que este se desplaza la página, en lugar de apretar más el calendario. */
const MIN_ROOM = 520;

/**
 * Busca cuando cambia un filtro o el semestre, y lo deja en la dirección. Al escribir espera una pausa; los demás filtros se
 * aplican de una vez. Cuando cambia el horario, pone al día lo que ya se ve.
 */
function useSearchOnChange(): void {
  const { q, campusIds, studyPlanIds, fits, days, bands, types, teacher, group, faculties } = useSearch();
  const { schedule } = usePlanner();
  const { semester } = useOffer();
  const write = useWriteAddress();
  const written = `${q}\n${teacher}\n${group}`;
  const last = useRef(written);
  useEffect(() => {
    const typed = last.current !== written;
    last.current = written;
    const timer = setTimeout(() => {
      write();
      void runSearch();
    }, typed ? 300 : 0);
    return () => clearTimeout(timer);
  }, [written, campusIds, studyPlanIds, fits, days, bands, types, faculties, semester?.id, write]);
  const first = useRef(true);
  const counting = useMemo(() => countingKey(schedule), [schedule]);
  useEffect(() => {
    // Al llegar, la búsqueda ya se hace con este horario: solo faltan sus materias.
    if (first.current) {
      first.current = false;
      void countOwn();
    } else void followSchedule();
  }, [counting]);
}

/** Agrega la materia con ese grupo o, si ya está, cambia su grupo. Con `reason` solo explica por qué no se puede. */
function choose(schedule: Schedule | null, subject: Subject, group: Parameters<Planning['choose']>[1], reason: string | null): void {
  if (!schedule) {
    toast('Crea un horario para poder agregar materias.', { problem: true });
  } else if (reason) {
    toast(reason, { problem: true });
  } else if (scheduleSubjects(schedule).some((one) => one.subject.id === subject.id)) {
    void run({ type: 'changeGroup', subjectId: subject.id, group }, `${subject.name}: ahora con el grupo ${group.code}.`);
  } else {
    void run({ type: 'addGroup', subject: plainSubject(subject), group, color: suggestedColor(schedule) }, `${subject.name} agregada.`);
  }
}

/** Agrega la materia sin que se haya elegido grupo, y dice cómo quedó (R175). */
async function add(schedule: Schedule | null, subject: Subject): Promise<void> {
  const { name } = subject;
  try {
    if (!schedule) throw new Error('Crea un horario para poder agregar materias.');
    const added = await addSubject(plainSubject(subject), suggestedColor(schedule));
    if (!added) return;
    const { group, available } = added;
    changed(group ? `${name} agregada con el grupo ${group.code}, el único que se puede elegir.`
      : available ? `${name} agregada sin grupo. Elígelo en «Mis materias».`
        : `${name} agregada sin grupo: ninguno cabe todavía en tu horario.`);
  } catch (error) {
    toast((error as Error).message, { problem: true });
  }
}

/** La búsqueda entrega la materia con todos sus grupos; en el horario solo se guarda la materia. */
function plainSubject({ id, internalCode, sniesCode, name, credits, electiveType, level }: Subject): Subject {
  return { id, internalCode, sniesCode, name, credits, electiveType, level };
}
