import { useState, type FormEvent } from 'react';
import type { Theme } from '../../state/theme.ts';
import { Button } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { print } from './print.ts';
import styles from './schedule.module.css';

const MODES: { mode: Theme; name: string; note: string }[] = [
  { mode: 'light', name: 'En claro', note: 'Gasta poca tinta.' },
  { mode: 'dark', name: 'En oscuro', note: 'El fondo negro cubre toda la hoja y gasta mucha tinta.' },
];

/** Pregunta en qué modo imprimir. Siempre propone el claro, aunque la vez anterior se haya elegido el oscuro (R028). */
export function PrintDialog({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Theme>('light');
  function submit(event: FormEvent): void {
    event.preventDefault();
    onClose();
    // El diálogo tiene que quitarse antes: el del navegador detiene la página mientras está abierto.
    setTimeout(() => print(mode));
  }
  return (
    <Dialog title="Imprimir horario" onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <p className={styles.small}>Sale en una hoja carta horizontal, con el calendario y la lista de materias.</p>
        <fieldset className={styles.modes}>
          <legend className="sr-only">Colores</legend>
          {MODES.map(({ mode: value, name, note }) => (
            <label key={value} className={styles.mode} data-chosen={mode === value || undefined}>
              <input type="radio" name="mode" value={value} checked={mode === value} onChange={() => setMode(value)} data-autofocus={value === 'light' || undefined} />
              <span><b>{name}{value === 'light' && <Chip small tone="highlight">Recomendado</Chip>}</b>{note}</span>
            </label>
          ))}
        </fieldset>
        <div className={styles.buttons}>
          <Button type="submit" variant="primary">Imprimir</Button>
          <Button onClick={onClose}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  );
}
