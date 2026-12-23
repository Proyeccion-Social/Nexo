import { useState } from 'react';
import type { Block, NewBlock, SlotTime } from '../../api/types.ts';
import { BLOCK_COLOR } from '../../format/swatch.ts';
import { DAYS, hour, slotSpoken } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { ColorPicker } from '../../ui/ColorPicker.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field, FormError, Input, Select } from '../../ui/Field.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './schedule.module.css';

/** Bloque personal en un horario de solo lectura. */
export function BlockDetails({ block, onClose }: { block: Block; onClose: () => void }) {
  return <Dialog title={block.label} onClose={onClose}><p className={styles.small}>Bloque personal · {slotSpoken(block)}</p></Dialog>;
}

interface BlockDialogProps {
  /** Bloque que se edita, o la hora donde se crea uno nuevo. */
  block: Block | SlotTime;
  onClose: () => void;
  onSave: (values: NewBlock) => Promise<void>;
  /** Solo al editar: si falta, el diálogo es para crear. */
  onRemove?: () => void;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** Crear o editar un bloque personal. También es la forma de moverlo sin arrastrar. */
export function BlockDialog({ block, onClose, onSave, onRemove }: BlockDialogProps) {
  const [values, setValues] = useState<NewBlock>({
    label: '', color: BLOCK_COLOR, ...('id' in block && { label: block.label, color: block.color }),
    day: block.day, startHour: block.startHour, endHour: block.endHour,
  });
  const change = (changes: Partial<NewBlock>) => setValues({ ...values, ...changes });
  const { submit, sending, error } = useSubmit(async () => {
    if (values.startHour >= values.endHour) throw new Error('La hora de inicio debe ser menor que la de fin.');
    await onSave({ ...values, label: values.label.trim() });
  });
  return (
    <Dialog title={onRemove ? 'Editar bloque personal' : 'Nuevo bloque personal'} onClose={onClose}>
      <form className={styles.form} noValidate onSubmit={submit}>
        <Field label="Nombre">
          {(control) => <Input {...control} required maxLength={60} placeholder="Trabajo, estudio, transporte" autoComplete="off" data-autofocus
            value={values.label} onChange={(event) => change({ label: event.target.value })} />}
        </Field>
        <Field label="Día">
          {(control) => (
            <Select {...control} value={values.day} onChange={(event) => change({ day: Number(event.target.value) })}>
              {range(1, 7).map((day) => <option key={day} value={day}>{DAYS[day]}</option>)}
            </Select>
          )}
        </Field>
        <div className={styles.pair}>
          <Field label="Inicio">
            {(control) => (
              <Select {...control} value={values.startHour} onChange={(event) => change({ startHour: Number(event.target.value) })}>
                {range(0, 23).map((value) => <option key={value} value={value}>{hour(value)}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Fin">
            {(control) => (
              <Select {...control} value={values.endHour} onChange={(event) => change({ endHour: Number(event.target.value) })}>
                {range(1, 24).map((value) => <option key={value} value={value}>{hour(value)}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <div>
          <span className={styles.label}>Color</span>
          <ColorPicker color={values.color} onPick={(color) => change({ color })} />
        </div>
        <FormError message={error} />
        <div className={styles.buttons}>
          <Button type="submit" variant="primary" aria-disabled={sending}>{onRemove ? 'Guardar' : 'Agregar'}</Button>
          {onRemove && <Button variant="danger" onClick={onRemove}>Eliminar</Button>}
        </div>
      </form>
    </Dialog>
  );
}
