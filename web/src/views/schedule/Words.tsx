import { Fragment } from 'react';
import styles from './Calendar.module.css';

/**
 * Texto en el que cada palabra pasa entera a la línea siguiente. Solo se separa por sílabas la que no cabe sola en su columna.
 * Va palabra por palabra porque `hyphens: auto` en todo el texto parte también las que sí caben, y solo se nota donde el
 * navegador tiene el diccionario de español.
 */
export function Words({ text }: { text: string }) {
  return text.split(' ').map((word, index) => <Fragment key={index}>{index > 0 && ' '}<span className={styles.word}>{word}</span></Fragment>);
}
