import { Check, TriangleAlert, X } from 'lucide-react';
import { Toast as RadixToast } from 'radix-ui';
import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import styles from './Toast.module.css';

interface Message {
  id: number;
  text: string;
  problem: boolean;
}

interface Snapshot {
  message: Message | null;
  /** Diálogos abiertos, el último encima. El aviso va dentro de él; si no, quedaría detrás. */
  hosts: HTMLElement[];
}

let state: Snapshot = { message: null, hosts: [] };
const listeners = new Set<() => void>();
function update(changes: Partial<Snapshot>): void {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}
const useToastState = () => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}, () => state);

let lastId = 0;

/**
 * Muestra y anuncia el resultado de una acción. Reemplaza al aviso anterior. Un problema dura más en pantalla y
 * un lector de pantalla lo dice de inmediato.
 */
export function toast(text: string, { problem = false } = {}): void {
  update({ message: { id: ++lastId, text, problem } });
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

/** Va una sola vez, en la raíz de la aplicación. */
export function ToastRegion() {
  const { message, hosts } = useToastState();
  return (
    <RadixToast.Provider label="Aviso" swipeDirection="down">
      {message && (
        <RadixToast.Root key={message.id} className={styles.toast} type={message.problem ? 'foreground' : 'background'}
          duration={message.problem ? 9000 : 4000}
          onOpenChange={(open) => { if (!open && state.message?.id === message.id) update({ message: null }); }}>
          {message.problem ? <TriangleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
          <RadixToast.Description>{message.text}</RadixToast.Description>
          <RadixToast.Close className={styles.close} aria-label="Cerrar aviso"><X size={16} /></RadixToast.Close>
        </RadixToast.Root>
      )}
      {createPortal(<RadixToast.Viewport className={styles.viewport} label="Avisos ({hotkey})" />, hosts.at(-1) ?? document.body)}
    </RadixToast.Provider>
  );
}
