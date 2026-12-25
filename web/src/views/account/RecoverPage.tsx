import { api } from '../../api/client.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { EmailForm } from './EmailForm.tsx';

export default function RecoverPage() {
  return (
    <div className={frame.page}>
      <Heading title="Recuperar contraseña" />
      <p className={frame.text}>Escribe tu correo y te enviamos un enlace para definir una contraseña nueva. Vale 1 hora.</p>
      <EmailForm action="Enviar enlace" send={api.forgotPassword}
        done="Si existe una cuenta con ese correo, te enviamos un enlace. Revisa también el correo no deseado." />
    </div>
  );
}
