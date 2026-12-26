import type { CSSProperties } from 'react';
import { swatch } from '../format/swatch.ts';

/**
 * Colores de una materia o un bloque, como variables para el CSS. Cada una lleva los dos modos, y vale la del modo de
 * la zona donde se use, igual que los roles de `tokens.css`.
 */
export function paint(color: string): CSSProperties {
  const { light, dark } = swatch(color);
  return {
    '--item-background': `light-dark(${light.background}, ${dark.background})`,
    '--item-edge': `light-dark(${light.edge}, ${dark.edge})`,
    '--item-text': `light-dark(${light.text}, ${dark.text})`,
  } as CSSProperties;
}
