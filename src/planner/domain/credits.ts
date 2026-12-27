/** Tope de créditos de un horario (HOR-03). */
export const MAX_CREDITS = 21;

/** Desde aquí, y hasta uno menos que el tope, se avisa que queda poco espacio (R172). */
const NEAR_LIMIT = 18;

/** NORMAL: hasta 17. NEAR: de 18 a 20. FULL: 21. EXCEEDED: más de 21, si se registraron créditos después de armarlo. */
export type CreditStatus = 'NORMAL' | 'NEAR' | 'FULL' | 'EXCEEDED';

/** Lo que se dice de los créditos de un horario, además del total (R170, R172). */
export interface CreditSummary {
  /** Sale del total, que solo cuenta las materias con grupo. */
  status: CreditStatus;
  /** Materias sin grupo. */
  ungroupedSubjects: number;
  /** Créditos que sumarían si todas tuvieran uno. */
  ungroupedCredits: number;
}

/** Suma de los créditos registrados. Una materia con 0 no los tiene y no aporta (R072). */
export function sumCredits(subjects: { credits: number }[]): number {
  return subjects.reduce((sum, { credits }) => sum + credits, 0);
}

/** @param total créditos de las materias con grupo. */
export function creditSummary(total: number, ungrouped: { credits: number }[]): CreditSummary {
  let status: CreditStatus = 'NORMAL';
  if (total > MAX_CREDITS) status = 'EXCEEDED';
  else if (total === MAX_CREDITS) status = 'FULL';
  else if (total >= NEAR_LIMIT) status = 'NEAR';
  return { status, ungroupedSubjects: ungrouped.length, ungroupedCredits: sumCredits(ungrouped) };
}
