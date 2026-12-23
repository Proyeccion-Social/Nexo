import type { CSSProperties } from 'react';
import { swatch } from '../format/swatch.ts';

/** Variables con los colores de cada modo; el CSS elige, y la impresión usa siempre los claros. */
export function paint(color: string): CSSProperties {
  const { light, dark } = swatch(color);
  return {
    '--light-background': light.background, '--light-edge': light.edge, '--light-text': light.text,
    '--dark-background': dark.background, '--dark-edge': dark.edge, '--dark-text': dark.text,
  } as CSSProperties;
}
