import { useSyncExternalStore } from 'react';

/** Si la ventana cumple una consulta CSS, al día aunque cambie de tamaño. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore((listener) => {
    const media = matchMedia(query);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, () => matchMedia(query).matches);
}
