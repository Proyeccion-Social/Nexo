import { useState } from 'react';
import { api } from '../../api/client.ts';
import { useSession } from '../../state/context.ts';
import { Button } from '../../ui/Button.tsx';
import { toast } from '../../ui/Toast.tsx';
import styles from './frame.module.css';

/** Franja para las cuentas sin verificar: pueden entrar y ver, pero no guardar (R046). */
export function VerifyNotice() {
  const { user } = useSession();
  const [sending, setSending] = useState(false);
  if (!user || user.emailVerified) return null;

  async function resend(): Promise<void> {
    if (sending) return;
    setSending(true);
    try {
      await api.resendVerification(user!.email);
      toast(`Te enviamos un enlace a ${user!.email}.`);
    } catch (problem) {
      toast((problem as Error).message, { problem: true });
    }
    setSending(false);
  }

  return (
    <aside className={styles.notice} aria-label="Correo sin verificar">
      <p>Confirma tu correo para guardar cambios.</p>
      <Button variant="quiet" aria-disabled={sending} onClick={() => { void resend(); }}>Reenviar enlace</Button>
    </aside>
  );
}
