import { useEffect } from 'react';
import { guestImport, retryGuestImport } from '../../state/guest-import.ts';
import { useStore } from '../../state/store.ts';
import { Button } from '../../ui/Button.tsx';
import { toast } from '../../ui/Toast.tsx';
import styles from './frame.module.css';

/** Cuenta cómo terminó el paso del horario de invitado a la cuenta, en cualquier vista (R044). */
export function GuestNotice() {
  const { status, error } = useStore(guestImport);
  useEffect(() => { if (status === 'saved') toast('El horario que armaste quedó guardado en tu cuenta.'); }, [status]);
  if (status !== 'failed') return null;
  return (
    <aside className={styles.notice} aria-label="Horario sin guardar">
      <p role="alert">No se pudo guardar en tu cuenta el horario que armaste. Sigue en este navegador. {error}</p>
      <Button variant="quiet" onClick={() => { void retryGuestImport(); }}>Reintentar</Button>
    </aside>
  );
}
