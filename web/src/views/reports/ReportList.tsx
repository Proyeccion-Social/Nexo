import type { ReactNode } from 'react';
import type { usePages } from '../../state/usePages.ts';
import { Button } from '../../ui/Button.tsx';
import { FormError } from '../../ui/Field.tsx';
import { useLate } from '../../ui/useLate.ts';
import styles from './reports.module.css';

interface ReportListProps<T extends { id: number }> {
  pages: ReturnType<typeof usePages<T>>;
  /** Qué se dice cuando no hay ninguno. */
  empty: ReactNode;
  children: (item: T) => ReactNode;
}

/** Lista de reportes por páginas: total anunciado, error con reintento y «Ver más». */
export function ReportList<T extends { id: number }>({ pages, empty, children }: ReportListProps<T>) {
  const { status, error, total, items, nextCursor, more, retry } = pages;
  const loading = status === 'loading';
  const late = useLate(loading && items.length === 0);
  return (
    <div className={styles.list} aria-busy={loading}>
      <p className={status === 'ready' && total === 0 ? 'sr-only' : styles.muted} role="status">
        {late && 'Cargando…'}
        {items.length > 0 && `${items.length} de ${total} ${total === 1 ? 'reporte' : 'reportes'}`}
        {status === 'ready' && total === 0 && 'Sin reportes'}
      </p>
      {status === 'ready' && total === 0 && empty}
      {items.map(children)}
      <FormError message={error} />
      {status === 'failed' && items.length === 0 && <div><Button onClick={retry}>Reintentar</Button></div>}
      {nextCursor !== null && <div><Button aria-disabled={loading} onClick={more}>Ver más</Button></div>}
    </div>
  );
}
