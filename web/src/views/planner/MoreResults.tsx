import { useEffect, useLayoutEffect, useRef } from 'react';
import { PAGE_SIZE } from '../../api/client.ts';
import { plural } from '../../format/text.ts';
import { useSearch } from '../../state/context.ts';
import { loadMore } from '../../state/search.ts';
import { Button } from '../../ui/Button.tsx';
import styles from './search.module.css';

/** Cuánto antes del final se pide la página siguiente, para que casi nunca se alcance a esperar. */
const AHEAD = '800px';

/** Final de la lista: carga más al acercarse, y tiene un botón para el teclado y para reintentar (R177, D239). */
export function MoreResults() {
  const { status, results, total, next, more } = useSearch();
  const end = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const count = results.length;
  const waiting = status === 'ready' && next !== null && more === 'idle';
  useEffect(() => {
    if (!waiting) return;
    // Se vuelve a observar después de cada página: si el final sigue cerca, se pide otra.
    const observer = new IntersectionObserver((entries) => { if (entries.some(({ isIntersecting }) => isIntersecting)) void loadMore(); },
      { root: end.current!.closest('[data-scroller]'), rootMargin: AHEAD });
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, [waiting, count]);

  // Con el foco en el botón, las nuevas quedarían atrás de él: el foco pasa a la primera. Va antes de pintar, y el botón puede
  // haber desaparecido si ya no hay más, así que se anota al pulsarlo.
  const from = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (from.current === null || count <= from.current) return;
    const cards = end.current!.parentElement!.querySelectorAll<HTMLElement>('article button[aria-expanded]');
    cards[from.current]?.focus();
    from.current = null;
  }, [count]);

  if (!count) return null;
  return (
    // Se observa lo de afuera, que no se anima: mientras lo de adentro se desliza a su nuevo lugar todavía parece estar cerca, y se
    // pediría una página tras otra sin que nadie baje.
    <div ref={end}>
      <div className={styles.end} data-motion="box">
        {more === 'failed' && <p role="alert">No se pudieron cargar más materias.</p>}
        {next !== null && (
          <Button ref={button} aria-disabled={more === 'loading'} onClick={() => { from.current = count; void loadMore(); }}>
            {more === 'loading' ? 'Cargando más…' : more === 'failed' ? 'Reintentar' : 'Mostrar más'}
          </Button>
        )}
        {next === null && total > PAGE_SIZE && <p>Eso es todo: {plural(total, 'materia')}.</p>}
      </div>
    </div>
  );
}
