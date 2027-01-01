import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/client.ts';
import { register } from '../../state/session.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { EmailText } from '../../ui/EmailText.tsx';
import { Checkbox, Field, FormError, Input, PasswordInput } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './account.module.css';
import { TermsList } from './TermsList.tsx';

interface Values { email: string; nickname: string; studentCode: string; password: string }
type Step = 'terms' | 'form' | 'confirm' | 'sent';
/** `sent` cuenta los envíos rechazados: el foco se mueve con cada uno, y no al corregir. */
interface Problem { fields: Partial<Record<keyof Values, string>>; rest: string | null; sent: number }

const NO_PROBLEM: Problem = { fields: {}, rest: null, sent: 0 };
/** La API dice en el texto de cuál campo habla. Lo que no se reconozca queda al final del formulario. */
const ABOUT: [keyof Values, RegExp][] = [['email', /correo|email/i], ['nickname', /apodo|nickname/i], ['studentCode', /código|studentCode/i],
  ['password', /contraseña|password/i]];

function problemOf(error: Error): Omit<Problem, 'sent'> {
  const fields: Problem['fields'] = {};
  const rest: string[] = [];
  for (const message of error instanceof ApiError && error.messages.length ? error.messages : [error.message]) {
    const name = ABOUT.find(([, about]) => about.test(message))?.[0];
    // Con uno por campo basta: los demás suelen decir lo mismo de otra forma.
    if (name) fields[name] ??= message;
    else rest.push(message);
  }
  return { fields, rest: rest.join('. ') || null };
}

const TITLES: Record<Step, string> = { terms: 'Antes de crear tu cuenta', form: 'Crear cuenta', confirm: 'Confirma tu correo', sent: 'Revisa tu correo' };

/**
 * El formulario no existe hasta que se leen y se aceptan los términos (R059). Antes de enviar se muestra
 * el correo escrito: a él llega el enlace sin el que no se puede entrar (R087).
 */
export function RegisterDialog({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  const [step, setStep] = useState<Step>('terms');
  const [values, setValues] = useState<Values>({ email: '', nickname: '', studentCode: '', password: '' });
  const [problem, setProblem] = useState<Problem>(NO_PROBLEM);
  const email = values.email.trim();

  async function send(): Promise<void> {
    const sent = problem.sent + 1;
    setProblem({ ...NO_PROBLEM, sent: problem.sent });
    try {
      await register(values);
      setStep('sent');
    } catch (error) {
      setProblem({ ...problemOf(error as Error), sent });
      setStep('form');
    }
  }

  return (
    <Dialog key={step} title={TITLES[step]} onClose={onClose}>
      {step === 'terms' && <TermsStep onAccept={() => setStep('form')} />}
      {step === 'form' && <RegisterForm values={values} problem={problem}
        onChange={(next) => {
          // Al corregir un campo se quita su error.
          const fields = { ...problem.fields };
          for (const name of Object.keys(next) as (keyof Values)[]) if (next[name] !== values[name]) delete fields[name];
          setProblem({ ...problem, fields });
          setValues(next);
        }}
        onSubmit={() => (email ? Promise.resolve(setStep('confirm')) : send())} />}
      {step === 'confirm' && <ConfirmStep email={email} onConfirm={send} onBack={() => { setProblem(NO_PROBLEM); setStep('form'); }} />}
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
  { values: Values; onChange: (values: Values) => void; onSubmit: () => Promise<void>; problem: Problem }) {
  // El foco va al primer campo que hay que corregir y, sin errores, al correo.
  const first = ABOUT.find(([name]) => problem.fields[name])?.[0] ?? 'email';
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!problem.sent) return;
    // Después de que el diálogo ponga su foco.
    const frame = requestAnimationFrame(() => {
      const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid]');
      if (wrong) wrong.focus();
      else form.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [problem.sent]);
  const field = (name: keyof Values) => ({
    value: values[name], required: true, 'data-autofocus': name === first || undefined,
    onChange: (event: { target: { value: string } }) => onChange({ ...values, [name]: event.target.value }),
  });
  const { submit, sending } = useSubmit(onSubmit);
  return (
    <form ref={form} className={styles.form} noValidate onSubmit={submit}>
      <Field error={problem.fields.email} label="Correo institucional" hint="Solo correos @udistrital.edu.co.">
        {(control) => <Input {...control} {...field('email')} type="email" autoComplete="username" placeholder="usuario@udistrital.edu.co" />}
      </Field>
      <Field error={problem.fields.nickname} label="Apodo" hint="Empieza con una letra; 3 a 30 letras, números o _.">
        {(control) => <Input {...control} {...field('nickname')} autoComplete="nickname" />}
      </Field>
      <Field error={problem.fields.studentCode} label="Código estudiantil" hint="11 dígitos.">
        {(control) => <Input {...control} {...field('studentCode')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field error={problem.fields.password} label="Contraseña" hint="Mínimo 8 caracteres.">
        {(control) => <PasswordInput {...control} {...field('password')} autoComplete="new-password" />}
      </Field>
      <FormError message={problem.rest ?? (Object.keys(problem.fields).length ? 'Revisa los campos marcados.' : null)} />
      <Button type="submit" variant="primary" aria-disabled={sending}>Crear cuenta</Button>
    </form>
  );
}
