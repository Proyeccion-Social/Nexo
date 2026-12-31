import type { Conflict } from '../../api/types.ts';
import { crossings } from '../../format/crossings.ts';
import { BLOCK_COLOR } from '../../format/swatch.ts';
import { usePlanner } from '../../state/context.ts';
import { ColorDot } from '../../ui/ColorPicker.tsx';
import styles from './cards.module.css';

/** Con qué se cruza un grupo, un renglón por cada materia o bloque del horario (R036). `id` es para describir con él un botón. */
export function Crossings({ id, conflicts, groupId }: { id?: string; conflicts: Conflict[]; groupId: number }) {
  const { schedule } = usePlanner();
  if (!schedule) return null;
  return (
    <div id={id}>
      <span className="sr-only">Se cruza con:</span>
      {/* Sin viñetas, Safari deja de anunciarla como lista si no se le dice. */}
      <ul className={styles.crossings} role="list">
        {crossings(conflicts, groupId, schedule).map(({ key, name, color, when }) => (
          <li key={key}><ColorDot color={color ?? BLOCK_COLOR} /><span><b>{name}</b> · {when}</span></li>
        ))}
      </ul>
    </div>
  );
}
