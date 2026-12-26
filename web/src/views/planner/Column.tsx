import { Search } from 'lucide-react';
import { Tabs } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './planner.module.css';

export type Tab = 'search' | 'mine';

interface ColumnProps {
  tab: Tab;
  /** `focus` pide llevar el foco al campo de búsqueda: se pulsó la pestaña con el cursor. */
  onTab: (tab: Tab, focus: boolean) => void;
  /** Materias del horario. */
  count: number;
  search: ReactNode;
  mine: ReactNode;
  /** Formulario de bloque personal: mientras está, ocupa la columna. */
  form: ReactNode;
}

/**
 * Columna de la izquierda, desde 1024 px. Las dos pestañas siguen montadas y cada una se desplaza por su cuenta, así que al
 * volver a una todo está como se dejó. También el formulario las tapa sin quitarlas.
 */
export function Column({ tab, onTab, count, search, mine, form }: ColumnProps) {
  return (
    <aside className={styles.column} aria-label="Materias y bloques personales">
      <Tabs.Root className={styles.tabs} value={tab} onValueChange={(next) => onTab(next as Tab, false)} inert={Boolean(form)}>
        <Tabs.List className={styles.tabList} aria-label="Materias">
          {/* Un clic con el cursor sí cuenta cuántos van; el que hace el teclado, no. */}
          <Tabs.Trigger className={styles.tab} value="search" onClick={({ detail }) => { if (detail > 0) onTab('search', true); }}>
            <Search size={16} aria-hidden="true" />Buscar materias
          </Tabs.Trigger>
          <Tabs.Trigger className={styles.tab} value="mine">Mis materias ({count})</Tabs.Trigger>
        </Tabs.List>
        <div className={styles.panels}>
          <Tabs.Content forceMount className={styles.panel} value="search" data-scroller>{search}</Tabs.Content>
          <Tabs.Content forceMount className={styles.panel} value="mine" data-scroller>{mine}</Tabs.Content>
        </div>
      </Tabs.Root>
      {form && <div className={styles.form} data-scroller>{form}</div>}
    </aside>
  );
}
