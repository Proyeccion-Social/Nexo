import { X } from 'lucide-react';
import { useState } from 'react';
import { SGA } from '../../format/sga.ts';
import { IconButton } from '../../ui/Button.tsx';
import styles from './frame.module.css';

const NOTICE_KEY = 'nexo.notice';

/** Franja de aviso. Se cierra una vez por navegador; el mismo aviso sigue en el pie (R059). */
export function Notice() {
  const [open, setOpen] = useState(() => localStorage.getItem(NOTICE_KEY) !== 'closed');
  if (!open) return null;
  return (
    <aside className={styles.notice} aria-label="Aviso">
      <p>Nexo es una herramienta estudiantil, no un sistema oficial. Confirma siempre en el {SGA}.</p>
      <IconButton label="Cerrar aviso" onClick={() => {
        localStorage.setItem(NOTICE_KEY, 'closed');
        setOpen(false);
        document.getElementById('contenido')?.focus({ preventScroll: true });
      }}><X size={18} /></IconButton>
    </aside>
  );
}
