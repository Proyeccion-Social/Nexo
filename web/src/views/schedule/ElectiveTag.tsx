import { Tag } from 'lucide-react';
import type { ElectiveType } from '../../api/types.ts';
import { electiveText } from '../../format/text.ts';
import { Chip } from '../../ui/Chip.tsx';

/** Tipo de asignatura con icono y texto, para no depender del color. Las obligatorias no llevan nada. */
export function ElectiveTag({ type }: { type: ElectiveType | null }) {
  const text = electiveText(type);
  return text && <Chip tone="plain"><Tag size={16} aria-hidden="true" />{text}</Chip>;
}
