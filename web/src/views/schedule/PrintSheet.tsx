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
 * Mientras se imprime la hoja: la página va sin margen, no sale nada más, y el modo de la hoja es el de toda la página, para
 * que el fondo la cubra completa. Las demás vistas conservan lo de base.css. Va en una hoja de estilo creada por código porque
 * la política de seguridad no admite estilos escritos en el documento (R062).
 */
function useBarePage(mode: Theme): void {
  useLayoutEffect(() => {
    const page = new CSSStyleSheet();
    page.replaceSync(`@page { size: letter landscape; margin: 0; }
      @media print { body > :not([data-print]) { display: none !important; } :root { color-scheme: ${mode}; } }`);
    document.adoptedStyleSheets.push(page);
    return () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== page); };
  }, [mode]);
}

/**
 * Hoja carta horizontal con el horario: el calendario arriba y la tabla debajo. Va directo en `body`, y mientras está, al
 * imprimir no sale nada más. El margen es parte de la hoja y no de la página, para que el fondo oscuro la cubra.
 */
export function PrintSheet({ schedule, mode }: { schedule: Schedule; mode: Theme }) {
  const { name, semester, totalCredits, entries, blocks } = schedule;
  useBarePage(mode);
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
