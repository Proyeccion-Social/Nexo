import { Check, TriangleAlert, X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import styles from './Toast.module.css';

interface Message {
  id: number;
  text: string;
  problem: boolean;
  action?: ToastAction;
}

/** Lo que se puede hacer desde el aviso, como «Deshacer». Al elegirlo, el aviso se cierra. */
interface ToastAction {
  label: string;
  run: () => void;
}

interface Snapshot {
  message: Message | null;
  /** Diálogos abiertos, el último encima. El aviso va dentro de él; si no, quedaría detrás. */
  hosts: HTMLElement[];
  /** Alto que ocupa el aviso al pie de la ventana, en píxeles; 0 si no hay o si va en un diálogo. */
  room: number;
}

let state: Snapshot = { message: null, hosts: [], room: 0 };
const listeners = new Set<() => void>();
function update(changes: Partial<Snapshot>): void {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const useToastState = () => useSyncExternalStore(subscribe, () => state);

/**
 * Alto que hay que dejarle al aviso, en píxeles. No va en una variable de la raíz: al cambiarla, el navegador recalcula el estilo de
 * toda la página, y justo cuando empieza el movimiento de lo que se acaba de hacer (R058).
 */
export const useToastRoom = (): number => useSyncExternalStore(subscribe, () => state.room);

/** Cuánto dura en pantalla un aviso, y cuánto uno que toma más tiempo: el de un problema o el que ofrece hacer algo. */
const NOTICE_MS = 4000;
const LONG_MS = 9000;

let lastId = 0;

/**
 * Muestra y anuncia el resultado de una acción. Reemplaza al aviso anterior. Un problema dura más en pantalla y
 * un lector de pantalla lo dice de inmediato. También dura más si trae `action`.
 */
export function toast(text: string, { problem = false, action }: { problem?: boolean; action?: ToastAction } = {}): void {
  update({ message: { id: ++lastId, text, problem, action } });
}

/** Retira el aviso si ofrece hacer algo, cuando eso ya no aplica a lo que se ve. */
export function dismissAction(): void {
  if (state.message?.action) update({ message: null });
}

/** Lleva los avisos al diálogo mientras está abierto y devuelve el texto para anunciarlo dentro. */
export function useToastHost(host: HTMLElement | null): string {
  const { message, hosts } = useToastState();
  useEffect(() => {
    if (!host) return;
    update({ hosts: [...state.hosts, host], message: null });
    return () => update({ hosts: state.hosts.filter((other) => other !== host) });
  }, [host]);
  return host && hosts.at(-1) === host ? message?.text ?? '' : '';
}

/** Anota cuánto alto ocupa el aviso, para que la columna del planificador le deje su lugar. */
function useRoom(viewport: RefObject<HTMLElement | null>, message: Message | null, covered: boolean): void {
  useLayoutEffect(() => {
    if (!message || covered) return;
    update({ room: viewport.current!.offsetHeight + 2 * EDGE });
    return () => update({ room: 0 });
  }, [viewport, message, covered]);
}
/** Espacio entre el aviso y el borde de la ventana, como en Toast.module.css. */
const EDGE = 16;

/** Va una sola vez, en la raíz de la aplicación. */
export function ToastRegion() {
  const { message, hosts } = useToastState();
  const viewport = useRef<HTMLOListElement>(null);
  useRoom(viewport, message, hosts.length > 0);
  return (
    <RadixToast.Provider label="Aviso" swipeDirection="down">
      {message && (
        <RadixToast.Root key={message.id} className={styles.toast} type={message.problem ? 'foreground' : 'background'}
          duration={message.problem || message.action ? LONG_MS : NOTICE_MS}
          onOpenChange={(open) => { if (!open && state.message?.id === message.id) update({ message: null }); }}>
          {message.problem ? <TriangleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
          <RadixToast.Description>{message.text}</RadixToast.Description>
          {message.action && (
            <RadixToast.Action className={styles.action} altText={message.action.label} onClick={message.action.run}>{message.action.label}</RadixToast.Action>
          )}
          <RadixToast.Close className={styles.close} aria-label="Cerrar aviso"><X size={16} /></RadixToast.Close>
        </RadixToast.Root>
      )}
      {createPortal(<RadixToast.Viewport ref={viewport} className={styles.viewport} label="Avisos ({hotkey})" />, hosts.at(-1) ?? document.body)}
    </RadixToast.Provider>
  );
}
