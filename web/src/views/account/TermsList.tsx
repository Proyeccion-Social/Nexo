import styles from './account.module.css';
import { TERMS } from './terms.ts';

/** Los términos, sin título: lo pone quien los muestra. */
export function TermsList() {
  return <ul className={styles.list}>{TERMS.map((term) => <li key={term}>{term}</li>)}</ul>;
}
