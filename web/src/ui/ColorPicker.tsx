import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { currentColor, fromHsv, PALETTE, toHsv, type Hsv, type UsedColors } from '../format/swatch.ts';
import { Button } from './Button.tsx';
import { classes } from './classes.ts';
import styles from './ColorPicker.module.css';
import { paint } from './paint.ts';
import { Popover } from './Popover.tsx';

interface ColorPickerProps {
  color: string;
  /** De quién es el color. Que él mismo lo use no cuenta como repetido. */
  name?: string;
  used?: UsedColors;
  /** Muestra un color sin aplicarlo; null vuelve al que tiene. */
  onTry?: (color: string | null) => void;
  /** La persona se decidió por este. */
  onPick: (color: string) => void;
  /** Se llama al cancelar el selector propio, que ya quitó el color en prueba. */
  onCancel?: () => void;
}

const NOBODY: UsedColors = new Map();

/** Colores de la paleta y «Otro color», que abre un selector de tono e intensidad. */
export function ColorPicker({ color, name, used = NOBODY, onTry, onPick, onCancel }: ColorPickerProps) {
  const usersOf = (option: string) => used.get(option)?.filter((user) => user !== name) ?? [];
  const current = currentColor(color);
  const [custom, setCustom] = useState<Hsv | null>(null);
  // Con el selector propio abierto manda lo que se elige en él, no el color por el que pase el cursor.
  const show = (next: string | null) => { if (!custom) onTry?.(next); };

  function adjust(next: Hsv): void {
    setCustom(next);
    onTry?.(fromHsv(next));
  }
  function cancel(): void {
    setCustom(null);
    onTry?.(null);
    onCancel?.();
  }
  return (
    <div className={styles.picker}>
      <div className={styles.colors} role="group" aria-label="Color">
        {PALETTE.map((option) => {
          const [user] = usersOf(option.color);
          const label = user ? `${option.name}, ya lo usa ${user}` : option.name;
          return (
            <button key={option.color} type="button" aria-label={label} title={label} aria-pressed={option.color === current}
              className={classes(styles.swatch, styles.choice, user !== undefined && styles.used)} style={paint(option.color)}
              onPointerEnter={() => show(option.color)} onPointerLeave={() => show(null)}
              onFocus={({ target }) => { if (target.matches(':focus-visible')) show(option.color); }} onBlur={() => show(null)}
              onClick={() => onPick(option.color)} />
          );
        })}
        <Button className={styles.other} aria-expanded={custom !== null} onClick={() => (custom ? cancel() : adjust(toHsv(current)))}>Otro color</Button>
      </div>
      {PALETTE.some((option) => usersOf(option.color).length > 0) && <p className={styles.hint}>Con punto: ya está en uso.</p>}
      {custom && (
        <div className={styles.custom}>
          <Shade value={custom} onChange={adjust} />
          <input className={styles.hue} type="range" min={0} max={359} aria-label="Tono" value={Math.round(custom.hue) % 360}
            onChange={(event) => adjust({ ...custom, hue: Number(event.target.value) })} />
          <div className={styles.compare}>
            <span><ColorDot color={current} />Antes</span>
            <span><ColorDot color={fromHsv(custom)} />Nuevo</span>
          </div>
          <div className={styles.confirm}>
            <Button variant="quiet" onClick={cancel}>Cancelar</Button>
            <Button variant="primary" onClick={() => onPick(fromHsv(custom))}>Usar este color</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Cuánto cambia la intensidad con cada flecha: a la derecha, más viva; hacia arriba, más clara. */
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] };
const within = (value: number): number => Math.min(1, Math.max(0, value));

/** Área donde se elige qué tan vivo y qué tan claro es un tono, con el cursor o con las flechas. */
function Shade({ value, onChange }: { value: Hsv; onChange: (value: Hsv) => void }) {
  const hintId = useId();
  const { hue, saturation, brightness } = value;
  const shades = `${Math.round(saturation * 100)} % de viveza y ${Math.round(brightness * 100)} % de claridad`;
  function drag({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): void {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    onChange({ hue, saturation: within((clientX - left) / width), brightness: 1 - within((clientY - top) / height) });
  }
  function onKeyDown(event: KeyboardEvent): void {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    onChange({ hue, saturation: within(saturation + step[0]), brightness: within(brightness + step[1]) });
  }
  return (
    <>
      <span id={hintId} hidden>Usa las flechas: a los lados cambia la viveza, y arriba y abajo la claridad.</span>
      <div className={styles.shade} style={{ '--hue': hue } as CSSProperties} tabIndex={0} role="slider" aria-label="Intensidad" aria-describedby={hintId}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(saturation * 100)} aria-valuetext={shades} onKeyDown={onKeyDown}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); drag(event); }}
        onPointerMove={(event) => { if (event.buttons) drag(event); }}>
        <i style={{ left: `${saturation * 100}%`, top: `${(1 - brightness) * 100}%` }} />
      </div>
    </>
  );
}

/** Muestra de color sin acción. */
export function ColorDot({ color }: { color: string }) {
  return <span className={styles.swatch} style={paint(color)} />;
}

interface ColorButtonProps extends ColorPickerProps {
  name: string;
}

/**
 * Muestra del color de una materia o de un bloque, que al pulsarla deja cambiarlo. Si se cierra sin elegir, avisa con
 * `onTry(null)` para quitar el color en prueba.
 */
export function ColorButton({ name, color, used, onTry, onPick }: ColorButtonProps) {
  const [open, setOpen] = useState(false);
  const picked = useRef(false);
  function change(next: boolean): void {
    setOpen(next);
    if (next) picked.current = false;
    else if (!picked.current) onTry?.(null);
  }
  return (
    <Popover label={`Color de ${name}`} open={open} onOpenChange={change}
      trigger={<button type="button" className={classes(styles.swatch, styles.button)} style={paint(color)} aria-label={`Cambiar color de ${name}`} />}>
      <ColorPicker color={color} name={name} used={used} onCancel={() => change(false)}
        onTry={(next) => { if (!picked.current) onTry?.(next); }}
        onPick={(next) => { picked.current = true; change(false); onPick(next); }} />
    </Popover>
  );
}
