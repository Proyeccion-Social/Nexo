import { useEffect, type FocusEvent, type PointerEvent } from 'react';
import type { Group, Subject } from '../../api/types.ts';
import { usePlanning } from './planning.ts';

/** Eventos que muestran la vista previa con el cursor o con el foco del teclado. Con toque no hay vista previa. */
export function usePreview(subject: Subject) {
  const { showPreview, hidePreview } = usePlanning();
  // Si la lista desaparece bajo el cursor, el navegador no avisa que salió.
  useEffect(() => hidePreview, [hidePreview]);
  return (group: Group, blocked: boolean) => ({
    onPointerEnter: ({ pointerType }: PointerEvent) => { if (pointerType !== 'touch') showPreview(subject, group, blocked); },
    onPointerLeave: hidePreview,
    onFocus: ({ target }: FocusEvent) => { if (target.matches(':focus-visible')) showPreview(subject, group, blocked); },
    onBlur: hidePreview,
  });
}
