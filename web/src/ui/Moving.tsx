import { Component, createRef, type ComponentPropsWithoutRef, type RefObject } from 'react';
import { settle, watch, type Spots } from './motion.ts';

/**
 * Zona cuyos elementos con `data-motion` (ver MotionKind) se mueven a su nuevo lugar cuando algo cambia, en vez de saltar.
 * El cambio ya está aplicado mientras se mueven, así que otra acción nunca tiene que esperar. Solo anima lo que cambia cuando
 * ella se vuelve a dibujar: el estado que mueve cosas tiene que estar en quien la contiene. Con `page` anima también lo que
 * se corre al desplazar la ventana.
 *
 * Es una clase porque `getSnapshotBeforeUpdate` es lo único de React que deja medir la página justo antes de cambiarla.
 */
export class Moving extends Component<ComponentPropsWithoutRef<'div'> & { page?: boolean; /** Referencia al elemento, si quien la usa lo necesita. */ box?: RefObject<HTMLDivElement | null> }> {
  private readonly root = this.props.box ?? createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate(): { spots: Spots | null; focused: Element | null } {
    return { spots: watch(this.root.current!), focused: document.activeElement };
  }

  override componentDidUpdate(_props: unknown, _state: unknown, { spots, focused }: ReturnType<Moving['getSnapshotBeforeUpdate']>): void {
    const root = this.root.current!;
    // Cuando React cambia el orden de los elementos, el navegador le quita el foco al que se corrió. Si el foco está en otro
    // control, alguien lo llevó allá a propósito.
    if (focused instanceof HTMLElement && document.activeElement === document.body && root.contains(focused)) focused.focus({ preventScroll: true });
    if (spots) settle(root, spots);
  }

  override render() {
    const { page, box: _box, ...props } = this.props;
    return <div ref={this.root} data-moving={page ? 'page' : ''} {...props} />;
  }
}
