import { useEffect, useRef, useState } from 'react';
import type { Page } from '../api/types.ts';

interface Pages<T> {
  /** `loading` también al volver a pedir la lista: lo que había sigue en `items`. */
  status: 'loading' | 'ready' | 'failed';
  error: string | null;
  total: number;
  items: T[];
  nextCursor: number | null;
}

const EMPTY = { status: 'loading' as const, error: null, total: 0, items: [], nextCursor: null };

/**
 * Lista que se carga por páginas. Vuelve a empezar cuando cambia `key`, que resume de qué depende: la persona,
 * los filtros. Una respuesta que llega después de volver a empezar se descarta.
 */
export function usePages<T extends { id: number }>(key: string, fetchPage: (cursor: number | null) => Promise<Page<T>>) {
  const [pages, setPages] = useState<Pages<T>>(EMPTY);
  const run = useRef(0);

  function load(cursor: number | null): void {
    const current = ++run.current;
    setPages((old) => ({ ...old, status: 'loading', error: null }));
    fetchPage(cursor).then(({ total, items, nextCursor }) => {
      if (current !== run.current) return;
      setPages((old) => ({ status: 'ready', error: null, total, nextCursor, items: cursor === null ? items : [...old.items, ...items] }));
    }, (problem: Error) => {
      if (current !== run.current) return;
      // Sin la primera página, lo que había era de otra consulta.
      setPages((old) => ({ ...(cursor === null ? EMPTY : old), status: 'failed', error: problem.message }));
    });
  }

  useEffect(() => {
    load(null);
    return () => { run.current++; };
  }, [key]);

  return {
    ...pages,
    more: () => { if (pages.status !== 'loading' && pages.nextCursor !== null) load(pages.nextCursor); },
    retry: () => load(null),
    /** Cambia un elemento en su sitio. */
    replace: (item: T) => setPages((old) => ({ ...old, items: old.items.map((other) => (other.id === item.id ? item : other)) })),
  };
}
