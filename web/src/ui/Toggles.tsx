import { Check } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import styles from './Toggles.module.css';

interface TogglesProps<T> {
  label: string;
  /** `hint` va después del texto, más pequeño. `spoken` es cómo se lee, si el texto va abreviado, y empieza por él: «Lun, lunes». */
  options: { value: T; text: string; hint?: string; spoken?: string }[];
  /** Vacío es «sin filtrar». */
  value: T[];
  onChange: (value: T[]) => void;
  /** Aclaración bajo los botones. Si no se pueden marcar, debe decir por qué. */
  note?: ReactNode;
  disabled?: boolean;
}

/** Pocas opciones, todas a la vista, de las que se pueden marcar varias. Para muchas está `MultiSelect`. */
export function Toggles<T extends string | number>({ label, options, value, onChange, note, disabled }: TogglesProps<T>) {
  const id = useId();
  return (
    <fieldset className={styles.group} aria-describedby={note ? id : undefined}>
      <legend>{label}</legend>
      <div className={styles.options}>
        {options.map(({ value: own, text, hint, spoken }) => {
          const on = value.includes(own);
          return (
            <button key={own} type="button" className={styles.option} aria-pressed={on} aria-label={spoken} disabled={disabled}
              onClick={() => onChange(on ? value.filter((other) => other !== own) : options.map((option) => option.value).filter((other) => other === own || value.includes(other)))}>
              {on && <Check size={14} aria-hidden="true" />}{text}{hint && <small>{hint}</small>}
            </button>
          );
        })}
      </div>
      {note && <p id={id} className={styles.note}>{note}</p>}
    </fieldset>
  );
}
