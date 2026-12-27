import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';

let lastVisit: string | null = null;
/** Se quitó un encabezado que tenía el foco, por ejemplo el de «Cargando…»: lo recibe el que lo reemplaza. */
let handOver = false;

/**
 * Encabezado principal de una vista. Pone el título del documento y, al llegar desde otra vista, recibe
 * el foco. En la primera carga el foco se queda donde lo pone el navegador. Con `hidden` solo lo encuentra un lector de
 * pantalla, porque el nombre ya se ve en otra parte.
 */
export function Heading({ title, hidden, children = title }: { title: string; hidden?: boolean; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { key, pathname, search } = useLocation();
  const address = pathname + search;
  const last = useRef(address);
  useEffect(() => { document.title = `${title} · Nexo`; }, [title]);
  useEffect(() => {
    // Si la dirección cambió con este mismo encabezado puesto, no se llegó a otra vista: es el planificador con otro horario o
    // con otro filtro, y el foco se queda donde la persona lo tiene.
    const arrived = last.current === address;
    last.current = address;
    if (lastVisit !== null && lastVisit !== key && arrived) heading.current?.focus({ preventScroll: true });
    lastVisit = key;
  }, [key, address]);
  useLayoutEffect(() => {
    const element = heading.current!;
    if (handOver && document.activeElement === document.body) element.focus({ preventScroll: true });
    handOver = false;
    return () => { handOver = document.activeElement === element; };
  }, []);
  return <h1 ref={heading} tabIndex={-1} className={hidden ? 'sr-only' : undefined}>{children}</h1>;
}
