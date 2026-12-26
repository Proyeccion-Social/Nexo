import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runPython } from '../offer/python-process.js';

/** Lo que se toma de las páginas guardadas del SGA, tal como lo dicen. Nada más sale de ellas (R167). */
export interface RawPlans {
  /** En el orden de «Otros Planes de Estudio». */
  careers: RawCareer[];
  plans: RawPlan[];
  /** Con repetidas: el portafolio trae la misma materia una vez por cada carrera que la ofrece. */
  electives: Omit<RawSubject, 'option'>[];
}

export interface RawCareer {
  /** Con al menos tres cifras, como en Nexo. */
  code: string;
  name: string;
  /** Encabezado bajo el que está, por ejemplo «FACULTAD DE INGENIERIA». */
  faculty: string;
}

export interface RawPlan {
  career: string;
  number: number;
  name: string;
  /** Día en que se guardó la página, AAAA-MM-DD. */
  savedOn: string;
  /** Créditos que registró el coordinador para todo el plan; null si no registró un total. */
  declared: number | null;
  sections: RawSection[];
  /** También trae las de materias que no están en el plan. */
  requirements: RawRequirement[];
}

export interface RawSection {
  /** Periodo de formación, desde 0; null es el componente propedéutico. */
  level: number | null;
  /** El que dice el reporte: sirve para comprobar que se leyó todo. */
  total: number;
  subjects: RawSubject[];
  /** Créditos de cada cupo de electiva, como «Electiva Intrínseca I». Cuentan en el total, pero no son una materia. */
  slots: number[];
}

export interface RawSubject {
  code: string;
  name: string;
  credits: number;
  /** Clasificación del reporte, por ejemplo «Obligatorio Básico». */
  kind: string;
  /** Es una de las que se pueden escoger para un cupo: sus créditos no cuentan en el total. */
  option: boolean;
}

export interface RawRequirement {
  code: string;
  prerequisite: string;
  /** Si hace falta haberla aprobado, o basta con haberla cursado. */
  mustPass: boolean;
}

/** Lee una carpeta de páginas guardadas del SGA. Armar los planes depende solo de esta interfaz (D173). */
export interface PlanReader {
  /** @throws Error con un mensaje para quien corre el comando, si falta una página o alguna no se puede leer. */
  read(folder: string): Promise<RawPlans>;
}

/** Usa `scripts/plan-extractor/extractor_planes.py`, con el mismo Python de los horarios. */
export class PythonPlanReader implements PlanReader {
  async read(folder: string): Promise<RawPlans> {
    const directory = await mkdtemp(join(tmpdir(), 'nexo-plans-'));
    try {
      const output = join(directory, 'data.json');
      try {
        await runPython('plan-extractor/extractor_planes.py', [resolve(folder), '--out', output]);
      } catch (error) {
        // El lector sale con 1 y explica qué página falló. Cualquier otra cosa es de Python.
        const { code, stderr } = error as { code?: unknown; stderr?: string };
        const reason = stderr?.trim() ?? '';
        throw new Error(code === 1 && reason && !reason.includes('Traceback') ? reason
          : `No se pudieron leer las páginas. Verifica que Python esté instalado. ${reason.split('\n').at(-1) ?? ''}`.trim());
      }
      return JSON.parse(await readFile(output, 'utf8')) as RawPlans;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
