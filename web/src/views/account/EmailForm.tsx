import { useState } from 'react';
import { Button } from '../../ui/Button.tsx';
import { Field, FormError, Input } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './account.module.css';

/** Pide un correo para mandarle un enlace. La respuesta es la misma exista o no la cuenta (R085). */
export function EmailForm({ action, done, send }: { action: string; done: string; send: (email: string) => Promise<unknown> }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { submit, sending, error } = useSubmit(async () => {
    setSent(false);
    await send(email.trim());
    setSent(true);
  });
  return (
    <form className={styles.narrow} noValidate onSubmit={submit}>
      <Field label="Correo institucional">
        {(control) => <Input {...control} type="email" autoComplete="username" placeholder="usuario@udistrital.edu.co" required
          value={email} onChange={(event) => setEmail(event.target.value)} />}
      </Field>
      <FormError message={error} />
      <p role="status">{sent ? done : ''}</p>
      <Button type="submit" variant="primary" aria-disabled={sending}>{action}</Button>
    </form>
  );
}
