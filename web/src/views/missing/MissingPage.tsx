import { ButtonLink } from '../../ui/Button.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';

/** Dirección desconocida. También la ve quien abre /admin sin ser administrador. */
export default function MissingPage() {
  return (
    <div className={`${frame.page} ${frame.text}`}>
      <Heading title="Esta página no existe" />
      <p>Revisa la dirección o vuelve a una de estas:</p>
      <div className={frame.row}>
        <ButtonLink variant="primary" to="/planificador">Ir al planificador</ButtonLink>
        <ButtonLink to="/">Ir al inicio</ButtonLink>
      </div>
    </div>
  );
}
