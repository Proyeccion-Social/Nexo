import { Popover as RadixPopover } from 'radix-ui';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useLayer } from './layer.ts';
import { leaveCopy } from './motion.ts';
import styles from './Popover.module.css';

interface PopoverProps {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  /** Lo que cierra el panel sin elegir nada: Escape o pulsar fuera. Va antes que `onOpenChange`. */
  onDismiss?: () => void;
  children: ReactNode;
}

/**
 * Al cerrarse un panel, lo desvanece y devuelve el foco a su botón. Si la persona pulsó otra cosa, el foco ya no está en el
 * panel y no se toca. Sin `trigger`, el foco nunca estuvo en el panel.
 */
export function usePanelExit(open: boolean, panel: RefObject<HTMLElement | null>, trigger?: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    // Radix lo quita justo después de esto: aquí todavía se puede copiar.
    if (open || !panel.current) return;
    leaveCopy(panel.current);
    if (panel.current.contains(document.activeElement)) trigger?.current?.focus({ preventScroll: true });
  }, [open, panel, trigger]);
}

/**
 * Panel que se abre junto a un botón y se cierra al pulsar fuera o con Escape. `label` es su nombre para lectores de
 * pantalla.
 */
export function Popover({ label, open, onOpenChange, trigger, onDismiss, children }: PopoverProps) {
  const layer = useLayer();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  usePanelExit(open, panel, button);
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild ref={button}>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal container={layer}>
        <RadixPopover.Content ref={panel} className={styles.panel} aria-label={label} align="start" sideOffset={6} collisionPadding={8}
          onEscapeKeyDown={onDismiss} onPointerDownOutside={onDismiss} onCloseAutoFocus={(event) => event.preventDefault()}>
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
