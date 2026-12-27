import type { GroupOption } from '../api/types.ts';

/** Ids de los grupos de una materia, en el orden en que se muestran. */
export interface GroupOrder {
  first: number[];
  /** Los que no cumplen los filtros de la búsqueda. */
  folded: number[];
}

const RANK = { CHOSEN: 0, AVAILABLE: 1, BLOCKED: 2 };

/**
 * Primero el elegido, después los que se pueden elegir y al final los que no; entre iguales, como llegan (R181).
 *
 * @param matching los que cumplen los filtros; null si no hay ninguno que descarte grupos. El elegido nunca queda aparte.
 */
export function orderGroups(options: Pick<GroupOption, 'id' | 'status'>[], chosenId: number | null, matching: number[] | null): GroupOrder {
  const rank = ({ id, status }: Pick<GroupOption, 'id' | 'status'>): number => (id === chosenId ? RANK.CHOSEN : RANK[status]);
  const ids = [...options].sort((a, b) => rank(a) - rank(b)).map(({ id }) => id);
  const fits = (id: number): boolean => id === chosenId || !matching || matching.includes(id);
  return { first: ids.filter(fits), folded: ids.filter((id) => !fits(id)) };
}
