import { DropdownMenu } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { useLayer } from './layer.ts';
import styles from './Popover.module.css';

/** Acción de un menú. */
export interface MenuOption {
  label: string;
  /** Aclaración bajo el nombre. */
  note?: string;
  icon?: ReactNode;
  onSelect: () => void;
}

/** Botón que abre una lista de acciones. */
export function Menu({ trigger, options, align = 'end' }: { trigger: ReactNode; options: MenuOption[]; align?: 'start' | 'end' }) {
  const layer = useLayer();
  const chosen = useRef<(() => void) | null>(null);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal container={layer}>
        <DropdownMenu.Content className={styles.panel} align={align} sideOffset={6} collisionPadding={8}
          onCloseAutoFocus={() => {
            // La acción empieza con el foco ya en el botón: si abre un diálogo, al cerrarlo vuelve ahí.
            const action = chosen.current;
            chosen.current = null;
            if (action) queueMicrotask(action);
          }}>
          {options.map(({ label, note, icon, onSelect }) => (
            <DropdownMenu.Item key={label + (note ?? '')} className={styles.option} onSelect={() => { chosen.current = onSelect; }}>
              {icon ?? <span className={styles.gap} />}
              <span className={styles.optionText}>{label}{note && <span className={styles.note}>{note}</span>}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
