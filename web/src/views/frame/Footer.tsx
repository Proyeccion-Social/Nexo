import { Link, useLocation } from 'react-router';
import { SGA } from '../../format/sga.ts';
import { TextButton } from '../../ui/Button.tsx';
import { classes } from '../../ui/classes.ts';
import { useAccount } from '../account/AccountDialogs.tsx';
import styles from './frame.module.css';

/** Pie de todas las vistas. Conserva el aviso legal aunque se cierre la franja de arriba (R059). */
export function Footer() {
  const { report } = useAccount();
  // Allí, en pantallas angostas, una barra fija ocupa el borde inferior.
  const underBar = /^\/planificador(\/|$)/.test(useLocation().pathname);
  return (
    <footer className={classes(styles.footer, underBar && styles.underBar)}>
      <p>
        Nexo no es un sistema oficial ni usa símbolos institucionales. La información puede tener errores y no
        reemplaza al {SGA}.
      </p>
      <div className={styles.links}>
        <TextButton onClick={() => report()}>Reportar un problema</TextButton>
        <Link to="/terminos">Términos y condiciones</Link>
        <span>Un proyecto de Proyección Social</span>
      </div>
    </footer>
  );
}
