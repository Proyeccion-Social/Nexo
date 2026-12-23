import { createContext, useContext } from 'react';
import { offer } from './offer.ts';
import { planner } from './planner.ts';
import { search } from './search.ts';
import { session } from './session.ts';
import { useStore } from './store.ts';
import { theme } from './theme.ts';

const AppState = createContext({ session, offer, planner, search, theme });

// Forma en que las vistas leen cada estado. El de la carga de oferta no está aquí porque solo lo usa
// Administrar, que se descarga aparte: ver import.ts.
export const useSession = () => useStore(useContext(AppState).session);
export const useOffer = () => useStore(useContext(AppState).offer);
export const usePlanner = () => useStore(useContext(AppState).planner);
export const useSearch = () => useStore(useContext(AppState).search);
export const useTheme = () => useStore(useContext(AppState).theme);
