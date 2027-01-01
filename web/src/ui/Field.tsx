import { TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import styles from './Field.module.css';
import { classes } from './classes.ts';

interface FieldProps {
  label: string;
  hint?: string;
  /** Lo que está mal en este campo, según la respuesta. */
  error?: string;
  /** Recibe el id y, si hay ayuda, el id del texto que lo describe. */
  children: (control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode;
}

/** Une una etiqueta y su ayuda con el control, para que un lector de pantalla las anuncie juntas. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const described = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': described, 'aria-invalid': error ? true : undefined })}
      {error && <span className={styles.error} id={errorId}><TriangleAlert size={16} aria-hidden="true" />{error}</span>}
      {hint && <span className={styles.hint} id={hintId}>{hint}</span>}
    </div>
  );
}

/** Aspecto de un campo, para los controles que no son `Input`. */
export const inputClass = styles.input;

/**
 * Igual que `Textarea` y `Select`, es el elemento HTML con el aspecto de Nexo y acepta sus mismas propiedades.
 */
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={classes(styles.input, className)} {...props} />;
}

/** Contraseña que se puede mirar antes de enviarla. El botón queda fuera del nombre del campo. */
export function PasswordInput(props: Omit<ComponentProps<'input'>, 'type'>) {
  const [shown, setShown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Al enviar se vuelve a ocultar: no queda a la vista si falla.
  useEffect(() => {
    const form = input.current?.form;
    const hide = (): void => setShown(false);
    form?.addEventListener('submit', hide);
    return () => form?.removeEventListener('submit', hide);
  }, []);
  return (
    <div className={styles.password}>
      <input ref={input} className={styles.input} {...props} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
      <button type="button" className={styles.reveal} onClick={() => setShown(!shown)}>
        {shown ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  );
}

export function Textarea(props: ComponentProps<'textarea'>) {
  return <textarea className={styles.input} rows={3} {...props} />;
}

export function Select(props: ComponentProps<'select'>) {
  return <select className={styles.input} {...props} />;
}

/** `round` la dibuja circular. Es la misma casilla del navegador, con otro aspecto. */
export function Checkbox({ children, round, ...props }: ComponentProps<'input'> & { round?: boolean }) {
  return <label className={classes(styles.check, round && styles.round)}><input type="checkbox" {...props} /><span>{children}</span></label>;
}

/** Una de varias opciones; las que comparten `name` van dentro de un `fieldset` con su `legend`. */
export function Radio({ children, ...props }: ComponentProps<'input'>) {
  return <label className={styles.check}><input type="radio" {...props} /><span>{children}</span></label>;
}

/** Mensaje de error de un formulario; la región existe siempre para que se anuncie al aparecer. */
export function FormError({ message }: { message: string | null }) {
  return <div role="alert">{message && <p className={styles.error}><TriangleAlert size={16} aria-hidden="true" />{message}</p>}</div>;
}
