import { useCallback, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';
import { usePlanner } from '../../state/context.ts';
import { editable, openSchedule } from '../../state/planner.ts';
import { stamp } from '../../state/visit.ts';
import { crossfade } from '../../ui/crossfade.ts';
import { toast } from '../../ui/Toast.tsx';

/** Horario que pide la dirección: `/planificador/12`. undefined si no pide ninguno o si lo que dice no es un número. */
export function useWantedSchedule(): number | undefined {
  const { id } = useParams();
  return id !== undefined && /^\d+$/.test(id) ? Number(id) : undefined;
}

/**
 * Mantiene iguales la dirección y el horario abierto (D234). Un cambio de dirección, también con Atrás, abre ese horario; y
 * cuando se crea, se duplica o se elimina uno, la dirección pasa a ser la del que quedó abierto. Con un horario que no existe o
 * que es de otra persona, vuelve a la del propio sin decir nada de aquel.
 *
 * @param opened si ya se abrió el primero. Antes no hay nada que comparar.
 * @returns abre un horario de la cuenta y agrega un paso al historial del navegador.
 */
export function useAddress(opened: boolean): (id: number) => void {
  const { id } = useParams();
  const navigate = useNavigate();
  const { schedule, saved } = usePlanner();
  const open = schedule?.id;
  const before = useRef(open);
  /** El que pidió la dirección, mientras llega. */
  const asked = useRef<number | null>(null);

  // La búsqueda se conserva. Se lee en el momento: pudo cambiar desde el último dibujo.
  const go = (to: number | null, replace: boolean): void => {
    void navigate({ pathname: to === null ? '/planificador' : `/planificador/${to}`, search: window.location.search }, { replace, state: { visit: stamp() } });
  };

  useEffect(() => {
    const previous = before.current;
    before.current = open;
    if (!opened) return;
    const same = String(open) === (id ?? '');
    if (previous !== open) {
      if (asked.current !== null) {
        // Se abrió por la dirección. Si entre tanto se pidió otro, falta ese.
        if (asked.current === open) asked.current = null;
      } else if (typeof open !== 'number') {
        if (id !== undefined) go(null, true);
      } else if (typeof previous === 'number' && saved.some((one) => one.id === previous)) {
        // Se creó o se duplicó: Atrás vuelve al de antes, aunque su dirección no lo dijera.
        if (id === undefined) go(previous, true);
        go(open, false);
      } else if (id !== undefined && !same) go(open, true);
      return;
    }
    if (id === undefined || (same && asked.current === null)) return;
    const target = editable({ saved } as Parameters<typeof editable>[0]).find((one) => String(one.id) === id);
    if (!target) {
      go(typeof open === 'number' ? open : null, true);
      return;
    }
    asked.current = target.id;
    const done = (): void => { if (asked.current === target.id) asked.current = null; };
    openSchedule(target.id, crossfade).then(done, (error: Error) => {
      done();
      toast(error.message, { problem: true });
      go(typeof open === 'number' ? open : null, true);
    });
  }, [open, opened, id]);

  const latest = useRef(go);
  useEffect(() => { latest.current = go; });
  return useCallback((to: number): void => {
    // Sin número en la dirección, Atrás volvería al último usado, que ya sería el nuevo.
    if (id === undefined && typeof open === 'number') latest.current(open, true);
    latest.current(to, false);
  }, [id, open]);
}
