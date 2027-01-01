import { ArrowLeft, ArrowLeftRight, CalendarX, Flag, Palette, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Entry, Group } from '../../api/types.ts';
import type { UsedColors } from '../../format/swatch.ts';
import { creditsText } from '../../format/text.ts';
import { currentGroup } from '../../state/planner.ts';
import { Button } from '../../ui/Button.tsx';
import { ColorPicker } from '../../ui/ColorPicker.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { SidePanel } from '../../ui/SidePanel.tsx';
import { useMedia } from '../../ui/useMedia.ts';
import styles from './ClassDetails.module.css';
import { ElectiveTag } from './ElectiveTag.tsx';
import { GroupClasses } from './GroupClasses.tsx';
import { Prerequisites } from './Prerequisites.tsx';

/** Lo que se puede hacer desde la ventana. Cada una la cierra, menos el color. */
export interface ClassActions {
  onChangeGroup: () => void;
  onRelease: () => void;
  onRemove: () => void;
  onReport: () => void;
  used: UsedColors;
  /** Muestra un color en el calendario sin aplicarlo; null vuelve al que tiene. */
  onTry: (color: string | null) => void;
  onRecolor: (color: string) => void;
}

interface ClassDetailsProps {
  entry: Entry;
  /** La clase que se pulsó en el calendario. */
  anchor: HTMLElement;
  onClose: () => void;
  /** Sin ellas, la ventana es de consulta: el horario es de solo lectura. */
  actions?: ClassActions;
}

/**
 * Ventana de una clase, con todos los datos de su materia y de su grupo (R037). Desde 1024 px va al lado de la clase y en
 * pantallas más angostas es una hoja. Se abre con lo que ya se sabe; los prerrequisitos y los reportes llegan después.
 */
export function ClassDetails({ entry, anchor, onClose, actions }: ClassDetailsProps) {
  const wide = useMedia('(min-width: 1024px)');
  const [coloring, setColoring] = useState(false);
  const [returned, setReturned] = useState(false);
  /** De la paleta se vuelve con el foco en «Color». */
  const back = (): void => { setColoring(false); setReturned(true); };
  const { subject, color } = entry;
  const content = coloring && actions ? (
    <>
      <div><Button variant="quiet" className={styles.back} data-autofocus autoFocus onClick={back}><ArrowLeft size={18} aria-hidden="true" />Volver</Button></div>
      <Colors name={subject.name} color={color} actions={actions} onDone={back} />
    </>
  ) : <Details entry={entry} actions={actions} returned={returned} onColor={() => setColoring(true)} />;
  return wide
    ? <SidePanel title={subject.name} anchor={anchor} onClose={onClose}>{content}</SidePanel>
    : <Dialog sheet title={subject.name} onClose={onClose}>{content}</Dialog>;
}

/** Paleta de la materia. Al irse, por elegir, por volver o porque se cerró la ventana, no queda ningún color en prueba. */
function Colors({ name, color, actions: { used, onTry, onRecolor }, onDone }: { name: string; color: string; actions: ClassActions; onDone: () => void }) {
  useEffect(() => () => onTry(null), [onTry]);
  return <ColorPicker color={color} name={name} used={used} onTry={onTry} onPick={(next) => { onRecolor(next); onDone(); }} />;
}

function Details({ entry, actions, returned, onColor }: { entry: Entry; actions?: ClassActions; returned: boolean; onColor: () => void }) {
  const { subject } = entry;
  const { code, project, openReport } = useCurrentGroup(entry);
  const codes = [`Cód. ${subject.internalCode}`, subject.sniesCode && `SNIES ${subject.sniesCode}`, creditsText(subject.credits)];
  return (
    <>
      <div className={styles.data}>
        <p className={styles.muted}>{codes.filter(Boolean).join(' · ')}</p>
        <ElectiveTag type={subject.electiveType} />
        <p><b>Grupo {code}</b></p>
        {project !== undefined && <p>{project ? `Lo ofrece ${project.name}` : 'Carrera que lo ofrece: sin registrar'}</p>}
        {openReport && <p className={styles.report}><TriangleAlert size={16} aria-hidden="true" />Hay un reporte en revisión</p>}
        <div className={styles.classes}><GroupClasses group={entry.group} /></div>
      </div>
      <Prerequisites subjectId={subject.id} />
      {actions && (
        <div className={styles.actions}>
          <Button onClick={actions.onChangeGroup}><ArrowLeftRight size={18} aria-hidden="true" />Cambiar de grupo</Button>
          {/* La explicación va adentro, y su nombre sigue siendo solo «Sacar del calendario», que es como se pide por voz. */}
          <Button className={styles.release} aria-describedby="sacar" onClick={actions.onRelease}>
            <CalendarX size={18} aria-hidden="true" />
            <span>Sacar del calendario<small id="sacar" aria-hidden="true">La materia sigue en «Mis materias», sin grupo.</small></span>
          </Button>
          <Button autoFocus={returned} onClick={onColor}><Palette size={18} aria-hidden="true" />Color</Button>
          <Button variant="danger" onClick={actions.onRemove}><Trash2 size={18} aria-hidden="true" />Quitar materia</Button>
          <Button variant="quiet" onClick={actions.onReport}><Flag size={18} aria-hidden="true" />¿Algo está mal?</Button>
        </div>
      )}
      <p className={styles.muted}>La hora de un grupo es oficial. Solo se mueven los bloques personales.</p>
    </>
  );
}

/** El grupo con su carrera y sus reportes. En un horario de invitado se preguntan; si no se puede, queda lo que ya se sabía. */
function useCurrentGroup(entry: Entry): Group {
  const [asked, setAsked] = useState<Group | null>(null);
  useEffect(() => {
    let current = true;
    currentGroup(entry).then((group) => { if (current) setAsked(group); }, () => {});
    return () => { current = false; };
  }, [entry]);
  return asked?.id === entry.groupId ? asked : entry.group;
}
