import { createContext, useContext } from 'react';

/** Diálogo abierto donde deben dibujarse los popover y los menús: fuera de él quedarían detrás e inactivos. */
export const LayerContext = createContext<HTMLElement | null>(null);

/** Diálogo que contiene al componente. Fuera de uno es `undefined`, y Radix usa el documento. */
export const useLayer = () => useContext(LayerContext) ?? undefined;
