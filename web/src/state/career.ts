const CAREER_KEY = 'nexo.career';

/** Se guarda por su código y no por su id, que puede cambiar al volver a cargar los datos. Sin número es la carrera completa. */
export interface CareerPlan {
  code: string;
  number: number | null;
}

/** Lo que este navegador recuerda de la carrera (D240). No es un dato de la persona. */
export interface Career {
  /** Solo se guardan sin cuenta. */
  plans: CareerPlan[];
  /** Ya se respondió u omitió «¿Qué estudias?». */
  asked: boolean;
}

/** Con algo dañado o sin nada guardado, como si fuera la primera visita. */
export function readCareer(): Career {
  try {
    const { plans, asked } = JSON.parse(localStorage.getItem(CAREER_KEY) ?? '{}') as Partial<Career>;
    return { plans: Array.isArray(plans) ? plans.filter((plan) => typeof plan?.code === 'string') : [], asked: asked === true };
  } catch {
    return { plans: [], asked: false };
  }
}

export const forgetCareer = (): void => localStorage.removeItem(CAREER_KEY);

export function rememberCareer(changes: Partial<Career>): void {
  localStorage.setItem(CAREER_KEY, JSON.stringify({ ...readCareer(), ...changes }));
}
