/** Cómo se ve el calendario en una pantalla angosta. */
export type CalendarView = 'day' | 'week';

const KEY = 'nexo.calendarView';

/** La que se escogió en este navegador, o null si no se ha escogido. */
export function chosenView(): CalendarView | null {
  const saved = localStorage.getItem(KEY);
  return saved === 'day' || saved === 'week' ? saved : null;
}

export function chooseView(view: CalendarView): void {
  localStorage.setItem(KEY, view);
}
