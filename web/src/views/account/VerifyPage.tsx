import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, ApiError } from '../../api/client.ts';
import { verifyEmail } from '../../state/session.ts';
import { Button, ButtonLink } from '../../ui/Button.tsx';
import { Field, FormError, Input } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import styles from './account.module.css';
import { EmailForm } from './EmailForm.tsx';

/** Destino del enlace de verificación. Sin enlace, sirve para pedir uno. */
export default function VerifyPage() {
  // Va tras `#`: no llega a los registros del servidor.
  const link = new URLSearchParams(useLocation().hash.slice(1)).get('token');
  return (
    <div className={frame.page}>
      <Heading title="Verificar correo" />
      {link ? <Confirm key={link} link={link} /> : <Resend />}
    </div>
  );
}

function Resend() {
  return (
    <>
      <p className={frame.text}>Escribe tu correo y te enviamos un enlace nuevo para confirmarlo.</p>
      <EmailForm action="Enviar enlace" send={api.resendVerification}
        done="Si hay una cuenta sin verificar con ese correo, te enviamos un enlace. Revisa también el correo no deseado." />
    </>
  );
}

/** Abrir el enlace no confirma nada: lo hace el botón, para que un filtro de correo no lo gaste. */
function Confirm({ link }: { link: string }) {
  const navigate = useNavigate();
  const [step, setStep] = useState<'confirm' | 'password' | 'done' | 'invalid'>('confirm');
  const [password, setPassword] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    try {
      if (await verifyEmail(link, step === 'password' ? password : undefined)) {
        toast('Correo verificado. Ya iniciaste sesión.');
        void navigate('/planificador', { replace: true });
      } else setStep('done');
    } catch (problem) {
      if (problem instanceof ApiError && problem.code === 'PASSWORD_REQUIRED') setStep('password');
      else if (problem instanceof ApiError && problem.code === 'INVALID_LINK') setStep('invalid');
      else throw problem;
    }
  });

  if (step === 'done') {
    return (
      <>
        <p className={frame.text} role="status">Tu correo quedó verificado. Ya puedes guardar cambios.</p>
        <div className={frame.row}><ButtonLink to="/planificador" variant="primary">Ir al planificador</ButtonLink></div>
      </>
    );
  }
  if (step === 'invalid') {
    return (
      <>
        <p className={frame.text} role="alert">El enlace no es válido, ya se usó o venció. Pide uno nuevo.</p>
        <Resend />
      </>
    );
  }
  return (
    <form className={styles.narrow} noValidate onSubmit={submit}>
      <p>{step === 'password' ? 'Escribe la contraseña con la que creaste la cuenta para terminar.'
        : 'Confirma que este correo es tuyo.'}</p>
      {step === 'password' && (
        <Field label="Contraseña">
          {(control) => <Input {...control} type="password" autoComplete="current-password" required autoFocus
            value={password} onChange={(event) => setPassword(event.target.value)} />}
        </Field>
      )}
      <FormError message={error} />
      <Button type="submit" variant="primary" aria-disabled={sending}>Confirmar</Button>
      {step === 'password' && <p className={styles.small}>¿No la sabes? <Link to="/recuperar">Define una nueva</Link>.</p>}
    </form>
  );
}
