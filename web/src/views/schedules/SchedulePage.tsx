import { ChevronLeft, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../api/client.ts';
import type { Schedule } from '../../api/types.ts';
import type { CalendarItem } from '../../format/items.ts';
import { creditsText, plural } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { useLate } from '../../ui/useLate.ts';
import { LoginRequired } from '../account/LoginRequired.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { BlockDetails } from '../schedule/BlockDetails.tsx';
import { Calendar } from '../schedule/Calendar.tsx';
import { ClassDetails } from '../schedule/ClassDetails.tsx';
import { ExportMenu } from '../schedule/ExportMenu.tsx';
import { ScheduleTable } from '../schedule/ScheduleTable.tsx';
import styles from './schedules.module.css';

/** Detalle de un horario, siempre en solo lectura. */
export default function SchedulePage() {
  const { id } = useParams();
  const { user } = useSession();
  const [loaded, setLoaded] = useState<{ id: string; schedule?: Schedule; error?: string } | null>(null);
  const userId = user?.id;
  const late = useLate(loaded?.id !== id);
  useEffect(() => {
    if (!userId || !id) return;
    let current = true;
    const show = (result: { schedule?: Schedule; error?: string }) => { if (current) setLoaded({ id, ...result }); };
    // Una dirección mal escrita no llega a la API, que respondería con un error de formato.
    const answer = /^\d+$/.test(id) ? api.schedule(Number(id)) : Promise.reject(new Error('Horario no encontrado'));
    answer.then((schedule) => show({ schedule }), (error: Error) => show({ error: error.message }));
    return () => { current = false; };
  }, [id, userId]);

  if (!user) return <LoginRequired title="Detalle del horario" message="Inicia sesión para ver tus horarios guardados." />;
  const back = <Link className={styles.back} to="/horarios"><ChevronLeft size={18} aria-hidden="true" />Mis horarios</Link>;
  const { schedule, error } = loaded?.id === id ? loaded! : {};
  if (schedule) return <div className={frame.page}>{back}<Details schedule={schedule} /></div>;
  return (
    <div className={frame.page}>
      {back}
      <Heading title={error ? 'No se pudo abrir el horario' : 'Detalle del horario'} />
      {error ? <p role="alert">{error}</p> : <p className={frame.muted} role="status">{late && 'Cargando…'}</p>}
    </div>
  );
}

function Details({ schedule }: { schedule: Schedule }) {
  const { name, semester, readOnly, totalCredits, entries, ungrouped, blocks, notes } = schedule;
  const [day, setDay] = useState(1);
  const [opened, setOpened] = useState<{ item: CalendarItem; element: HTMLElement } | null>(null);
  const close = () => setOpened(null);
  return (
    <>
      <div className={styles.head}>
        <div>
          <Heading title={name} />
          <p className={styles.state}>
            {readOnly && <Lock size={16} aria-hidden="true" />}
            Semestre {semester.code}{readOnly && ', solo lectura'} · {plural(totalCredits, 'crédito')}
          </p>
        </div>
        <ExportMenu schedule={schedule} primary />
      </div>
      <Calendar views schedule={schedule} day={day} onDay={setDay} onOpen={(item, element) => setOpened(opened?.element === element ? null : { item, element })} />
      {entries.length + blocks.length + ungrouped.length === 0 && <p className={frame.muted}>Este horario no tiene materias ni bloques.</p>}
      {entries.length + blocks.length > 0 && <ScheduleTable schedule={schedule} />}
      {ungrouped.length > 0 && (
        <section className={styles.notes}>
          <h2>Materias sin grupo</h2>
          <ul>{ungrouped.map(({ subject }) => <li key={subject.id}>{subject.name} · {creditsText(subject.credits)}</li>)}</ul>
        </section>
      )}
      {notes && <section className={styles.notes}><h2>Notas</h2><p>{notes}</p></section>}
      {opened?.item.entry && <ClassDetails key={opened.item.key} entry={opened.item.entry} anchor={opened.element} onClose={close} />}
      {opened?.item.block && <BlockDetails block={opened.item.block} onClose={close} />}
    </>
  );
}
