import type {
  AdminSemester, Campus, Conflict, CreditItem, GroupOption, ImportJob, NewBlock, OfferedSubject, Schedule, ScheduleSummary,
  Semester, SlotTime, StudyPlan, User, Validation,
} from './types.ts';

const TOKEN_KEY = 'nexo.token';

// Toda la API cuelga de /api/v1 (D026); aquí es el único lugar donde se escribe el prefijo.
const API_PREFIX = '/api/v1';

interface ErrorBody {
  message?: string | string[];
  code?: string;
  conflicts?: Conflict[];
}

/** Rechazo de la API, o solicitud que no llegó. `message` se puede mostrar tal cual. */
export class ApiError extends Error {
  /** Código HTTP; 0 si la solicitud no llegó al servidor. */
  readonly status: number;
  /** Identifica el motivo cuando la API lo envía, como SCHEDULE_CONFLICT; si no, null. */
  readonly code: string | null;
  readonly conflicts: Conflict[];

  constructor(status: number, body: ErrorBody | null) {
    const message = Array.isArray(body?.message) ? body.message.join('. ') : body?.message;
    super(message || 'El servidor no responde. Inténtalo de nuevo.');
    this.status = status;
    this.code = body?.code ?? null;
    this.conflicts = body?.conflicts ?? [];
  }
}

/** Token de la sesión. Está en sessionStorage, así que se borra al cerrar la pestaña. */
export const token = {
  get: (): string | null => sessionStorage.getItem(TOKEN_KEY),
  set: (value: string): void => sessionStorage.setItem(TOKEN_KEY, value),
  clear: (): void => sessionStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized = (): void => {};

/** Define qué hacer cuando el servidor deja de aceptar la sesión. Al llamarla, el token ya está borrado. */
export function handleUnauthorized(callback: () => void): void {
  onUnauthorized = callback;
}

function parse(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Una respuesta que no es JSON no viene de la API: no sirve como mensaje.
    return null;
  }
}

/**
 * Única salida a la red. Devuelve el cuerpo de la respuesta, o null si no trae; lanza ApiError en cualquier
 * otro caso.
 */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData; // el navegador pone el boundary
  const sent = token.get();
  const headers: Record<string, string> = {};
  if (body !== undefined && !form) headers['content-type'] = 'application/json';
  if (sent) headers.authorization = `Bearer ${sent}`;
  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`,
      { method, headers, body: body === undefined || form ? body as FormData | undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, { message: 'No hay conexión con el servidor. Inténtalo de nuevo.' });
  }
  const data = parse(await response.text());
  // Si entretanto se ingresó de nuevo, este 401 es de la sesión anterior y no cierra la actual.
  if (response.status === 401 && sent && token.get() === sent) {
    token.clear();
    onUnauthorized();
  }
  if (!response.ok) throw new ApiError(response.status, data as ErrorBody | null);
  return data as T;
}

/** Filtros de la búsqueda; null es «sin filtrar». */
export interface Search {
  q: string;
  campusId: number | null;
  studyPlanId: number | null;
}

/** Bloques de un invitado como los espera la API: sin id ni color. */
export type GuestSlots = (SlotTime & { label: string })[];

function searchQuery({ q, campusId, studyPlanId }: Search): string {
  // Se muestra solo la primera página; pedir las siguientes con su cursor queda para la feature 12.
  const query = new URLSearchParams({ limit: '30' });
  if (q.trim()) query.set('q', q.trim());
  if (campusId) query.set('campusId', String(campusId));
  if (studyPlanId) query.set('studyPlanId', String(studyPlanId));
  return query.toString();
}

/** Una función por cada ruta de la API. Todas lanzan ApiError. */
export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string }>('POST', '/auth/login', { email, password }),
  register: (input: { email: string; nickname: string; studentCode: string; password: string }) =>
    request<unknown>('POST', '/auth/register', input),
  me: () => request<User>('GET', '/auth/me'),
  myStudyPlan: () => request<{ studyPlan: StudyPlan | null }>('GET', '/me/study-plan'),

  semesters: () => request<Semester[]>('GET', '/catalog/semesters'),
  campuses: () => request<Campus[]>('GET', '/catalog/campuses'),
  studyPlans: () => request<StudyPlan[]>('GET', '/catalog/study-plans'),
  searchSubjects: (search: Search) => request<{ items: OfferedSubject[] }>('GET', `/catalog/subjects?${searchQuery(search)}`)
    .then(({ items }) => items),

  validate: (groupIds: number[], blocks: GuestSlots) =>
    request<Validation>('POST', '/planner/validate', { groupIds, blocks }),
  guestOptions: (subjectId: number, groupIds: number[], blocks: GuestSlots) =>
    request<GroupOption[]>('POST', '/planner/options', { subjectId, groupIds, blocks }),

  schedules: () => request<ScheduleSummary[]>('GET', '/schedules'),
  schedule: (id: number) => request<Schedule>('GET', `/schedules/${id}`),
  createSchedule: (name: string, notes: string) => request<Schedule>('POST', '/schedules', { name, notes }),
  updateSchedule: (id: number, changes: { name?: string; notes?: string }) =>
    request<Schedule>('PATCH', `/schedules/${id}`, changes),
  deleteSchedule: (id: number) => request<null>('DELETE', `/schedules/${id}`),
  options: (id: number, subjectId: number) =>
    request<GroupOption[]>('GET', `/schedules/${id}/subjects/${subjectId}/groups`),
  changeGroup: (id: number, subjectId: number, groupId: number) =>
    request<Schedule>('PUT', `/schedules/${id}/subjects/${subjectId}/group`, { groupId }),
  addGroup: (id: number, groupId: number, color: string) =>
    request<Schedule>('POST', `/schedules/${id}/groups`, { groupId, color }),
  recolorGroup: (id: number, groupId: number, color: string) =>
    request<Schedule>('PATCH', `/schedules/${id}/groups/${groupId}`, { color }),
  removeGroup: (id: number, groupId: number) => request<Schedule>('DELETE', `/schedules/${id}/groups/${groupId}`),
  addBlock: (id: number, block: NewBlock) => request<Schedule>('POST', `/schedules/${id}/blocks`, block),
  updateBlock: (id: number, blockId: number, changes: Partial<NewBlock>) =>
    request<Schedule>('PATCH', `/schedules/${id}/blocks/${blockId}`, changes),
  removeBlock: (id: number, blockId: number) => request<Schedule>('DELETE', `/schedules/${id}/blocks/${blockId}`),

  admin: {
    upload: (form: FormData) => request<{ id: string }>('POST', '/admin/offer/imports', form),
    job: (id: string) => request<ImportJob>('GET', `/admin/offer/imports/${id}`),
    semesters: () => request<AdminSemester[]>('GET', '/admin/offer/semesters'),
    activate: (id: number) => request<unknown>('POST', `/admin/offer/semesters/${id}/activate`),
    missingCredits: (q: string) => request<{ total: number; items: { internalCode: string; name: string }[] }>(
      'GET', `/admin/subjects/missing-credits?${new URLSearchParams({ q })}`),
    setCredits: (items: CreditItem[]) =>
      request<{ updated: number; notFound: string[] }>('PUT', '/admin/subjects/credits', { items }),
  },
};
