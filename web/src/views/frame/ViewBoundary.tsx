import { Component, type ReactNode } from 'react';
import { Button } from '../../ui/Button.tsx';
import { Heading } from './Heading.tsx';
import styles from './frame.module.css';

/** Si una vista no se puede descargar o falla, lo dice en su lugar: la cabecera sigue y la página no queda en blanco. */
export class ViewBoundary extends Component<{ path: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  /** Al ir a otra dirección se intenta de nuevo. Sin `key`, que volvería a montar el planificador en cada horario. */
  componentDidUpdate(before: { path: string }) {
    if (this.state.failed && before.path !== this.props.path) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={styles.page}>
        <Heading title="No se pudo abrir" />
        <p role="alert">Revisa tu conexión y vuelve a intentarlo.</p>
        <div><Button variant="primary" onClick={() => location.reload()}>Reintentar</Button></div>
      </div>
    );
  }
}
