import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/client.ts';
import type { CreditItem } from '../../api/types.ts';
import { parseCreditLines, parseCredits } from '../../format/credits.ts';
import { plural } from '../../format/text.ts';
import { offerImport } from '../../state/import.ts';
import { useStore } from '../../state/store.ts';
import { Button, TextButton } from '../../ui/Button.tsx';
import { Field, FormError, Input, Textarea } from '../../ui/Field.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useSubmit } from '../../ui/useSubmit.ts';
import styles from './admin.module.css';

/** Asignaturas sin créditos: el total y una primera parte de la lista. */
interface Missing {
  total: number;
  items: { internalCode: string; name: string }[];
}

/**
 * Registro de los créditos que faltan (R072), de una en una o en bloque. Solo existe mientras a alguna asignatura le falten: lo decide el
 * total sin texto, así que buscar algo que no está no la esconde (R189).
 */
export function Credits() {
  const { status } = useStore(offerImport);
  // Todas las que faltan. null mientras no se sabe.
  const [all, setAll] = useState<Missing | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Missing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = query.trim();
  const load = useCallback((): Promise<Missing | null> => api.admin.missingCredits('').then((missing) => {
    setAll(missing);
    setError(null);
    return missing;
  }, (problem: Error) => {
    setError(problem.message);
    return null;
  }), []);
  // Una carga terminada puede haber traído asignaturas nuevas.
  useEffect(() => { void load(); }, [load, status]);
  useEffect(() => {
    if (!text) return setFound(null);
    let current = true;
    const timer = setTimeout(() => {
      api.admin.missingCredits(text).then((missing) => { if (current) { setFound(missing); setError(null); } },
        (problem: Error) => { if (current) setError(problem.message); });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, all]);

  async function save(items: CreditItem[]): Promise<string[]> {
    const { updated, notFound } = await api.admin.setCredits(items);
    const absent = notFound.length > 0 ? `. No encontradas: ${notFound.slice(0, 5).join(', ')}` : '';
    const left = await load();
    const last = left?.total === 0;
    toast(`${plural(updated, 'asignatura actualizada', 'asignaturas actualizadas')}${absent}.${last ? ' Ya no falta ninguna.' : ''}`, { problem: notFound.length > 0 });
    // Con la última desaparece la sección, y con ella el botón que tenía el foco.
    if (last) document.querySelector('h1')?.focus({ preventScroll: true });
    // Si la fila guardada desaparece, el foco pasa al buscador.
    else requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('[aria-labelledby=sin-creditos] input[type=search]')?.focus();
    });
    return notFound;
  }
  if (!all ? !error : all.total === 0) return null;
  const missing = (text && found) || all;
  return (
    <section className={styles.section} aria-labelledby="sin-creditos">
      <h2 id="sin-creditos">Créditos por asignatura</h2>
      <p className={styles.muted}>
        Son asignaturas nuevas: llegaron en los horarios y no están en ningún plan de estudios, que es de donde salen los créditos.
        Mientras falten, el límite no se puede comprobar en ellas.
      </p>
      {!missing ? <p className={styles.failed} role="alert">{error} <TextButton onClick={() => { void load(); }}>Reintentar</TextButton></p> : (
        <div className={styles.columns}>
          <div className={styles.section}>
            <Field label="Buscar sin créditos">
              {(control) => <Input {...control} type="search" placeholder="Nombre o código" value={query} onChange={(event) => setQuery(event.target.value)} />}
            </Field>
            <FormError message={error} />
            <div>
              <p className={styles.muted} role="status">{plural(missing.total, 'asignatura')} sin créditos.{missing.total > missing.items.length && ` Se muestran ${missing.items.length}.`}</p>
              {missing.items.map((item) => <CreditRow key={item.internalCode} {...item} onSave={save} />)}
            </div>
          </div>
          <BulkForm onSave={save} />
        </div>
      )}
    </section>
  );
}

function CreditRow({ internalCode, name, onSave }: { internalCode: string; name: string; onSave: (items: CreditItem[]) => Promise<unknown> }) {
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

function BulkForm({ onSave }: { onSave: (items: CreditItem[]) => Promise<string[]> }) {
  const [text, setText] = useState('');
  const { submit, sending, error } = useSubmit(async () => {
    const items = parseCreditLines(text);
    if (!items) throw new Error('Cada línea debe ser «código,créditos» con créditos de 1 a 30.');
    const absent = await onSave(items);
    // Las que no se encontraron se quedan para corregirlas.
    setText(text.split('\n').filter((line) => absent.includes(line.split(/[,;]/)[0].trim())).join('\n'));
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
