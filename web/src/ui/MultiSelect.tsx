import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { fold } from '../format/text.ts';
import { classes } from './classes.ts';
import { inputClass } from './Field.tsx';
import styles from './MultiSelect.module.css';

/** Opción de la lista. */
export interface Choice {
  value: number;
  text: string;
  /** Va delante del texto y también sirve para buscar. */
  code?: string;
  /** Aclaración bajo el texto. */
  note?: string;
  /** Título bajo el que se agrupa. Las opciones de un mismo grupo deben venir seguidas. */
  group?: string;
}

interface MultiSelectProps {
  label: string;
  options: Choice[];
  /** Vacío es «sin filtrar». */
  value: number[];
  onChange: (value: number[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  words: {
    /** Lo que se lee sin nada elegido, y la opción que quita las marcas: «Todas». */
    any: string;
    hint: string;
    none: string;
    /** Títulos de lo elegido y del resto, si la lista no trae grupos propios. */
    chosen: string;
    rest: string;
  };
  /** Aviso que se queda a la vista con la lista cerrada, como el de una opción que se quitó sola. */
  notice?: string;
  /** Aclaración sobre las opciones que se ofrecen. */
  about?: ReactNode;
}

const wordsOf = (text: string): string[] => fold(text).split(/[^a-z0-9ñ]+/).filter(Boolean);
/** Cada palabra escrita tiene que ser el comienzo de alguna de la opción. */
const matches = ({ code = '', text }: Choice, typed: string[]): boolean => {
  const own = wordsOf(`${code} ${text}`);
  return typed.every((word) => own.some((candidate) => candidate.startsWith(word)));
};

/**
 * Renglón que dice lo elegido y abre una lista donde se marcan varias opciones, con buscador. La lista mide lo mismo con
 * diez opciones que con sesenta, y sigue abierta al marcar. El foco se queda en el buscador y las flechas la recorren.
 */
export function MultiSelect({ label, options, value, onChange, open, onOpenChange, words, notice, about }: MultiSelectProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const chosen = options.filter(({ value: own }) => value.includes(own));
  const summary = chosen.length > 2 ? `${chosen[0].text} y ${chosen.length - 1} más` : chosen.map(({ text }) => text).join(' y ');

  function close(): void {
    onOpenChange(false);
    button.current?.focus({ preventScroll: true });
  }
  return (
    <div className={styles.choice} data-motion="box" data-unfolded={open || undefined}>
      <button ref={button} type="button" className={styles.row} aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} onClick={() => onOpenChange(!open)}>
        <span className={styles.label}>{label}</span>
        <span className={classes(styles.summary, chosen.length > 0 && styles.set)}>{summary || words.any}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <p className={styles.notice} role="status">{notice}</p>
      {open && <List id={id} label={label} options={options} value={value} words={words} about={about} onChange={onChange} onClose={close} />}
    </div>
  );
}

/** Opción que quita todas las marcas. */
const ANY = -1;

function List({ id, label, options, value, words, about, onChange, onClose }: Pick<MultiSelectProps, 'label' | 'options' | 'value' | 'words' | 'about' | 'onChange'> & {
  id: string; onClose: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [active, setActive] = useState(0);
  // Lo elegido va de primero, para verlo sin buscarlo. El orden se decide al abrir: si cambiara al marcar, la opción se
  // correría bajo el cursor.
  const first = useRef(value).current;
  const ordered = useMemo(() => {
    const own = options.some(({ group }) => group);
    const picked = options.filter(({ value: option }) => first.includes(option)).map((option) => ({ ...option, group: words.chosen }));
    const rest = options.filter(({ value: option }) => !first.includes(option))
      .map((option) => (own || !picked.length ? option : { ...option, group: words.rest }));
    return [...picked, ...rest];
  }, [options, first, words]);
  const search = wordsOf(typed);
  const shown: Choice[] = [...(search.length ? [] : [{ value: ANY, text: words.any }]), ...ordered.filter((option) => matches(option, search))];
  const at = Math.min(active, Math.max(0, shown.length - 1));
  const optionId = (index: number) => `${id}-${index}`;

  useLayoutEffect(() => { input.current!.focus({ preventScroll: true }); }, []);
  // Al abrir no: la primera ya se ve, y como la lista todavía se está moviendo, el navegador correría de más lo que la contiene.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) document.getElementById(optionId(at))?.scrollIntoView({ block: 'nearest' });
    moved.current = true;
  }, [at, typed]);

  const marked = (option: Choice): boolean => (option.value === ANY ? value.length === 0 : value.includes(option.value));
  function pick(option: Choice): void {
    if (option.value === ANY) onChange([]);
    else onChange(marked(option) ? value.filter((other) => other !== option.value) : [...value, option.value]);
  }
  function onKeyDown(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && shown.length) {
      event.preventDefault();
      setActive((at + step + shown.length) % shown.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (shown[at]) pick(shown[at]);
    } else if (event.key === 'Escape') {
      // Escape cierra una cosa a la vez: primero la lista y después los filtros o la hoja.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  }
  return (
    <div className={styles.open} data-motion="fold">
      <input ref={input} className={classes(inputClass, styles.search)} role="combobox" autoComplete="off" spellCheck={false} placeholder={words.hint}
        aria-label={`Buscar en ${label.toLowerCase()}`} aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={shown.length ? optionId(at) : undefined} value={typed} onKeyDown={onKeyDown}
        onChange={(event) => { setTyped(event.target.value); setActive(0); }} />
      {about && <p className={styles.about}>{about}</p>}
      <div className={styles.list} id={`${id}-list`} role="listbox" aria-label={label} aria-multiselectable="true">
        {shown.length === 0 && <p className={styles.heading} role="option" aria-disabled="true" aria-selected="false">{words.none}</p>}
        {shown.map((option, index) => (
          <div key={option.value} role="presentation">
            {option.group && option.group !== shown[index - 1]?.group && <p className={styles.heading} role="presentation">{option.group}</p>}
            {/* Pulsar una opción no debe quitarle el foco al buscador. */}
            <div id={optionId(index)} role="option" aria-selected={marked(option)} className={classes(styles.option, option.value === ANY && styles.any, index === at && styles.active)}
              onPointerDown={(event) => event.preventDefault()} onClick={() => { setActive(index); pick(option); }}>
              <i className={styles.check} aria-hidden="true"><Check size={14} /></i>
              {option.code && <span className={styles.code}>{option.code}</span>}
              <span>{option.text}{option.note && <span className={styles.note}>{option.note}</span>}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
