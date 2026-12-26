import { planInFileName, planName } from '../../format/plans.ts';
import { useStore } from '../../state/store.ts';
import { offer } from '../../state/offer.ts';
import { Button } from '../../ui/Button.tsx';
import { Combobox } from '../../ui/Combobox.tsx';
import { Field, Input } from '../../ui/Field.tsx';
import styles from './admin.module.css';

/** Archivo elegido, con la carrera y el número que se escriben si su nombre no los dice. */
export interface PlanFile {
  file: File;
  planCode: string;
  number: string;
}

interface PlanFilesProps {
  files: PlanFile[];
  onChange: (name: string, changes: Partial<Omit<PlanFile, 'file'>>) => void;
  onRemove: (name: string) => void;
}

/** Los archivos elegidos y a qué plan va cada uno. */
export function PlanFiles({ files, onChange, onRemove }: PlanFilesProps) {
  const { plans } = useStore(offer);
  const careers = plans.filter(({ number }) => number === null);
  const options = careers.map((career) => ({ value: career.code, text: planName(career), group: career.faculty }));
  return (
    <ul className={styles.files} aria-label="Archivos elegidos">
      {files.map(({ file, planCode, number }) => {
        const named = planInFileName(file.name);
        return (
          <li key={file.name}>
            <div className={styles.file}>
              <span>
                <b>{file.name}</b>
                <span className={styles.muted}>{named
                  ? planName({ ...named, name: careers.find(({ code }) => code === named.code)?.name ?? 'Carrera que no está en Nexo' })
                  : 'El nombre no dice de qué plan es: complétalo aquí.'}</span>
              </span>
              <Button onClick={() => onRemove(file.name)} aria-label={`Quitar ${file.name}`}>Quitar</Button>
            </div>
            {!named && (
              <div className={styles.target} role="group" aria-label={`Plan de ${file.name}`}>
                <Field label="Carrera">
                  {({ id }) => <Combobox id={id} options={options} value={planCode} onChange={(code) => onChange(file.name, { planCode: code })} />}
                </Field>
                <Field label="Número del plan" hint="Por ejemplo, 335.">
                  {(control) => <Input {...control} inputMode="numeric" autoComplete="off" maxLength={9} value={number}
                    onChange={(event) => onChange(file.name, { number: event.target.value.trim() })} />}
                </Field>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
