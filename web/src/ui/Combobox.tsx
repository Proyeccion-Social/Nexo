import { ChevronDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { fold } from '../format/text.ts';
import { classes } from './classes.ts';
import styles from './Combobox.module.css';
import { inputClass } from './Field.tsx';
import { useLayer } from './layer.ts';
import panel from './Popover.module.css';

export interface ComboboxOption<T> {
  value: T;
  /** No se puede repetir: también identifica a la opción en la lista. */
  text: string;
  /** Título bajo el que se agrupa. Las opciones de un mismo grupo deben venir seguidas. */
  group?: string;
}

interface ComboboxProps<T> {
  id: string;
  options: ComboboxOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Lista con filtro: el foco se queda en el campo y las flechas recorren las opciones (patrón ARIA combobox). */
export function Combobox<T>({ id, options, value, onChange }: ComboboxProps<T>) {
  const listId = useId();
  const layer = useLayer();
  const input = useRef<HTMLInputElement>(null);
  // Texto escrito para filtrar, o null con la lista cerrada.
  const [filter, setFilter] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const open = filter !== null;
  const selected = options.find((option) => option.value === value);
  const shown = options.filter(({ text }) => fold(text).includes(fold(filter ?? '')));
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  });

  function show(): void {
    if (open) return;
    setFilter('');
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    input.current?.select();
  }
  function pick(index: number): void {
    setFilter(null);
    if (shown[index]) onChange(shown[index].value);
  }
  function onKeyDown(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      if (!open) show();
      else if (shown.length) setActive((active + step + shown.length) % shown.length);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      pick(active);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setFilter(null);
    }
  }

  // La lista se cierra cuando el campo pierde el foco. Por eso pulsar una opción no debe quitárselo: si no, la
  // lista desaparecería antes del clic.
  return (
    <Popover.Root open={open} onOpenChange={(next) => { if (!next) setFilter(null); }}>
      <Popover.Anchor asChild>
        <div className={styles.box}>
          <input ref={input} id={id} className={classes(inputClass, styles.input)} role="combobox" autoComplete="off" spellCheck={false}
            aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list"
            aria-activedescendant={open && shown.length ? optionId(active) : undefined}
            value={open && filter ? filter : selected?.text ?? ''}
            onClick={show} onKeyDown={onKeyDown} onBlur={() => setFilter(null)}
            onChange={(event) => {
              // `show` deja el texto seleccionado, así que la primera tecla lo reemplaza y el filtro empieza de cero.
              setFilter(event.target.value);
              setActive(0);
            }} />
          <ChevronDown size={18} aria-hidden="true" />
        </div>
      </Popover.Anchor>
      <Popover.Portal container={layer}>
        <Popover.Content id={listId} role="listbox" aria-label="Opciones" className={classes(panel.panel, styles.list)} align="start" sideOffset={4}
          collisionPadding={8} onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => { if (input.current?.contains(event.target as Node)) event.preventDefault(); }}>
          {shown.length === 0 && <div className={panel.heading} role="option" aria-disabled="true" aria-selected="false">Sin coincidencias</div>}
          {shown.map((option, index) => (
            <div key={option.text} role="presentation">
              {option.group && option.group !== shown[index - 1]?.group && <div className={panel.heading} role="presentation">{option.group}</div>}
              <div id={optionId(index)} role="option" aria-selected={index === active} className={panel.option}
                onPointerDown={(event) => event.preventDefault()} onClick={() => pick(index)}>
                {option.text}
              </div>
            </div>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
