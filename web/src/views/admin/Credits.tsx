import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client.ts';
import type { CreditItem } from '../../api/types.ts';
import { parseCreditLines, parseCredits } from '../../format/credits.ts';
import { plural } from '../../format/text.ts';
import { Button } from '../../ui/Button.tsx';
import { Field, FormError, Input, Textarea } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Asignaturas sin créditos: el total y una primera parte de la lista. */
interface Missing {
  total: number;
  items: { internalCode: string; name: string }[];
}

/** Registro de los créditos que los PDF no traen (R072), de una en una o en bloque. */
export function Credits() {
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState<Missing | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Aumenta al guardar, para pedir otra vez la lista.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      setError(null);
      api.admin.missingCredits(query.trim()).then((result) => { if (current) setMissing(result); },
        (problem: Error) => { if (current) setError(problem.message); });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, version]);

  async function save(items: CreditItem[]): Promise<void> {
    const { updated, notFound } = await api.admin.setCredits(items);
    const absent = notFound.length > 0 ? `. No encontradas: ${notFound.slice(0, 5).join(', ')}` : '';
    toast(`${plural(updated, 'asignatura actualizada', 'asignaturas actualizadas')}${absent}.`, { problem: notFound.length > 0 });
    setVersion((value) => value + 1);
  }
  return (
    <section className={styles.section}>
      <h2>Créditos por asignatura</h2>
      <p className={styles.muted}>Los PDF de horarios no traen créditos. Mientras falten, el límite no se puede comprobar en esas asignaturas.</p>
      <div className={styles.columns}>
        <div className={styles.section}>
          <Field label="Buscar sin créditos">
            {(control) => <Input {...control} type="search" placeholder="Nombre o código" value={query} onChange={(event) => setQuery(event.target.value)} />}
          </Field>
          <FormError message={error} />
          {missing && (
            <div>
              <p className={styles.muted} role="status">{plural(missing.total, 'asignatura')} sin créditos. Se muestran hasta 30.</p>
              {missing.items.map((item) => <CreditRow key={item.internalCode} {...item} onSave={save} />)}
            </div>
          )}
        </div>
        <BulkForm onSave={save} />
      </div>
    </section>
  );
}

function CreditRow({ internalCode, name, onSave }: { internalCode: string; name: string; onSave: (items: CreditItem[]) => Promise<void> }) {
  const [value, setValue] = useState('');
  function submit(event: FormEvent): void {
    event.preventDefault();
    const credits = parseCredits(value);
    const saved = credits === null ? Promise.reject(new Error('Escribe un número de 1 a 30.')) : onSave([{ internalCode, credits }]);
    saved.catch((problem: Error) => toast(problem.message, { problem: true }));
  }
  return (
    <form className={styles.credit} noValidate onSubmit={submit}>
      <span><b>{name}</b>Cód. {internalCode}</span>
      <Input type="number" min={1} max={30} aria-label={`Créditos de ${name}`} value={value} onChange={(event) => setValue(event.target.value)} />
      <Button type="submit" aria-label={`Guardar créditos de ${name}`}>Guardar</Button>
    </form>
  );
}

function BulkForm({ onSave }: { onSave: (items: CreditItem[]) => Promise<void> }) {
  const [text, setText] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    const items = parseCreditLines(text);
    if (!items) throw new Error('Cada línea debe ser «código,créditos» con créditos de 1 a 30.');
    await onSave(items);
    setText('');
  });
  return (
    <form className={styles.section} noValidate onSubmit={submit}>
      <Field label="En bloque" hint="Una asignatura por línea: código,créditos.">
        {(control) => <Textarea {...control} rows={5} placeholder={'8236,2\n8240,3'} value={text} onChange={(event) => setText(event.target.value)} />}
      </Field>
      <FormError message={error} />
      <div><Button type="submit" aria-disabled={sending}>Guardar en bloque</Button></div>
    </form>
  );
}
