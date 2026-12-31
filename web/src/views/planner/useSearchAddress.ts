import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { readSearch, writeSearch } from '../../format/search.ts';
import { joined } from '../../format/text.ts';
import { offer } from '../../state/offer.ts';
import { useStore } from '../../state/store.ts';
import { applySearch, filtersOf, placeCareer, search } from '../../state/search.ts';
import { stamp, visit } from '../../state/visit.ts';
import { toast } from '../../ui/Toast.tsx';

/**
 * Aplica la búsqueda que trae la dirección, al llegar y al usar Atrás, y después la carrera que se conoce (D234, D240).
 *
 * @param ready si ya están la oferta y la sesión: sin las listas no se puede entender la dirección.
 */
export function useSearchAddress(ready: boolean, userId: string | undefined): void {
  const { search: address, state } = useLocation();
  const { turn } = useStore(visit);
  const from = (state as Stamped)?.visit;
  const write = useWriteAddress();
  // Si la dirección trae una búsqueda, es esa: no se le agrega la carrera de quien la abre.
  const given = useRef(false);
  useEffect(() => {
    // Mientras se dibuja, la dirección pudo cambiar otra vez: solo cuenta la última. Y si es la que ya hay, no hay nada que aplicar.
    if (!ready || address !== window.location.search) return;
    // Un paso de otra visita trae la búsqueda de otra persona: se cambia por la de ahora (D250).
    if (from !== undefined && from !== stamp()) return write();
    if (address.slice(1) === written()) return write();
    const { search: filters, given: found, unknown } = readSearch(address, offer.get());
    given.current = found;
    if (found) applySearch(filters);
    if (unknown.length) toast(`El enlace traía filtros que no se reconocen y se ignoraron: ${joined(unknown)}.`, { problem: true });
    write();
  }, [ready, address, from, turn, write]);
  useEffect(() => {
    if (!ready) return;
    void placeCareer(given.current);
    given.current = false;
  }, [ready, userId, turn]);
}

/** Lo que se anota en cada paso del historial. Un enlace compartido llega sin nada. */
type Stamped = { visit?: string } | null;

/** Marca del paso actual. React Router guarda lo nuestro en `usr`. */
const stampOf = (): string | undefined => ((window.history.state as { usr?: Stamped } | null)?.usr)?.visit;

const written = (): string => writeSearch(filtersOf(search.get()), offer.get());

/**
 * Pone la búsqueda actual en la dirección. Reemplaza el paso del historial: si no, habría que pulsar Atrás una vez por cada
 * filtro para salir.
 */
export function useWriteAddress(): () => void {
  const navigate = useNavigate();
  const latest = useRef(navigate);
  useEffect(() => { latest.current = navigate; });
  return useCallback((): void => {
    // La de este momento, y no la del último dibujo. Si ya se va para otra vista, no hay nada que escribir.
    const { pathname, search: address } = window.location;
    const next = written();
    if (/^\/planificador(\/|$)/.test(pathname) && (address.slice(1) !== next || (next && stampOf() !== stamp()))) {
      void latest.current({ pathname, search: next }, { replace: true, state: { visit: stamp() } });
    }
  }, []);
}
