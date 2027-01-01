import { useState } from 'react';
import { Link } from 'react-router';
import { login } from '../../state/session.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, FormError, Input, PasswordInput } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './account.module.css';

interface LoginDialogProps {
  /** Por qué se pide ingresar, si no lo pidió la persona. */
  reason?: string | null;
  onClose: () => void;
  onRegister: () => void;
}

/** Ingreso. Al terminar no navega: cada vista se actualiza con la sesión nueva. */
export function LoginDialog({ reason, onClose, onRegister }: LoginDialogProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    await login(email, password);
    onClose();
    toast('Sesión iniciada.');
  });
  return (
    <Dialog title="Ingresar" onClose={onClose}>
      {reason && <p role="alert">{reason}</p>}
      <form className={styles.form} noValidate onSubmit={submit}>
        <Field label="Correo institucional">
          {(control) => <Input {...control} type="email" autoComplete="username" placeholder="usuario@udistrital.edu.co" required
            data-autofocus value={email} onChange={(event) => setEmail(event.target.value)} />}
        </Field>
        <Field label="Contraseña">
          {(control) => <PasswordInput {...control} autoComplete="current-password" required
            value={password} onChange={(event) => setPassword(event.target.value)} />}
        </Field>
        <FormError message={error} />
        {error?.includes('sin verificar') && <p className={styles.small}><Link to="/verificar" onClick={onClose}>Reenviar el enlace de verificación</Link></p>}
        <Button type="submit" variant="primary" aria-disabled={sending}>Ingresar</Button>
      </form>
      <p className={styles.small}><Link to="/recuperar" onClick={onClose}>¿Olvidaste tu contraseña?</Link></p>
      <p className={styles.small}>¿No tienes cuenta? <TextButton onClick={onRegister}>Crear cuenta</TextButton></p>
    </Dialog>
  );
}
