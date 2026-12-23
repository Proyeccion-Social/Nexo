import type { ReactNode } from 'react';
import styles from './Chip.module.css';
import { classes } from './classes.ts';

interface ChipProps {
  tone?: 'neutral' | 'highlight' | 'chosen' | 'danger' | 'plain';
  small?: boolean;
  children: ReactNode;
}

/** Estado o tipo en una palabra. Siempre lleva texto: el color no basta para distinguirlo. */
export function Chip({ tone = 'neutral', small, children }: ChipProps) {
  return <span className={classes(styles.chip, tone !== 'neutral' && styles[tone], small && styles.small)}>{children}</span>;
}
