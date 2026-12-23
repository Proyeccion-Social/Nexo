import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Block, Group, Schedule, SlotTime, Subject } from '../../api/types.ts';
import { suggestedColor } from '../../format/swatch.ts';
import { useOffer, usePlanner, useSearch, useSession } from '../../state/context.ts';
import { loadOffer } from '../../state/offer.ts';
import { loadPlanner, send } from '../../state/planner.ts';
import { prefillPlan, runSearch } from '../../state/search.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { BlockDialog } from '../schedule/BlockDialog.tsx';
import { CreditMeter } from '../schedule/CreditMeter.tsx';
import type { Preview } from '../schedule/preview.ts';
import styles from './planner.module.css';
import { PlanningContext, type Planning } from './planning.ts';
import { run } from './run.ts';
import { SearchPanel } from './SearchPanel.tsx';
import { useGroupOptions } from './useGroupOptions.ts';
import { Workspace } from './Workspace.tsx';

/**
 * Planificador. Aquí se resuelven la espera, los errores y la falta de semestre; lo demás está en `Planner`.
 */
export function PlannerPage() {
  const { status, semester } = useOffer();
  const { ready, user } = useSession();
  const { status: loaded, error } = usePlanner();
  const userId = user?.id;
  useEffect(() => {
    if (!ready || status !== 'ready') return;
    void loadPlanner();
    if (userId) void prefillPlan();
  }, [ready, userId, status, semester?.id]);

  if (status === 'failed' || loaded === 'failed') {
    return (
      <div className={`${frame.page} ${frame.text}`}>
        <Heading title="No se pudo abrir el planificador" />
        <p role="alert">{error instanceof Error ? error.message : 'No se pudo cargar la oferta. Revisa tu conexión e inténtalo de nuevo.'}</p>
        <div><Button variant="primary" onClick={() => { void (status === 'failed' ? loadOffer() : loadPlanner()); }}>Reintentar</Button></div>
      </div>
    );
  }
  if (!ready || status === 'loading' || loaded === 'loading') {
    return <div className={frame.page}><Heading title="Planificador" /><p className={frame.muted} role="status">Cargando…</p></div>;
  }
  if (!semester) {
    return (
      <div className={`${frame.page} ${frame.text}`}>
        <Heading title="Planificador" />
        <p className={frame.empty}>No hay un semestre activo con oferta cargada.</p>
      </div>
    );
  }
  return <Planner semesterCode={semester.code} />;
}

/**
 * Une la búsqueda con el horario y guarda lo que comparten: qué materias están abiertas, el día que se ve en el
 * celular y el bloque que se edita.
 */
function Planner({ semesterCode }: { semesterCode: string }) {
  const { schedule } = usePlanner();
  const { results } = useSearch();
  const panel = useMedia('(min-width: 1024px)');
  const [sheet, setSheet] = useState(false);
  const [openSubjects, setOpenSubjects] = useState(new Set<number>());
  const [row, setRow] = useState<number | null>(null);
  const [day, setDay] = useState(1);
  const [block, setBlock] = useState<Block | SlotTime | null>(null);
  useSearchOnChange();

  // La materia abierta pudo quitarse del horario; en ese caso ya no hay fila que mostrar.
  const openRow = schedule?.entries.some(({ subject }) => subject.id === row) ? row : null;
  const searching = panel || sheet ? [...openSubjects] : [];
  const { optionsOf, retry } = useGroupOptions([...new Set(openRow === null ? searching : [openRow, ...searching])], schedule);
  const { planning, preview } = usePlanningValue(schedule, optionsOf, retry);
  // Todos los grupos a la vista. Los de la búsqueda ya traen su horario: no dependen de que responda la API.
  const candidates = [...(openRow === null ? [] : optionsOf(openRow).groups),
    ...results.filter(({ id }) => searching.includes(id)).flatMap(({ groups }) => groups)];

  const toggleSubject = (id: number) => {
    const next = new Set(openSubjects);
    if (!next.delete(id)) next.add(id);
    setOpenSubjects(next);
  };
  const editing = block && 'id' in block ? block : null;
  const title = `Oferta ${semesterCode}`;
  const searchPanel = <SearchPanel open={openSubjects} onToggle={toggleSubject} />;

  return (
    <PlanningContext value={planning}>
      <div className={styles.layout}>
        {panel && <aside className={styles.panel} aria-label="Buscar materias"><h2>{title}</h2>{searchPanel}</aside>}
        <Workspace openRow={openRow} onRow={setRow} day={day} onDay={setDay} onBlock={setBlock} onSearch={() => setSheet(true)}
          preview={preview} candidates={candidates} />
      </div>
      {sheet && !panel && (
        <Dialog sheet title={title} onClose={() => setSheet(false)}
          footer={<Button variant="primary" size="wide" onClick={() => setSheet(false)}>Ver mi horario</Button>}>
          {schedule ? <CreditMeter schedule={schedule} /> : <p className={styles.muted}>Crea un horario para poder agregar materias.</p>}
          {searchPanel}
        </Dialog>
      )}
      {block && (
        <BlockDialog block={block} onClose={() => setBlock(null)}
          onSave={async (values) => {
            await send(editing ? { type: 'updateBlock', blockId: editing.id, changes: values } : { type: 'addBlock', block: values });
            setBlock(null);
            setDay(values.day);
            toast(editing ? 'Bloque actualizado.' : 'Bloque agregado.');
          }}
          onRemove={editing ? () => {
            setBlock(null);
            void run({ type: 'removeBlock', blockId: editing.id }, 'Bloque eliminado.');
          } : undefined} />
      )}
    </PlanningContext>
  );
}

/**
 * Busca cuando cambia un filtro o el semestre. Al escribir espera una pausa; los demás filtros se aplican de
 * una vez.
 */
function useSearchOnChange(): void {
  const { q, campusId, studyPlanId } = useSearch();
  const { semester } = useOffer();
  const lastQuery = useRef(q);
  useEffect(() => {
    const typed = lastQuery.current !== q;
    lastQuery.current = q;
    const timer = setTimeout(() => { void runSearch(); }, typed ? 300 : 0);
    return () => clearTimeout(timer);
  }, [q, campusId, studyPlanId, semester?.id]);
}

/** Lo que se comparte por PlanningContext, y la vista previa con el color que tendría la materia. */
function usePlanningValue(schedule: Schedule | null, optionsOf: Planning['optionsOf'], retry: Planning['retry']) {
  const [preview, setPreview] = useState<Omit<Preview, 'color'> | null>(null);
  const showPreview = useCallback((subject: Subject, group: Group, blocked: boolean) => setPreview({ subject, group, blocked }), []);
  const hidePreview = useCallback(() => setPreview(null), []);
  const entryOf = (subject: Subject) => schedule?.entries.find((entry) => entry.subject.id === subject.id);

  const choose: Planning['choose'] = (subject, group, reason) => {
    if (!schedule) return;
    if (reason) {
      toast(reason, { problem: true });
    } else if (entryOf(subject)) {
      void run({ type: 'changeGroup', subjectId: subject.id, group }, `${subject.name}: ahora con el grupo ${group.code}.`);
    } else {
      void run({ type: 'addGroup', subject: plainSubject(subject), group, color: suggestedColor(schedule) }, `${subject.name} agregada.`);
    }
  };
  const current = preview && entryOf(preview.subject);
  const shown: Preview | null = useMemo(() => {
    if (!preview || !schedule || current?.groupId === preview.group.id) return null;
    return { ...preview, color: current?.color ?? suggestedColor(schedule) };
  }, [preview, schedule, current]);
  const planning: Planning = { schedule, optionsOf, retry, choose, showPreview, hidePreview };
  return { planning, preview: shown };
}

/** La búsqueda entrega la materia con todos sus grupos; en el horario solo se guarda la materia. */
function plainSubject({ id, internalCode, sniesCode, name, credits, electiveType, level }: Subject): Subject {
  return { id, internalCode, sniesCode, name, credits, electiveType, level };
}
