import { Download, Lock, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client.ts';
import { BLOCK_COLOR } from '../../format/swatch.ts';
import { Button, ButtonLink, IconButton, TextButton } from '../../ui/Button.tsx';
import { Chip } from '../../ui/Chip.tsx';
import { ColorButton, ColorPicker } from '../../ui/ColorPicker.tsx';
import { Combobox } from '../../ui/Combobox.tsx';
import { DayPicker } from '../../ui/DayPicker.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { EmailText } from '../../ui/EmailText.tsx';
import { Checkbox, Field, FormError, Input, Radio, Select, Textarea } from '../../ui/Field.tsx';
import { Logo } from '../../ui/Logo.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { Moving } from '../../ui/Moving.tsx';
import { MultiSelect } from '../../ui/MultiSelect.tsx';
import { Popover } from '../../ui/Popover.tsx';
import { SidePanel } from '../../ui/SidePanel.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useAccount } from '../account/AccountDialogs.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import styles from './samples.module.css';

const OPTIONS = ['Ingeniería', 'Macarena A', 'Macarena B', 'Tecnológica', 'Vivero'].map((text, value) => ({ value, text, group: value < 3 ? 'Centro' : 'Otras' }));

/** Página de muestra de los componentes base. Solo existe en desarrollo (D044). */
export default function SamplesPage() {
  const [campus, setCampus] = useState(0);
  const [day, setDay] = useState(1);
  const [color, setColor] = useState(BLOCK_COLOR);
  const [open, setOpen] = useState<'dialog' | 'sheet' | 'popover' | null>(null);
  const picker = (
    <Field label="Sede">{({ id }) => <Combobox id={id} options={OPTIONS} value={campus} onChange={setCampus} />}</Field>
  );
  const popover = (
    <Popover label="Información" open={open === 'popover'} onOpenChange={(next) => setOpen(next ? 'popover' : null)} trigger={<Button>Abrir popover</Button>}>
      <Button variant="quiet" onClick={() => setOpen(null)}>Listo</Button>
    </Popover>
  );
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const panel = (
    <>
      <Button onClick={({ currentTarget }) => setAnchor(anchor ? null : currentTarget)}>Abrir panel al lado</Button>
      {anchor && <SidePanel title="Panel" anchor={anchor} onClose={() => setAnchor(null)}><p>Va junto a lo que se pulsó.</p></SidePanel>}
    </>
  );
  const menu = <Menu trigger={<Button>Abrir menú de muestra</Button>} options={[
    { label: 'Primera', note: 'Con nota', icon: <Download size={18} />, onSelect: () => toast('Elegiste la primera.') },
    { label: 'Segunda', onSelect: () => toast('Elegiste la segunda.') },
  ]} />;
  const toasts = (
    <>
      <Button onClick={() => toast('Materia agregada.')}>Mostrar aviso</Button>
      <Button onClick={() => toast('Se cruza con Cálculo.', { problem: true })}>Mostrar problema</Button>
      <Button onClick={() => toast('Materia quitada.', { action: { label: 'Deshacer', run: () => toast('Cambio deshecho.') } })}>Avisar y ofrecer deshacer</Button>
    </>
  );
  const close = () => setOpen(null);
  return (
    <div className={frame.page}>
      <Heading title="Componentes" />
      <section className={styles.section}>
        <h2>Botón</h2>
        <div className={styles.row}>
          <Button variant="primary">Principal</Button><Button>Normal</Button><Button variant="quiet">Discreto</Button><Button variant="danger">Peligro</Button>
          <Button disabled>Deshabilitado</Button><Button variant="primary" disabled>Principal deshabilitado</Button>
          <Button variant="primary" size="large">Grande</Button><ButtonLink to="/">Enlace</ButtonLink>
          <IconButton label="Eliminar" danger><Trash2 size={18} /></IconButton><TextButton>Como texto</TextButton>
        </div>
      </section>
      <section className={styles.section}>
        <h2>Chip</h2>
        <div className={styles.row}>
          <Chip><Lock size={16} aria-hidden="true" />Solo lectura</Chip><Chip tone="highlight">Activo</Chip><Chip tone="plain"><Tag size={16} aria-hidden="true" />Electiva</Chip>
          <Chip small tone="chosen">Elegido</Chip><Chip small tone="highlight">Compatible</Chip><Chip small tone="danger">No se puede</Chip>
        </div>
      </section>
      <section className={styles.section}>
        <h2>Campos</h2>
        <div className={styles.field}><Field label="Nombre" hint="Con ayuda.">{(control) => <Input {...control} placeholder="Ejemplo" />}</Field></div>
        <div className={styles.field}><Field label="Bloqueado">{(control) => <Input {...control} disabled value="No se edita" readOnly />}</Field></div>
        <div className={styles.field}><Field label="Notas">{(control) => <Textarea {...control} />}</Field></div>
        <div className={styles.field}><Field label="Hora">{(control) => <Select {...control}><option>7:00</option><option>8:00</option></Select>}</Field></div>
        <Checkbox>Casilla</Checkbox>
        <Radio name="muestra">Una de varias</Radio>
        <FormError message="Así se ve un error." />
      </section>
      <section className={styles.section}><h2>Combobox</h2><div className={styles.field}>{picker}</div></section>
      <SeveralSample />
      <section className={styles.section}>
        <h2>Colores</h2>
        <div className={styles.field}><ColorPicker color={color} used={new Map([[BLOCK_COLOR, ['Trabajo']]])} onPick={setColor} /></div>
      </section>
      <MovingSample />
      <section className={styles.section}>
        <h2>Popover, menú y toast</h2>
        <div className={styles.row}>{popover}{panel}{menu}{toasts}<ColorButton name="la muestra" color={color} onPick={setColor} /></div>
      </section>
      <section className={styles.section}>
        <h2>Diálogo y hoja</h2>
        <div className={styles.row}><Button onClick={() => setOpen('dialog')}>Abrir diálogo</Button><Button onClick={() => setOpen('sheet')}>Abrir hoja</Button></div>
      </section>
      <ReportSample />
      <section className={styles.section}><h2>Días</h2><div className={styles.field}><DayPicker days={[1, 2, 3, 4, 5, 6]} day={day} onChange={setDay} /></div></section>
      <section className={styles.section}><h2>Logotipo</h2><div className={styles.row}><Logo /><Logo size={56} /><EmailText email="nombre.apellido@udistrital.edu.co" /></div></section>
      {open === 'dialog' && <Dialog title="Diálogo" onClose={close}>{picker}<div className={styles.row}>{menu}{toasts}</div></Dialog>}
      {open === 'sheet' && <Dialog sheet title="Hoja" onClose={close} footer={<Button size="wide" variant="primary" onClick={close}>Listo</Button>}>{picker}</Dialog>}
    </div>
  );
}

/** Varias opciones a la vez, como los filtros de la búsqueda. */
function SeveralSample() {
  const [value, setValue] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  return (
    <section className={styles.section}>
      <h2>Varias opciones</h2>
      <div className={styles.field}>
        <MultiSelect label="Sedes" options={OPTIONS} value={value} onChange={setValue} open={open} onOpenChange={setOpen}
          words={{ any: 'Todas', hint: 'Escribe el nombre de la sede', none: 'Ninguna sede coincide.', chosen: 'Elegidas', rest: 'Las demás' }} />
      </div>
    </section>
  );
}

/** Lista que cambia de orden y a la que se le agregan y se le quitan elementos. */
function MovingSample() {
  const [items, setItems] = useState(['Cálculo', 'Física', 'Química']);
  return (
    <section className={styles.section}>
      <h2>Movimiento</h2>
      <div className={styles.row}>
        <Button onClick={() => setItems(([first, ...rest]) => [...rest, first])}>Cambiar el orden</Button>
        <Button onClick={() => setItems(items.length > 2 ? items.slice(1) : ['Cálculo', 'Física', 'Química'])}>Quitar o recuperar</Button>
      </div>
      <Moving className={styles.row}>{items.map((name) => <div key={name} data-motion="card"><Chip>{name}</Chip></div>)}</Moving>
    </section>
  );
}

/** El formulario de reporte ya lleno, como lo abrirá el planificador, con una clase de la oferta activa. */
function ReportSample() {
  const { report } = useAccount();
  async function open(part: 'subject' | 'group' | 'session'): Promise<void> {
    const { items: [{ groups: [group], ...subject }] } = await api.searchSubjects({ q: 'Cálculo Diferencial', campusIds: [], studyPlanIds: [] });
    if (part === 'subject') report({ subject });
    else report({ subject, group, session: part === 'session' ? group.sessions[0] : undefined });
  }
  return (
    <section className={styles.section}>
      <h2>Reporte ya lleno</h2>
      <div className={styles.row}>
        <Button onClick={() => { void open('subject'); }}>Reportar la materia</Button>
        <Button onClick={() => { void open('group'); }}>Reportar el grupo</Button>
        <Button onClick={() => { void open('session'); }}>Reportar la sesión</Button>
      </div>
    </section>
  );
}
