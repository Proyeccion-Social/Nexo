import { useEffect, useRef, useState } from 'react';
import { currentColor, PALETTE } from '../format/swatch.ts';
import { classes } from './classes.ts';
import styles from './ColorPicker.module.css';
import { paint } from './paint.ts';
import { Popover } from './Popover.tsx';

interface ColorPickerProps {
  color: string;
  onPick: (color: string) => void;
}

/** Colores de la paleta y «Otro», que abre el selector del sistema. */
export function ColorPicker({ color, onPick }: ColorPickerProps) {
  const other = useRef<HTMLInputElement>(null);
  const current = currentColor(color);
  // El evento «change» nativo llega al cerrar el selector del sistema; el de React, con cada movimiento.
  useEffect(() => {
    const input = other.current!;
    const pick = () => onPick(input.value.toUpperCase());
    input.addEventListener('change', pick);
    return () => input.removeEventListener('change', pick);
  });
  return (
    <div className={styles.colors} role="group" aria-label="Color">
      {PALETTE.map((option) => (
        <button key={option.color} type="button" aria-label={option.name} aria-pressed={option.color === current}
          className={classes(styles.swatch, styles.choice)} style={paint(option.color)} onClick={() => onPick(option.color)} />
      ))}
      <label className={styles.other}>Otro<input ref={other} type="color" defaultValue={current.toLowerCase()} key={current} /></label>
    </div>
  );
}

/** Muestra de color sin acción, para los horarios de solo lectura. */
export function ColorDot({ color }: { color: string }) {
  return <span className={styles.swatch} style={paint(color)} />;
}

/** Muestra del color de una materia o de un bloque, que al pulsarla deja cambiarlo. */
export function ColorButton({ name, color, onPick }: ColorPickerProps & { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover label={`Color de ${name}`} open={open} onOpenChange={setOpen}
      trigger={<button type="button" className={classes(styles.swatch, styles.button)} style={paint(color)} aria-label={`Cambiar color de ${name}`} />}>
      <ColorPicker color={color} onPick={(next) => { setOpen(false); onPick(next); }} />
    </Popover>
  );
}
