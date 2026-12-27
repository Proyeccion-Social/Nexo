import { Download, FileText, Image, Printer } from 'lucide-react';
import { useState } from 'react';
import type { Schedule } from '../../api/types.ts';
import { useTheme } from '../../state/context.ts';
import { Button } from '../../ui/Button.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import { downloadImage, type ImageType } from './image.ts';
import { print, usePrinting } from './print.ts';
import { PrintDialog } from './PrintDialog.tsx';
import { PrintSheet } from './PrintSheet.tsx';

/**
 * Exportar e imprimir (HOR-04). La imagen y el PDF salen en el modo que se está usando; al imprimir en papel se pregunta. El
 * PDF lo guarda el diálogo de impresión del navegador.
 */
export function ExportMenu({ schedule, primary, className }: { schedule: Schedule; primary?: boolean; className?: string }) {
  const { theme } = useTheme();
  const printing = usePrinting();
  const [asking, setAsking] = useState(false);
  const image = (type: ImageType, name: string) => () => {
    downloadImage(schedule, type, theme).then(() => toast(`Imagen ${name} descargada.`), (error: Error) => toast(error.message, { problem: true }));
  };
  return (
    <>
      <Menu
        trigger={<Button variant={primary ? 'primary' : 'default'} className={className} aria-label="Exportar" title="Exportar"><Download size={18} aria-hidden="true" /><span>Exportar</span></Button>}
        options={[
          { label: 'PDF', note: 'Elige «Guardar como PDF»', icon: <FileText size={18} />, onSelect: () => print(theme) },
          { label: 'Imagen PNG', note: 'La de mejor calidad', icon: <Image size={18} />, onSelect: image('png', 'PNG') },
          { label: 'Imagen JPG', note: 'Más liviana para compartir', icon: <Image size={18} />, onSelect: image('jpeg', 'JPG') },
          { label: 'Imprimir', note: 'Carta horizontal', icon: <Printer size={18} />, onSelect: () => setAsking(true) },
        ]} />
      {asking && <PrintDialog onClose={() => setAsking(false)} />}
      {printing && <PrintSheet schedule={schedule} mode={printing} />}
    </>
  );
}
