import type { Project } from '../api/types.ts';
import { fold, joined } from './text.ts';

/** Lo que hace falta de una materia para saber si se confunde con otra. */
export interface Named {
  id: number;
  name: string;
  internalCode: string;
  /** Carreras que ofrecen sus grupos. null es que no se conoce. */
  projects: (Project | null | undefined)[];
}

/** Mismo nombre sin contar mayúsculas, tildes ni espacios de más. */
const nameKey = (name: string): string => fold(name).trim().replace(/\s+/g, ' ');

/** Con más de dos carreras nombra las dos primeras. */
const careersText = (names: string[]): string => (names.length > 2 ? `${names.slice(0, 2).join(', ')} y otras` : joined(names));

/**
 * Cómo distinguir las materias de una lista que se llaman igual (R036): con la carrera que las ofrece y, si otra del mismo nombre es
 * de la misma carrera o no se sabe de cuál es, también con el código. La clave es el id; las que no se repiten no están.
 */
export function homonyms(subjects: Named[]): ReadonlyMap<number, string> {
  const byName = new Map<string, Named[]>();
  for (const subject of new Map(subjects.map((one) => [one.id, one])).values()) {
    const key = nameKey(subject.name);
    byName.set(key, [...byName.get(key) ?? [], subject]);
  }
  const told = new Map<number, string>();
  for (const same of byName.values()) {
    if (same.length < 2) continue;
    const careers = same.map(({ projects }) => new Map(projects.flatMap((project) => (project ? [[project.code, project.name]] : []))));
    same.forEach(({ id, internalCode }, index) => {
      const own = careers[index];
      const enough = own.size > 0 && careers.every((other, at) => at === index || (other.size > 0 && ![...own.keys()].some((code) => other.has(code))));
      const names = [...own.values()].sort((a, b) => a.localeCompare(b, 'es'));
      told.set(id, [own.size > 0 && `La ofrece ${careersText(names)}`, !enough && `Cód. ${internalCode}`].filter(Boolean).join(' · '));
    });
  }
  return told;
}
