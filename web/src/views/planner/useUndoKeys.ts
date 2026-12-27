import { useEffect } from 'react';
import { goBack, goForward } from './run.ts';

/**
 * Ctrl+Z deshace y Ctrl+Shift+Z rehace, o con Cmd en un Mac. En un campo o en un formulario no: ahí deshacen lo que se
 * escribió. Tampoco con un diálogo abierto, porque el horario no se ve.
 */
export function useUndoKeys(): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if ((event.target as Element).closest('form, input, textarea, select') || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      void (event.shiftKey ? goForward() : goBack());
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
