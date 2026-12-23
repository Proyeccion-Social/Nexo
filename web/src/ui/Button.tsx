import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './Button.module.css';
import { classes } from './classes.ts';

interface Look {
  variant?: 'default' | 'primary' | 'quiet' | 'danger';
  size?: 'normal' | 'large' | 'wide';
}

const look = ({ variant = 'default', size = 'normal' }: Look, extra?: string) => classes(styles.button,
  variant !== 'default' && styles[variant], size !== 'normal' && styles[size], extra);

/** Botón base. No envía formularios salvo que se le pida con `type="submit"`. */
export function Button({ variant, size, className, type = 'button', ...props }: Look & ComponentProps<'button'>) {
  return <button type={type} className={look({ variant, size }, className)} {...props} />;
}

/** Enlace a otra vista con aspecto de botón. */
export function ButtonLink({ variant, size, className, ...props }: Look & ComponentProps<typeof Link>) {
  return <Link className={look({ variant, size }, className)} {...props} />;
}

/** Botón que solo muestra un icono. `label` es su nombre para lectores de pantalla y la ayuda del cursor. */
export function IconButton({ label, danger, className, children, ...props }:
  { label: string; danger?: boolean; children: ReactNode } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} title={label}
      className={classes(styles.icon, danger && styles.iconDanger, className)} {...props}>
      {children}
    </button>
  );
}

/** Acción que se lee como enlace dentro de un texto. */
export function TextButton(props: ComponentProps<'button'>) {
  return <button type="button" className={styles.link} {...props} />;
}
