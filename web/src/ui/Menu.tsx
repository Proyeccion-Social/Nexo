import { DropdownMenu } from 'radix-ui';
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLayer } from './layer.ts';
import { usePanelExit } from './Popover.tsx';
import styles from './Popover.module.css';

/** Acción de un menú. */
export interface MenuOption {
  label: string;
  /** Aclaración bajo el nombre. */
  note?: string;
  icon?: ReactNode;
  /** Empieza un grupo aparte, con una línea encima. */
  separated?: boolean;
  onSelect: () => void;
}

/** Botón que abre una lista de acciones. */
export function Menu({ trigger, options, align = 'end' }: { trigger: ReactNode; options: MenuOption[]; align?: 'start' | 'end' }) {
  const layer = useLayer();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const chosen = useRef<(() => void) | null>(null);
  usePanelExit(open, panel, button);
  useLayoutEffect(() => {
    // La acción empieza con el foco ya en el botón: si abre un diálogo, al cerrarlo vuelve ahí.
    const action = chosen.current;
    chosen.current = null;
    if (!open && action) queueMicrotask(action);
  }, [open]);
  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild ref={button}>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal container={layer}>
        <DropdownMenu.Content ref={panel} className={styles.panel} align={align} sideOffset={6} collisionPadding={8}
          onCloseAutoFocus={(event) => event.preventDefault()}>
          {options.map(({ label, note, icon, separated, onSelect }) => (
            <Fragment key={label + (note ?? '')}>
              {separated && <DropdownMenu.Separator className={styles.separator} />}
              <DropdownMenu.Item className={styles.option} onSelect={() => { chosen.current = onSelect; }}>
                {icon ?? <span className={styles.gap} />}
                <span className={styles.optionText}>{label}{note && <span className={styles.note}>{note}</span>}</span>
              </DropdownMenu.Item>
            </Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
