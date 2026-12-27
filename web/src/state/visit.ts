import { createStore } from './store.ts';

const VISIT_KEY = 'nexo.visit';
/** Veces que esta pestaña se limpió sola. Se guarda en ella para que también valga al recargar. */
const TURN_KEY = 'nexo.visitTurn';

/** Por qué terminó una sesión: la persona salió o eliminó la cuenta, o el servidor dejó de aceptarla. */
export type Ending = 'closed' | 'expired';

const saved = (): string => localStorage.getItem(VISIT_KEY) ?? '';
/** La visita que conoce esta pestaña. La guardada puede ser otra, si una sesión terminó en otra pestaña y esta no se enteró. */
let known = saved();

/**
 * Separa lo que hizo una persona de lo que hace la siguiente en el mismo navegador (D250). `turn` aumenta en esta pestaña cada vez que
 * hay que olvidar lo anterior: la búsqueda, la carrera, las materias abiertas y los pasos del historial.
 */
export const visit = createStore<{ turn: number }>({ turn: Number(sessionStorage.getItem(TURN_KEY) ?? 0) });

/** Marca de un paso del historial del navegador. Uno con otra marca es de una visita anterior. */
export const stamp = (): string => `${known}.${visit.get().turn}`;

/** En otra pestaña ya terminó la sesión que esta conocía, y puede haber una nueva que no se debe tocar. */
export const movedOn = (): boolean => saved() !== known;

/** La cookie es de la misma persona que usa esta pestaña: la sesión de ahora es también la suya. */
export function catchUp(): void {
  known = saved();
}

/** Olvida lo de esta pestaña y nada más: las otras siguen igual. */
export function forgetHere(): void {
  known = saved();
  const turn = visit.get().turn + 1;
  sessionStorage.setItem(TURN_KEY, String(turn));
  visit.set({ turn });
}

/** Deja dicho en el navegador que la visita terminó: las demás pestañas se enteran por `watchVisits`. En esta falta `forgetHere`. */
export function endVisit(ending: Ending): void {
  localStorage.setItem(VISIT_KEY, `${Math.random()}:${ending}`);
}

/**
 * Avisa cuando la visita termina en otra pestaña. Una que el navegador tenía detenida no recibe el evento: por eso se mira también
 * al volver a ella.
 */
export function watchVisits(onEnded: (ending: Ending) => void): void {
  const check = (): void => { if (movedOn()) onEnded(saved().endsWith(':expired') ? 'expired' : 'closed'); };
  addEventListener('storage', check);
  addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
}
