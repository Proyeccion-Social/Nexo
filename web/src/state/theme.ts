import { createStore } from './store.ts';

export type Theme = 'light' | 'dark';

// public/theme.js lee la misma clave: si cambia aquí, cambia allá.
const THEME_KEY = 'nexo.theme';

/** `public/theme.js` ya puso el modo antes de pintar; aquí se lee y se cambia. */
export const theme = createStore<{ theme: Theme }>({ theme: 'light' });

function apply(value: Theme): void {
  document.documentElement.dataset.theme = value;
  theme.set({ theme: value });
}

/** Toma el modo que ya se está viendo y, hasta que la persona elija uno, sigue al del sistema. */
export function startTheme(): void {
  apply(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  // Mientras la persona no elija, sigue al sistema.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', ({ matches }) => {
    if (!localStorage.getItem(THEME_KEY)) apply(matches ? 'dark' : 'light');
  });
}

/** Cambia de modo y recuerda la elección. Desde entonces deja de seguir al sistema. */
export function toggleTheme(): void {
  const next = theme.get().theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  apply(next);
}
