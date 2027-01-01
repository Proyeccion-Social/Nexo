import { ChevronLeft } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Schedule, ScheduleSummary } from '../../api/types.ts';
import { differenceNotes, differences, differenceText } from '../../format/compare.ts';
import type { CalendarItem } from '../../format/items.ts';
import { scheduleSlots, visibleWeek, type Week } from '../../format/week.ts';
import { usePlanner, useSession } from '../../state/context.ts';
import { schedulesToCompare } from '../../state/planner.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, Select } from '../../ui/Field.tsx';
import { useLate } from '../../ui/useLate.ts';
import { LoginRequired } from '../account/LoginRequired.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { BlockDetails } from '../schedule/BlockDetails.tsx';
import { Calendar } from '../schedule/Calendar.tsx';
import { ClassDetails } from '../schedule/ClassDetails.tsx';
import { CreditMeter } from '../schedule/CreditMeter.tsx';
import styles from './compare.module.css';

/** Los dos horarios y entre cuáles se puede elegir. */
interface Loaded { saved: ScheduleSummary[]; pair: [Schedule, Schedule] }

/** Dos horarios del semestre lado a lado, sin cambiarlos (R180, D235). Dice en qué materias y grupos no coinciden. */
export default function ComparePage() {
  const { a, b } = useParams();
  const { user } = useSession();
  const { schedule } = usePlanner();
  const [state, setState] = useState<{ loaded: Loaded | null; error: string | null; asked: string | null }>({ loaded: null, error: null, asked: null });
  const [again, setAgain] = useState(0);
  const userId = user?.id;
  const asked = `${a}/${b}`;
  useEffect(() => {
    if (!userId) return;
    let current = true;
    // Los que se ven siguen mientras llegan los otros.
    schedulesToCompare(Number(a), Number(b)).then((loaded) => { if (current) setState({ loaded, error: null, asked }); },
      (error: Error) => { if (current) setState({ loaded: null, error: error.message, asked }); });
    return () => { current = false; };
  }, [a, b, asked, userId, again]);
  const late = useLate(state.asked !== asked);

  if (!user) return <LoginRequired title="Comparar horarios" message="Inicia sesión para comparar tus horarios guardados." />;
  const back = (
    <Link className={styles.back} to={typeof schedule?.id === 'number' ? `/planificador/${schedule.id}` : '/planificador'}>
      <ChevronLeft size={18} aria-hidden="true" />Volver al planificador
    </Link>
  );
  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <Heading title="Comparar horarios" />
        {back}
      </div>
      {state.loaded ? <Pair {...state.loaded} />
        : state.error ? <p role="alert" className={styles.problem}>{state.error} <Button onClick={() => setAgain(again + 1)}>Reintentar</Button></p>
          : <p className={frame.muted} role="status">{late && 'Cargando…'}</p>}
    </div>
  );
}

function Pair({ saved, pair }: Loaded) {
  const [first, second] = pair;
  const navigate = useNavigate();
  const [day, setDay] = useState(1);
  const [opened, setOpened] = useState<{ item: CalendarItem; element: HTMLElement } | null>(null);
  const found = useMemo(() => differences(first, second), [first, second]);
  const notes = useMemo(() => differenceNotes(found), [found]);
  // Los mismos días y las mismas horas en los dos, para poder compararlos.
  const week = useMemo((): Week => visibleWeek(pair.flatMap((schedule) => scheduleSlots(schedule))), [pair]);
  const names: [string, string] = [first.name, second.name];
  const close = (): void => setOpened(null);
  return (
    <>
      <div className={styles.pair}>
        {pair.map((schedule, index) => (
          <section key={index} className={styles.side} aria-label={`Horario ${index + 1}: ${schedule.name}`}>
            <div className={styles.choice}>
              <Field label={`Horario ${index + 1}`}>
                {(control) => (
                  <Select {...control} value={String(schedule.id)} onChange={({ target: { value } }) => {
                    // Reemplaza la dirección: Atrás vuelve al planificador y no recorre lo que se comparó.
                    const ids = pair.map(({ id }, at) => (at === index ? value : id));
                    close();
                    void navigate(`/planificador/comparar/${ids.join('/')}`, { replace: true });
                  }}>
                    {saved.filter(({ id }) => id !== pair[1 - index].id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </Select>
                )}
              </Field>
              <Button aria-label={`Seguir con este: ${schedule.name}`} onClick={() => { void navigate(`/planificador/${schedule.id}`); }}>Seguir con este</Button>
            </div>
            <CreditMeter schedule={schedule} />
            <div className={styles.board}>
              <Calendar fill week={week} notes={notes} beside={pair[1 - index]} schedule={schedule} day={day} onDay={setDay}
                onOpen={(item, element) => setOpened(opened?.element === element ? null : { item, element })} />
            </div>
          </section>
        ))}
      </div>
      <section className={styles.found} aria-labelledby="diferencias">
        <h2 id="diferencias">Diferencias</h2>
        {found.length ? (
          <ul>{found.map((difference) => <li key={difference.subject.id}><b>{difference.subject.name}</b><span>{differenceText(difference, names)}</span></li>)}</ul>
        ) : <p>No hay diferencias: tienen las mismas materias con los mismos grupos.</p>}
      </section>
      {opened?.item.entry && <ClassDetails key={opened.item.key} entry={opened.item.entry} anchor={opened.element} onClose={close} />}
      {opened?.item.block && <BlockDetails block={opened.item.block} onClose={close} />}
    </>
  );
}
