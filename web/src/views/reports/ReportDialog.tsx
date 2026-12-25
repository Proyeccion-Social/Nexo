import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { api } from '../../api/client.ts';
import type { Group, ReportType, Session, Subject } from '../../api/types.ts';
import { reportPath, reportProblem, REPORT_TYPES } from '../../format/reports.ts';
import { placeText, slotText } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { refreshUser } from '../../state/session.ts';
import { Button } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { EmailText } from '../../ui/EmailText.tsx';
import { Field, FormError, Select, Textarea } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { useAccount } from '../account/AccountDialogs.tsx';
import { useResend } from '../account/useResend.ts';
import styles from './reports.module.css';

/** Lo que se reporta: una asignatura, uno de sus grupos o una sesión del grupo. Debe ser del semestre activo. */
export type ReportTarget = { subject: Pick<Subject, 'id' | 'name'> } & (
  | { group?: undefined; session?: undefined }
  | { group: Pick<Group, 'id' | 'code' | 'teacher'>; session?: Session });

/** Reporte de un problema (R122). Se abre con `useAccount().report(target)`, nunca directamente. */
export default function ReportDialog({ target, onClose, onSent }: { target?: ReportTarget; onClose: () => void; onSent: () => void }) {
  const { user } = useSession();
  return (
    <Dialog title="Reportar un problema" onClose={onClose}>
      {target && <TargetSummary target={target} />}
      {!user && <GuestStep />}
      {user && !user.emailVerified && <UnverifiedStep email={user.email} />}
      {user?.emailVerified && <ReportForm target={target} onSent={() => { onClose(); onSent(); }} />}
    </Dialog>
  );
}

function TargetSummary({ target: { subject, group, session } }: { target: ReportTarget }) {
  return (
    <div className={styles.target}>
      <p><b>{subject.name}</b></p>
      {group && <p>{[`Grupo ${group.code}`, group.teacher].filter(Boolean).join(' · ')}</p>}
      {session && <p>{[slotText(session), placeText(session)].filter(Boolean).join(', ')}</p>}
    </div>
  );
}

function GuestStep() {
  const account = useAccount();
  return (
    <div className={styles.step}>
      <p>Ingresa para reportar. Así podrás ver en «Mis reportes» qué pasó con tu aviso.</p>
      <div className={styles.buttons}>
        <Button variant="primary" data-autofocus onClick={account.login}>Ingresar</Button>
        <Button onClick={account.register}>Crear cuenta</Button>
      </div>
    </div>
  );
}

function UnverifiedStep({ email }: { email: string }) {
  const { resend, sending } = useResend();
  // Pudo confirmarlo en otra pestaña. Si no se puede consultar, se queda como estaba.
  useEffect(() => { refreshUser().catch(() => {}); }, []);
  return (
    <div className={styles.step}>
      <p>Para reportar, primero confirma tu correo. Te enviamos un enlace a:</p>
      <p className={styles.address}><EmailText email={email} /></p>
      <p className={styles.muted}>Ábrelo y vuelve aquí. Si no lo encuentras, revisa el correo no deseado o pide otro.</p>
      <div><Button variant="primary" data-autofocus aria-disabled={sending} onClick={() => { void resend(email); }}>Reenviar enlace</Button></div>
    </div>
  );
}

function ReportForm({ target, onSent }: { target?: ReportTarget; onSent: () => void }) {
  const { pathname } = useLocation();
  const [type, setType] = useState<ReportType | ''>('');
  const [description, setDescription] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    const problem = reportProblem(type, description);
    if (!type || problem) throw new Error(problem!);
    await api.sendReport({
      type,
      description,
      ...(target?.group
        ? { groupId: target.group.id, session: target.session && { day: target.session.day, startHour: target.session.startHour } }
        : { subjectId: target?.subject.id }),
      context: {
        path: reportPath(pathname), appVersion: import.meta.env.VITE_APP_VERSION,
        screen: { width: window.screen.width, height: window.screen.height },
      },
    });
    onSent();
    toast('Reporte enviado. Sigue su estado en «Mis reportes».');
  });
  return (
    <form className={styles.step} noValidate onSubmit={submit}>
      <Field label="¿Qué quieres reportar?">
        {(control) => (
          <Select {...control} required data-autofocus value={type} onChange={(event) => setType(event.target.value as ReportType | '')}>
            <option value="">Elige una opción</option>
            {Object.entries(REPORT_TYPES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </Select>
        )}
      </Field>
      <Field label="Descripción" hint={target ? 'De 10 a 2000 caracteres.' : 'De 10 a 2000 caracteres. Si es sobre una materia, escribe su nombre y el grupo.'}>
        {(control) => <Textarea {...control} required rows={6} value={description} onChange={(event) => setDescription(event.target.value)} />}
      </Field>
      <p className={styles.muted}>
        También se envían la página en la que estás, la versión de Nexo, tu navegador y el tamaño de tu pantalla. No escribas contraseñas ni datos personales.
      </p>
      <FormError message={error} />
      <Button type="submit" variant="primary" aria-disabled={sending}>Enviar reporte</Button>
    </form>
  );
}
