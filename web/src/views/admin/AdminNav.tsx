import { NavLink } from 'react-router';
import styles from './admin.module.css';

/** Partes de la administración. */
export function AdminNav() {
  return (
    <nav className={styles.tabs} aria-label="Administración">
      <NavLink to="/admin" end>Oferta</NavLink>
      <NavLink to="/admin/planes">Planes</NavLink>
      <NavLink to="/admin/reportes">Reportes</NavLink>
    </nav>
  );
}
