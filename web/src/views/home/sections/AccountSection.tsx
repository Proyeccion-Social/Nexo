import { useSession } from '../../../state/context.ts';
import { Button, ButtonLink } from '../../../ui/Button.tsx';
import { useAccount } from '../../account/AccountDialogs.tsx';
import styles from '../home.module.css';

/** Invita a crear una cuenta o, con la sesión iniciada, lleva a los horarios guardados. */
export function AccountSection() {
  const { ready, user } = useSession();
  const account = useAccount();
  if (!ready) return null;
  return (
    <section className={styles.wrap}>
      <div className={styles.account}>
        <div className={styles.accountText}>
          <h2>{user ? `Hola, ${user.nickname}` : 'Guarda tus horarios'}</h2>
          <p>
            {user ? 'Sigue donde quedaste o revisa los horarios de otros semestres.'
              : 'Crea una cuenta con tu correo @udistrital.edu.co y ábrelos desde cualquier equipo.'}
          </p>
        </div>
        <div className={styles.accountActions}>
          {user
            ? <ButtonLink to="/horarios">Ir a mis horarios</ButtonLink>
            : <><Button onClick={account.register}>Crear cuenta</Button><Button onClick={account.login}>Ingresar</Button></>}
        </div>
      </div>
    </section>
  );
}
