import { useSession } from '../../state/context.ts';
import { Button } from '../../ui/Button.tsx';
import { useResend } from '../account/useResend.ts';
import styles from './frame.module.css';

/** Franja para las cuentas sin verificar: pueden entrar y ver, pero no guardar (R046). */
export function VerifyNotice() {
  const { user } = useSession();
  const { resend, sending } = useResend();
  if (!user || user.emailVerified) return null;

  return (
    <aside className={styles.notice} aria-label="Correo sin verificar">
      <p>Confirma tu correo para guardar cambios.</p>
      <Button variant="quiet" aria-disabled={sending} onClick={() => { void resend(user.email); }}>Reenviar enlace</Button>
    </aside>
  );
}
