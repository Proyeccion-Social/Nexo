import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { User } from '../../api/types.ts';
import { dateText } from '../../format/text.ts';
import { useSession } from '../../state/context.ts';
import { deleteAccount } from '../../state/session.ts';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { EmailText } from '../../ui/EmailText.tsx';
import { Field, FormError, Input } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { useAccount } from './AccountDialogs.tsx';
import styles from './account.module.css';
import { LoginRequired } from './LoginRequired.tsx';

/** Datos propios y opciones de la cuenta (R120). */
export default function AccountPage() {
  const { user } = useSession();
  const { report } = useAccount();
  const [deleting, setDeleting] = useState(false);
  if (!user) return <LoginRequired title="Mi cuenta" message="Inicia sesión para ver los datos de tu cuenta." />;
  return (
    <div className={frame.page}>
      <Heading title="Mi cuenta" />
      <section className={styles.section}>
        <h2>Tus datos</h2>
        <Data user={user} />
      </section>
      <section className={styles.section}>
        <h2>Reportes</h2>
        <p>Avisa de un error en la oferta o en Nexo y sigue la respuesta.</p>
        <div className={frame.row}><ButtonLink to="/mis-reportes">Ver mis reportes</ButtonLink><Button onClick={() => report()}>Reportar un problema</Button></div>
      </section>
      <section className={styles.section}>
        <h2>Contraseña</h2>
        <p>Te enviamos un enlace a tu correo para definir una nueva. Al cambiarla se cierran todas tus sesiones.</p>
        <div><ButtonLink to="/recuperar">Cambiar contraseña</ButtonLink></div>
      </section>
      <section className={styles.section}>
        <h2>Eliminar cuenta</h2>
        <p>Se borran tus datos, horarios y reportes. No se puede deshacer.</p>
        <div><Button variant="danger" onClick={() => setDeleting(true)}>Eliminar cuenta</Button></div>
      </section>
      {deleting && <DeleteAccountDialog admin={user.role === 'ADMINISTRADOR'} onClose={() => setDeleting(false)} />}
    </div>
  );
}

function Data({ user }: { user: User }) {
  const data: [string, ReactNode][] = [['Apodo', user.nickname],
    ['Correo', <><EmailText email={user.email} /> ({user.emailVerified ? 'confirmado' : 'sin confirmar'})</>],
    ['Código estudiantil', user.studentCode], ['Semestre de ingreso', user.entrySemester], ['Cuenta creada', dateText(user.createdAt)],
    ...(user.role === 'ADMINISTRADOR' ? [['Rol', 'Administrador'] satisfies [string, ReactNode]] : [])];
  return <dl className={styles.data}>{data.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

/** Explica qué se borra y pide la contraseña (R121). */
function DeleteAccountDialog({ admin, onClose }: { admin: boolean; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const { submit, sending, error } = useSubmit(async () => {
    if (!password) throw new Error('Escribe tu contraseña.');
    await deleteAccount(password);
    onClose();
    void navigate('/');
    toast('Tu cuenta se eliminó. Puedes seguir usando Nexo como invitado.');
  });
  return (
    <Dialog title="Eliminar cuenta" onClose={onClose}>
      <form className={styles.form} noValidate onSubmit={submit}>
        <p>Se borran para siempre:</p>
        <ul className={styles.list}>
          <li>tus datos y, si lo registraste, tu progreso de carrera,</li>
          <li>todos tus horarios, de este semestre y de los anteriores,</li>
          <li>tus reportes y sus respuestas.</li>
        </ul>
        {admin && <p>Los cambios que hiciste en reportes de otras personas se conservan sin tu nombre.</p>}
        <p>Si quieres conservar un horario, expórtalo antes.</p>
        <Field label="Escribe tu contraseña para confirmar">
          {(control) => <Input {...control} type="password" autoComplete="current-password" required data-autofocus
            value={password} onChange={(event) => setPassword(event.target.value)} />}
        </Field>
        <FormError message={error} />
        <div className={frame.row}>
          <Button type="submit" variant="danger" aria-disabled={sending}>Eliminar mi cuenta</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  );
}
