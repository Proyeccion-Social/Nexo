import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';

let lastVisit: string | null = null;
/** Se quitó un encabezado que tenía el foco, por ejemplo el de «Cargando…»: lo recibe el que lo reemplaza. */
let handOver = false;

/**
 * Encabezado principal de una vista. Pone el título del documento y, al llegar desde otra vista, recibe
 * el foco. En la primera carga el foco se queda donde lo pone el navegador.
 */
export function Heading({ title, children = title }: { title: string; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();
  useEffect(() => { document.title = `${title} · Nexo`; }, [title]);
  useEffect(() => {
    if (lastVisit !== null && lastVisit !== key) heading.current?.focus({ preventScroll: true });
    lastVisit = key;
  }, [key]);
  useLayoutEffect(() => {
    const element = heading.current!;
    if (handOver && document.activeElement === document.body) element.focus({ preventScroll: true });
    handOver = false;
    return () => { handOver = document.activeElement === element; };
  }, []);
  return <h1 ref={heading} tabIndex={-1}>{children}</h1>;
}
