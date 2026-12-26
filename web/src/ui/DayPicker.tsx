import { ToggleGroup } from 'radix-ui';
import { dayLabel, shortDay } from '../format/text.ts';
import styles from './DayPicker.module.css';

/** Elige un día. Siempre hay uno: volver a pulsarlo no lo quita. */
export function DayPicker({ days, day, onChange }: { days: number[]; day: number; onChange: (day: number) => void }) {
  return (
    <ToggleGroup.Root type="single" className={styles.days} aria-label="Día" value={String(day)}
      onValueChange={(value) => { if (value) onChange(Number(value)); }}>
      {days.map((option) => (
        <ToggleGroup.Item key={option} className={styles.day} value={String(option)} aria-label={dayLabel(option)}>
          {shortDay(option)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
