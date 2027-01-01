import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api, ApiError } from '../../api/client.ts';
import { expired } from '../../state/expired.ts';
import { session } from '../../state/session.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, FormError, PasswordInput } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import styles from './account.module.css';
import { useAccount } from './AccountDialogs.tsx';

/** Destino del enlace de recuperación. */
export default function ResetPage() {
  const link = new URLSearchParams(useLocation().hash.slice(1)).get('token');
  return (
    <div className={frame.page}>
      <Heading title="Contraseña nueva" />
      {link ? <ResetForm key={link} link={link} /> : <Invalid />}
    </div>
  );
}

function Invalid() {
  return (
    <p className={frame.text} role="alert">
      El enlace no es válido, ya se usó o venció. <Link to="/recuperar">Pide uno nuevo</Link>.
    </p>
  );
}

function ResetForm({ link }: { link: string }) {
  const account = useAccount();
  const [step, setStep] = useState<'form' | 'done' | 'invalid'>('form');
  const [password, setPassword] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    try {
      await api.resetPassword(link, password);
    } catch (problem) {
      if (!(problem instanceof ApiError) || problem.code !== 'INVALID_LINK') throw problem;
      setStep('invalid');
      return;
    }
    setStep('done');
    // Si la sesión abierta era de esa cuenta, ya está cerrada: al comprobarlo, la interfaz lo refleja.
    if (session.get().user) {
      await api.me().catch(() => null);
      // La cerró la propia persona al cambiar la contraseña: ya se dice aquí, y no que «venció».
      expired.set({ reason: null });
    }
  });

  if (step === 'invalid') return <Invalid />;
  if (step === 'done') {
    return (
      <>
        <p className={frame.text} role="status">Contraseña cambiada. Se cerraron todas las sesiones de la cuenta.</p>
        <div className={frame.row}><Button variant="primary" onClick={account.login}>Ingresar</Button></div>
      </>
    );
  }
  return (
    <form className={styles.narrow} noValidate onSubmit={submit}>
      <Field label="Contraseña nueva" hint="Mínimo 8 caracteres.">
        {(control) => <PasswordInput {...control} autoComplete="new-password" required
          value={password} onChange={(event) => setPassword(event.target.value)} />}
      </Field>
      <FormError message={error} />
      <Button type="submit" variant="primary" aria-disabled={sending}>Cambiar contraseña</Button>
    </form>
  );
}
