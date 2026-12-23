import styles from './frame.module.css';

/** Primer control de la página: con el teclado, salta la cabecera. Mueve el foco sin cambiar la dirección. */
export function SkipLink() {
  return (
    <a className={styles.skip} href="#contenido" onClick={(event) => {
      event.preventDefault();
      document.getElementById('contenido')?.focus();
    }}>
      Saltar al contenido
    </a>
  );
}
