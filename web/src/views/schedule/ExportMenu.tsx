import { Download, FileText, Image, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Schedule } from '../../api/types.ts';
import { useTheme } from '../../state/context.ts';
import { Button } from '../../ui/Button.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import type { ImageType } from './image.ts';
import { print, usePrinting } from './print.ts';
import { dialogPiece, piece } from '../../ui/piece.tsx';

const PrintDialog = dialogPiece(() => import('./PrintDialog.tsx').then((module) => module.PrintDialog));
const PrintSheet = piece(() => import('./PrintSheet.tsx').then((module) => module.PrintSheet));
/** Si la descarga falla, lo que se ve es el motivo del navegador, en inglés. */
const OFFLINE = 'No se pudo descargar lo que hace falta. Revisa tu conexión e inténtalo de nuevo.';
/** Cuánto se espera para traer la hoja impresa sin quitarle red a lo que se está viendo, en milisegundos. */
const SHEET_MS = 2000;

/**
 * Exportar e imprimir (HOR-04). La imagen y el PDF salen en el modo que se está usando; al imprimir en papel se pregunta. El
 * PDF lo guarda el diálogo de impresión del navegador.
 */
export function ExportMenu({ schedule, primary, className }: { schedule: Schedule; primary?: boolean; className?: string }) {
  const { theme } = useTheme();
  const printing = usePrinting();
  const [asking, setAsking] = useState(false);
  // Con Ctrl + P el navegador no espera a que llegue nada: la hoja se trae apenas termina de cargar la página.
  useEffect(() => {
    const timer = setTimeout(() => { PrintSheet.load().catch(() => {}); }, SHEET_MS);
    return () => clearTimeout(timer);
  }, []);
  const image = (type: ImageType, name: string) => () => {
    import('./image.ts').catch(() => { throw new Error(OFFLINE); }).then(({ downloadImage }) => downloadImage(schedule, type, theme))
      .then(() => toast(`Imagen ${name} descargada.`), (error: Error) => toast(error.message, { problem: true }));
  };
  return (
    <>
      <Menu
        trigger={<Button variant={primary ? 'primary' : 'default'} className={className} aria-label="Exportar" title="Exportar"><Download size={18} aria-hidden="true" /><span>Exportar</span></Button>}
        options={[
          { label: 'PDF', note: 'Elige «Guardar como PDF»', icon: <FileText size={18} />, onSelect: () => { PrintSheet.load().then(() => print(theme), () => toast(OFFLINE, { problem: true })); } },
          { label: 'Imagen PNG', note: 'La de mejor calidad', icon: <Image size={18} />, onSelect: image('png', 'PNG') },
          { label: 'Imagen JPG', note: 'Más liviana para compartir', icon: <Image size={18} />, onSelect: image('jpeg', 'JPG') },
          { label: 'Imprimir', note: 'Carta horizontal', icon: <Printer size={18} />, onSelect: () => setAsking(true) },
        ]} />
      {asking && <PrintDialog onClose={() => setAsking(false)} />}
      {printing && <PrintSheet schedule={schedule} mode={printing} />}
    </>
  );
}
