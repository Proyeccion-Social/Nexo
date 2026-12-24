import { useEffect, useRef, useState } from 'react';
import { register } from '../../state/session.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { EmailText } from '../../ui/EmailText.tsx';
import { Checkbox, Field, FormError, Input } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './account.module.css';
import { TermsList } from './TermsList.tsx';

interface Values { email: string; nickname: string; studentCode: string; password: string }
type Step = 'terms' | 'form' | 'confirm' | 'sent';

const TITLES: Record<Step, string> = { terms: 'Antes de crear tu cuenta', form: 'Crear cuenta', confirm: 'Confirma tu correo', sent: 'Revisa tu correo' };

/**
 * El formulario no existe hasta que se leen y se aceptan los términos (R059). Antes de enviar se muestra
 * el correo escrito: a él llega el enlace sin el que no se puede entrar (R087).
 */
export function RegisterDialog({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  const [step, setStep] = useState<Step>('terms');
  const [values, setValues] = useState<Values>({ email: '', nickname: '', studentCode: '', password: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const email = values.email.trim();

  async function send(): Promise<void> {
    setProblem(null);
    try {
      await register(values);
      setStep('sent');
    } catch (error) {
      setProblem((error as Error).message);
      setStep('form');
    }
  }

  return (
    <Dialog key={step} title={TITLES[step]} onClose={onClose}>
      {step === 'terms' && <TermsStep onAccept={() => setStep('form')} />}
      {step === 'form' && <RegisterForm values={values} onChange={setValues} problem={problem}
        onSubmit={() => (email ? Promise.resolve(setStep('confirm')) : send())} />}
      {step === 'confirm' && <ConfirmStep email={email} onConfirm={send} onBack={() => { setProblem(null); setStep('form'); }} />}
      {step === 'sent' && (
        <>
          <p>Enviamos un mensaje a <strong><EmailText email={email} /></strong>. Ábrelo para continuar; revisa también el correo no deseado.</p>
          <Button variant="primary" data-autofocus onClick={onClose}>Entendido</Button>
        </>
      )}
      {step !== 'sent' && <p className={styles.small}>¿Ya tienes cuenta? <TextButton onClick={onLogin}>Ingresar</TextButton></p>}
    </Dialog>
  );
}

function ConfirmStep({ email, onConfirm, onBack }: { email: string; onConfirm: () => Promise<void>; onBack: () => void }) {
  const { submit, sending } = useSubmit(onConfirm);
  return (
    <form className={styles.form} onSubmit={submit}>
      <p>Vamos a enviar el enlace de confirmación a:</p>
      <p className={styles.address}><EmailText email={email} /></p>
      <p className={styles.muted}>Revisa que esté bien escrito: sin ese enlace no podrás entrar.</p>
      <Button type="submit" variant="primary" data-autofocus aria-disabled={sending}>Sí, es mi correo</Button>
      <Button onClick={onBack}>Corregir</Button>
    </form>
  );
}

function TermsStep({ onAccept }: { onAccept: () => void }) {
  const [read, setRead] = useState(false);
  const [checked, setChecked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Si el texto cabe completo, su final ya está a la vista y la casilla se habilita de una vez.
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setRead(true); }, { root: box.current });
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={box} className={styles.terms} tabIndex={0} role="region" aria-label="Términos y condiciones de uso" data-autofocus>
        <h3>Términos y condiciones de uso</h3>
        <TermsList />
        <div ref={end}>Fin de los términos.</div>
      </div>
      <Checkbox disabled={!read} checked={checked} onChange={(event) => setChecked(event.target.checked)}>
        Leí y acepto los términos y condiciones
      </Checkbox>
      {!read && <p className={styles.muted}>Llega al final del texto para poder aceptarlo.</p>}
      <Button variant="primary" disabled={!checked} onClick={onAccept}>Continuar</Button>
    </>
  );
}

/** No revisa los datos por su cuenta: las reglas y sus mensajes son los de la API (D047). */
function RegisterForm({ values, onChange, onSubmit, problem }:
  { values: Values; onChange: (values: Values) => void; onSubmit: () => Promise<void>; problem: string | null }) {
  const field = (name: keyof Values) => ({
    value: values[name], required: true,
    onChange: (event: { target: { value: string } }) => onChange({ ...values, [name]: event.target.value }),
  });
  const { submit, sending } = useSubmit(onSubmit);
  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      <Field label="Correo institucional" hint="Solo correos @udistrital.edu.co.">
        {(control) => <Input {...control} {...field('email')} type="email" autoComplete="username" placeholder="usuario@udistrital.edu.co" data-autofocus />}
      </Field>
      <Field label="Apodo" hint="Empieza con una letra; 3 a 30 letras, números o _.">
        {(control) => <Input {...control} {...field('nickname')} autoComplete="nickname" />}
      </Field>
      <Field label="Código estudiantil" hint="11 dígitos.">
        {(control) => <Input {...control} {...field('studentCode')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field label="Contraseña" hint="Mínimo 8 caracteres.">
        {(control) => <Input {...control} {...field('password')} type="password" autoComplete="new-password" />}
      </Field>
      <FormError message={problem} />
      <Button type="submit" variant="primary" aria-disabled={sending}>Crear cuenta</Button>
    </form>
  );
}
