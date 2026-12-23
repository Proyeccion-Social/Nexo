import { Popover as RadixPopover } from 'radix-ui';
import type { ReactNode } from 'react';
import { useLayer } from './layer.ts';
import styles from './Popover.module.css';

interface PopoverProps {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
}

/**
 * Panel que se abre junto a un botón y se cierra al pulsar fuera o con Escape. `label` es su nombre para lectores de
 * pantalla.
 */
export function Popover({ label, open, onOpenChange, trigger, children }: PopoverProps) {
  const layer = useLayer();
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal container={layer}>
        <RadixPopover.Content className={styles.panel} aria-label={label} align="start" sideOffset={6} collisionPadding={8}>
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
