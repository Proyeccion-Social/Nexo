import { api } from '../api/client.ts';
import type { PlanPrerequisites } from '../api/types.ts';

const known = new Map<string, Promise<PlanPrerequisites[]>>();

/**
 * Prerrequisitos de una materia en esos planes, uno por cada plan que los tenga registrados. Se piden una sola vez mientras
 * Nexo siga abierto; si falla, se podrá volver a pedir. Sin planes no pregunta nada.
 */
export function prerequisitesOf(subjectId: number, studyPlanIds: number[]): Promise<PlanPrerequisites[]> {
  if (!studyPlanIds.length) return Promise.resolve([]);
  const key = `${subjectId}:${[...studyPlanIds].sort((a, b) => a - b).join()}`;
  let answer = known.get(key);
  if (!answer) {
    answer = api.prerequisites(subjectId, studyPlanIds);
    known.set(key, answer);
    answer.catch(() => known.delete(key));
  }
  return answer;
}
