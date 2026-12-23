import { useSyncExternalStore } from 'react';

/**
 * Valor compartido que vive fuera de React: lo cambian funciones normales y lo leen las vistas con `useStore`.
 */
export interface Store<T> {
  get(): T;
  /** Reemplaza solo los campos que recibe y avisa de inmediato. */
  set(changes: Partial<T>): void;
  /** Devuelve la función que cancela la suscripción. */
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(changes) {
      value = { ...value, ...changes };
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** Valor actual; el componente se vuelve a dibujar cuando cambia. */
export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
