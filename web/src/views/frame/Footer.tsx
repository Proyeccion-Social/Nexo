import { Link } from 'react-router';
import styles from './frame.module.css';

/** Pie de todas las vistas. Conserva el aviso legal aunque se cierre la franja de arriba (R059). */
export function Footer() {
  return (
    <footer className={styles.footer}>
      <p>
        Nexo no es un sistema oficial ni usa símbolos institucionales. La información puede tener errores y no
        reemplaza al Sistema de Gestión Académica.
      </p>
      <div className={styles.links}>
        <Link to="/terminos">Términos y condiciones</Link>
        <span>Un proyecto de Proyección Social</span>
      </div>
    </footer>
  );
}
