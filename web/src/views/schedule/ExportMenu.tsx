import { Download, FileText, Image, Printer } from 'lucide-react';
import type { Schedule } from '../../api/types.ts';
import { Button } from '../../ui/Button.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import { downloadImage, type ImageType } from './image.ts';

/**
 * Exportar e imprimir (HOR-04). «PDF» e «Imprimir» abren el mismo diálogo del navegador, donde se elige
 * guardar o imprimir.
 */
export function ExportMenu({ schedule, primary }: { schedule: Schedule; primary?: boolean }) {
  const image = (type: ImageType, name: string) => () => {
    downloadImage(schedule, type).then(() => toast(`Imagen ${name} descargada.`), (error: Error) => toast(error.message, { problem: true }));
  };
  return (
    <Menu
      trigger={<Button variant={primary ? 'primary' : 'default'}><Download size={18} aria-hidden="true" />Exportar</Button>}
      options={[
        { label: 'PDF', note: 'Elige «Guardar como PDF»', icon: <FileText size={18} />, onSelect: () => window.print() },
        { label: 'Imagen PNG', note: 'La de mejor calidad', icon: <Image size={18} />, onSelect: image('png', 'PNG') },
        { label: 'Imagen JPG', note: 'Más liviana para compartir', icon: <Image size={18} />, onSelect: image('jpeg', 'JPG') },
        { label: 'Imprimir', note: 'Carta horizontal', icon: <Printer size={18} />, onSelect: () => window.print() },
      ]} />
  );
}
