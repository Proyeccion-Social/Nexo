import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { toast } from './Toast.tsx';

/** Componente que se descarga aparte. */
export type Piece<Props extends object = object> = ComponentType<Props> & {
  /** Lo descarga sin mostrarlo. Lanza si no se pudo, y entonces se puede volver a intentar. */
  load: () => Promise<void>;
  /** Si ya se descargó: se dibuja de una vez, sin esperar. */
  ready: () => boolean;
};

/**
 * Separa un componente de la carga inicial (D245). A diferencia de `lazy` de React, una vez descargado se dibuja en el mismo
 * instante, y así un fundido no fotografía un hueco.
 *
 * @param waiting lo que se ve mientras llega.
 * @param failed qué hacer si no llega. Sin esto, el error sigue hasta quien lo dibuja.
 */
export function piece<Props extends object>(download: () => Promise<ComponentType<Props>>, { waiting = null, failed }: {
  waiting?: ReactNode; failed?: (props: Props) => void;
} = {}): Piece<Props> {
  let loaded: ComponentType<Props> | null = null;
  let pending: Promise<void> | null = null;
  const load = (): Promise<void> => pending ??= download().then((component) => { loaded = component; }, (error: unknown) => {
    pending = null;
    throw error;
  });
  function Downloaded(props: Props) {
    const [state, setState] = useState<{ error?: unknown }>({});
    useEffect(() => {
      if (loaded) return;
      let current = true;
      load().then(() => { if (current) setState({}); }, (error: unknown) => {
        if (!current) return;
        if (failed) failed(props);
        else setState({ error });
      });
      return () => { current = false; };
      // Se pide una sola vez, al ponerlo en la página.
    }, []);
    if (loaded) {
      const Component = loaded;
      return <Component {...props} />;
    }
    if (state.error) throw state.error;
    return waiting;
  }
  return Object.assign(Downloaded, { load, ready: () => loaded !== null });
}

/** Un diálogo aparte. Si no se puede descargar lo dice y lo da por cerrado, para que se pueda volver a abrir. */
export const dialogPiece = <Props extends { onClose: () => void }>(download: () => Promise<ComponentType<Props>>): Piece<Props> =>
  piece(download, {
    failed: ({ onClose }) => {
      toast('No se pudo abrir. Revisa tu conexión e inténtalo de nuevo.', { problem: true });
      onClose();
    },
  });
