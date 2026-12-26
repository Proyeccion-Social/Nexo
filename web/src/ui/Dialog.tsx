import { X } from 'lucide-react';
import { useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { IconButton } from './Button.tsx';
import { classes } from './classes.ts';
import styles from './Dialog.module.css';
import { LayerContext } from './layer.ts';
import { dismiss } from './motion.ts';
import { useToastHost } from './Toast.tsx';

interface DialogProps {
  title: string;
  /** Hoja lateral, o inferior en el celular. */
  sheet?: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Diálogo modal nativo: el navegador contiene el foco y cierra con Escape. Se monta para abrirlo y se
 * desmonta para cerrarlo. El foco va a `data-autofocus` y al cerrar vuelve a donde estaba, sin esperar a que termine de salir.
 */
export function Dialog({ title, sheet = false, onClose, footer, children }: DialogProps) {
  const titleId = useId();
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const announcement = useToastHost(dialog);

  useLayoutEffect(() => {
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    // Lo de atrás no se desplaza. Si había una barra se le deja su espacio, para que la página no se corra.
    const { classList, clientWidth } = document.documentElement;
    classList.toggle('gutter', innerWidth > clientWidth);
    classList.add('locked');
    return () => {
      dismiss(dialog, sheet);
      dialog.close();
      if (!document.querySelector('dialog[open]')) classList.remove('locked', 'gutter');
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [dialog, sheet]);

  // `onCancel` atiende Escape sin dejar que el navegador cierre por su cuenta: quien abrió el diálogo decide.
  // Pero si se insiste con Escape, Chrome lo cierra de todas formas, y de eso se entera `onClose`.
  return (
    <dialog ref={setDialog} className={classes(styles.dialog, sheet && styles.sheet)} aria-labelledby={titleId}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClose={() => { if (dialog?.isConnected && !dialog.open) onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.head}>
        <h2 id={titleId}>{title}</h2>
        <IconButton label="Cerrar" onClick={onClose}><X size={18} /></IconButton>
      </div>
      <div className={styles.body} data-scroller>
        <LayerContext value={dialog}>{children}</LayerContext>
      </div>
      {footer && <div className={styles.foot}>{footer}</div>}
      <p className="sr-only" role="status">{announcement}</p>
    </dialog>
  );
}
