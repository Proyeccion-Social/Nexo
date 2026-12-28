import { flushSync } from 'react-dom';
import { atOnce, still } from './motion.ts';

/** Nombre de la foto de lo anterior. base.css dice cómo se va. */
const PHOTO = 'anterior';

/**
 * Aplica un cambio de vista o de horario con un fundido (R058, D244). El navegador fotografía solo el contenido de antes y la foto
 * se desvanece encima de lo nuevo, que ya está en la página: por eso recibe los clics desde el comienzo, y la cabecera no se
 * anima. Sin `startViewTransition`, o si se pide menos movimiento, el cambio se aplica de una vez.
 *
 * @returns cuando el cambio ya está en la página, sin esperar al fundido.
 */
export function crossfade(change: () => void): Promise<void> {
  const view = document.querySelector<HTMLElement>('main');
  if (!('startViewTransition' in document) || !view || still()) {
    change();
    return Promise.resolve();
  }
  const root = document.documentElement;
  const { top } = view.getBoundingClientRect();
  // Con barras que no ocupan espacio, como las de un iPhone, WebKit se cierra si después de un fundido la barra aparece: porque la
  // página crece o porque se cierra un diálogo. Se deja puesta desde el primero; donde sí ocupa espacio no hace falta, y correría
  // la página.
  root.classList.add('bar');
  if (innerWidth > root.clientWidth) root.classList.remove('bar');
  view.style.viewTransitionName = PHOTO;
  // Sin fondo, los dos textos se verían montados.
  view.style.background = 'var(--background)';
  const transition = document.startViewTransition(() => {
    view.style.viewTransitionName = '';
    view.style.background = '';
    atOnce(() => flushSync(change));
    // Si se había bajado, la foto llega más arriba que el contenido nuevo: ahí taparía la cabecera.
    root.style.setProperty('--photo-cut', `${Math.max(0, view.getBoundingClientRect().top - top)}px`);
  });
  // El navegador la cancela si empieza otra o si la ventana no se ve. El cambio se aplica igual.
  transition.ready.catch(() => {});
  return transition.updateCallbackDone;
}
