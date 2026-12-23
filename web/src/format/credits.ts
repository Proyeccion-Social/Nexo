import type { CreditItem } from '../api/types.ts';

// El mismo rango que acepta la API.
const valid = (credits: number): boolean => Number.isInteger(credits) && credits >= 1 && credits <= 30;

/** Créditos escritos a mano, o null si no son un número de 1 a 30. */
export function parseCredits(text: string): number | null {
  const credits = text.trim() ? Number(text) : NaN;
  return valid(credits) ? credits : null;
}

/** Lee «código,créditos», una asignatura por línea; también acepta punto y coma o tabulador. Null si alguna línea no vale. */
export function parseCreditLines(text: string): CreditItem[] | null {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const items = lines.map((line) => {
    const [internalCode = '', credits = ''] = line.split(/[,;\t]/).map((part) => part.trim());
    return { internalCode, credits: Number(credits) };
  });
  return items.length > 0 && items.every(({ internalCode, credits }) => internalCode && valid(credits)) ? items : null;
}
