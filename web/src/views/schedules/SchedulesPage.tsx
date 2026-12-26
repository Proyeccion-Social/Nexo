import { Lock, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ScheduleSummary } from '../../api/types.ts';
import { dateText, plural } from '../../format/text.ts';
import { useOffer, usePlanner, useSession } from '../../state/context.ts';
import { openPlanner } from '../../state/guest-import.ts';
import { rememberSchedule } from '../../state/planner.ts';
import { Button, ButtonLink, IconButton } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { useLate } from '../../ui/useLate.ts';
import { LoginRequired } from '../account/LoginRequired.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { DeleteDialog, RenameDialog } from '../planner/ScheduleDialogs.tsx';
import styles from './schedules.module.css';

/** Horarios de la cuenta por semestre, del más reciente al más antiguo. Solo se editan los del activo. */
export default function SchedulesPage() {
  const { ready, user } = useSession();
  const { status: offerStatus } = useOffer();
  const { status, error, saved } = usePlanner();
  const userId = user?.id;
  const late = useLate(status === 'loading');
  useEffect(() => { if (ready && userId && offerStatus !== 'loading') void openPlanner(); }, [ready, userId, offerStatus]);

  if (!user) {
    return <LoginRequired title="Mis horarios" message="Inicia sesión para ver tus horarios guardados y los de semestres anteriores." />;
  }
  const codes = [...new Set(saved.map(({ semester }) => semester.code))].sort().reverse();
  return (
    <div className={frame.page}>
      <Heading title="Mis horarios" />
      {late && <p className={frame.muted} role="status">Cargando…</p>}
      {status === 'failed' && <p role="alert">{(error as Error).message}</p>}
      {status === 'ready' && saved.length === 0 && (
        <p className={frame.empty}><span>Aún no has guardado horarios. <Link to="/planificador">Ir al planificador</Link></span></p>
      )}
      {codes.map((code) => <SemesterGroup key={code} code={code} schedules={saved.filter(({ semester }) => semester.code === code)} />)}
    </div>
  );
}

function SemesterGroup({ code, schedules }: { code: string; schedules: ScheduleSummary[] }) {
  return (
    <section className={styles.group}>
      <div className={frame.row}>
        <h2>Semestre {code}</h2>
        {schedules[0].readOnly ? <Chip><Lock size={16} aria-hidden="true" />Solo lectura</Chip> : <Chip tone="highlight">Activo</Chip>}
      </div>
      <div className={styles.cards}>{schedules.map((schedule) => <Card key={schedule.id} schedule={schedule} />)}</div>
    </section>
  );
}

function Card({ schedule }: { schedule: ScheduleSummary }) {
  const { id, name, readOnly, totalCredits, groupCount, blockCount, updatedAt } = schedule;
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null);
  const close = () => setDialog(null);
  return (
    <article className={styles.card}>
      <h3>{name}</h3>
      <p>{[plural(totalCredits, 'crédito'), plural(groupCount, 'materia'), plural(blockCount, 'bloque')].join(' · ')}</p>
      <p className={frame.muted}>Actualizado el {dateText(updatedAt)}</p>
      <div className={styles.actions}>
        {!readOnly && (
          <Button variant="primary" aria-label={`Abrir ${name} en el planificador`} onClick={() => {
            rememberSchedule(id);
            void navigate('/planificador');
          }}>Abrir</Button>
        )}
        <ButtonLink to={`/horarios/${id}`} aria-label={`Ver ${name}`}>Ver</ButtonLink>
        {!readOnly && (
          <>
            <IconButton label={`Renombrar ${name}`} onClick={() => setDialog('rename')}><Pencil size={18} /></IconButton>
            <IconButton label={`Eliminar ${name}`} danger onClick={() => setDialog('delete')}><Trash2 size={18} /></IconButton>
          </>
        )}
      </div>
      {dialog === 'rename' && <RenameDialog target={schedule} onClose={close} />}
      {dialog === 'delete' && <DeleteDialog target={schedule} onClose={close} />}
    </article>
  );
}
