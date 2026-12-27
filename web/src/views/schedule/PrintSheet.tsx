import { useLayoutEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { Schedule } from '../../api/types.ts';
import { calendarItems } from '../../format/items.ts';
import { SGA } from '../../format/sga.ts';
import { plural } from '../../format/text.ts';
import { scheduleSlots, visibleWeek } from '../../format/week.ts';
import type { Theme } from '../../state/theme.ts';
import { CalendarGrid } from './CalendarGrid.tsx';
import styles from './PrintSheet.module.css';
import { ScheduleTable } from './ScheduleTable.tsx';

/**
 * Quita el margen de la página mientras se imprime la hoja; las demás vistas conservan el de base.css. Va en una hoja de
 * estilo creada por código porque la política de seguridad no admite estilos escritos en el documento (R062).
 */
function useBarePage(): void {
  useLayoutEffect(() => {
    const page = new CSSStyleSheet();
    page.replaceSync('@page { size: letter landscape; margin: 0; }');
    document.adoptedStyleSheets.push(page);
    return () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== page); };
  }, []);
}

/**
 * Hoja carta horizontal con el horario: el calendario arriba y la tabla debajo. Va directo en `body`, y mientras está, al
 * imprimir no sale nada más (ver base.css). El margen es parte de la hoja y no de la página, para que el fondo oscuro la cubra.
 */
export function PrintSheet({ schedule, mode }: { schedule: Schedule; mode: Theme }) {
  const { name, semester, totalCredits, entries, blocks } = schedule;
  useBarePage();
  const week = useMemo(() => visibleWeek(scheduleSlots(schedule)), [schedule]);
  return createPortal(
    <section className={styles.sheet} data-print data-mode={mode} aria-label="Hoja para imprimir">
      <header className={styles.head}>
        <h1>{name}</h1>
        <p>Semestre {semester.code} · {plural(totalCredits, 'crédito')} · Nexo no es un sistema oficial. Confirma en el {SGA}.</p>
      </header>
      <CalendarGrid sheet week={week} days={week.days} items={calendarItems(schedule)} label={`Calendario de ${name}`} />
      {entries.length + blocks.length > 0 && <ScheduleTable compact schedule={schedule} />}
    </section>, document.body);
}
