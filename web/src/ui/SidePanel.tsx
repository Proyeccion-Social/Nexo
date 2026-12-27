import { X } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { useId, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { IconButton } from './Button.tsx';
import { leaveCopy } from './motion.ts';
import styles from './SidePanel.module.css';

interface SidePanelProps {
  title: string;
  /** Lo que se pulsó para abrirlo. El panel va a su lado y, al cerrarse, le devuelve el foco. */
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Panel al lado de un elemento de la página, sin bloquear lo demás. Cambia de lado si no cabe y se desplaza por dentro si es
 * más alto que la ventana. Como `Dialog`, se monta para abrirlo y se desmonta para cerrarlo. Se cierra con Escape, con un clic
 * afuera o con su botón. Un clic en `anchor` no lo cierra: qué hace lo decide quien lo abrió.
 */
export function SidePanel({ title, anchor, onClose, children }: SidePanelProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const outside = useRef(false);
  const reference = useMemo(() => ({ current: anchor }), [anchor]);
  useLayoutEffect(() => {
    const restore = (): void => { if (anchor.isConnected) anchor.focus({ preventScroll: true }); };
    return () => {
      const { current } = panel;
      if (!current) return;
      leaveCopy(current);
      if (current.contains(document.activeElement)) restore();
      // Con un clic afuera, el navegador mueve el foco después de cerrarlo: a lo que se pulsó o, si no se puede enfocar, a algo
      // más grande que lo contiene. Solo en este caso vuelve.
      if (outside.current) setTimeout(() => { if (document.activeElement?.contains(anchor)) restore(); });
    };
  }, [anchor]);
  return (
    <RadixPopover.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <RadixPopover.Anchor virtualRef={reference} />
      <RadixPopover.Portal>
        <RadixPopover.Content ref={panel} className={styles.panel} aria-labelledby={titleId} side="right" align="start" sideOffset={8} collisionPadding={8}
          onPointerDownOutside={(event) => {
            if (anchor.contains(event.target as Node)) event.preventDefault();
            else outside.current = true;
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}>
          <div className={styles.head}>
            <h2 id={titleId}>{title}</h2>
            <IconButton label="Cerrar" onClick={onClose}><X size={18} /></IconButton>
          </div>
          <div className={styles.body} data-scroller>{children}</div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
