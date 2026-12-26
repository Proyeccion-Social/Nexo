import type {
  AdminReport, AdminReportDetail, AdminSemester, Campus, Conflict, CreditItem, GroupOption, ImportJob, NewBlock,
  NewReport, OfferedSubject, Page, PlansImported, PlansPreview, Report, ReportStatus, ReportType, Schedule, ScheduleSummary, Semester, SlotTime,
  StudyPlan, User, Validation,
} from './types.ts';

const SESSION_KEY = 'nexo.session';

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

/**
 * El token de acceso solo vive en memoria: ningún script puede leer uno guardado. La sesión dura en una
 * cookie HttpOnly; aquí queda apenas una marca, sin datos, para saber si hay que intentar recuperarla.
 */
let accessToken: string | null = null;

export const token = {
  get: (): string | null => accessToken,
  set: (value: string): void => {
    accessToken = value;
    localStorage.setItem(SESSION_KEY, '1');
  },
  clear: (): void => {
    accessToken = null;
    localStorage.removeItem(SESSION_KEY);
  },
  /** Este navegador inició una sesión y no la ha cerrado. */
  saved: (): boolean => localStorage.getItem(SESSION_KEY) !== null,
};

let onUnauthorized = (): void => {};

/** Define qué hacer cuando el servidor deja de aceptar la sesión. Al llamarla, el token ya está borrado. */
export function handleUnauthorized(callback: () => void): void {
  onUnauthorized = callback;
}

/** Avisa que la sesión que había en este navegador ya no sirve. */
export function sessionExpired(): void {
  onUnauthorized();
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

/** Única salida a la red. Lanza ApiError solo si la solicitud no llega. */
async function send(method: string, path: string, body: unknown, bearer: string | null, keepalive = false) {
  const form = body instanceof FormData; // el navegador pone el boundary
  const headers: Record<string, string> = {};
  if (body !== undefined && !form) headers['content-type'] = 'application/json';
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`,
      { method, headers, keepalive, body: body === undefined || form ? body as FormData | undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, { message: 'No hay conexión con el servidor. Inténtalo de nuevo.' });
  }
  return { status: response.status, ok: response.ok, data: parse(await response.text()) };
}

/** Las pestañas de un navegador comparten la cookie: la usan de una en una. */
function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(SESSION_KEY, work) as Promise<T> : work();
}

/** Id de la persona a la que pertenece un token, para no seguir con la cuenta de otra. */
function ownerOf(jwt: string): string {
  try {
    return String((JSON.parse(atob(jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))) as { sub?: string }).sub);
  } catch {
    return jwt;
  }
}

let renewal: Promise<boolean> | null = null;

/**
 * Pide un token de acceso nuevo con la cookie. `false` si no hay sesión; si la había y ya no vale, avisa.
 * Varias solicitudes a la vez comparten la misma renovación.
 */
export function renew(): Promise<boolean> {
  renewal ??= withSessionLock(async () => {
    if (!token.saved()) return false;
    const previous = accessToken;
    const answer = await send('POST', '/auth/refresh', {}, null);
    if (!token.saved()) return false; // se cerró mientras tanto
    if (answer.status === 401) {
      token.clear();
      onUnauthorized();
      return false;
    }
    if (!answer.ok) throw new ApiError(answer.status, answer.data as ErrorBody | null);
    const next = (answer.data as { accessToken: string }).accessToken;
    if (previous && ownerOf(previous) !== ownerOf(next)) {
      // En otra pestaña ingresó otra persona: esta no sigue con su cuenta sin decirlo.
      accessToken = null;
      onUnauthorized();
      return false;
    }
    token.set(next);
    return true;
  }).finally(() => { renewal = null; });
  return renewal;
}

/**
 * Devuelve el cuerpo de la respuesta, o null si no trae; lanza ApiError en cualquier otro caso. Con `keepalive`, el
 * navegador termina de enviarla aunque se cierre la página.
 */
async function request<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<T> {
  const sent = accessToken;
  let answer = await send(method, path, body, sent, keepalive);
  if (answer.status === 401 && sent) {
    // El token de acceso dura 15 minutos: se renueva una vez y se repite la solicitud.
    if (accessToken === sent) await renew();
    if (accessToken && accessToken !== sent) answer = await send(method, path, body, accessToken);
  }
  if (!answer.ok) throw new ApiError(answer.status, answer.data as ErrorBody | null);
  return answer.data as T;
}

/** Filtros de la búsqueda; una lista vacía es «sin filtrar». Dentro de una lista basta con cumplir una opción. */
export interface Search {
  q: string;
  campusIds: number[];
  studyPlanIds: number[];
}
/** Primera página de resultados y cuántos hay en total. */
export interface Found {
  items: OfferedSubject[];
  totals: { subjects: number; groups: number };
}

/** Bloques de un invitado como los espera la API: sin id ni color. */
export type GuestSlots = (SlotTime & { label: string })[];

function searchQuery({ q, campusIds, studyPlanIds }: Search): string {
  // Se muestra solo la primera página; pedir las siguientes con su cursor queda para la feature 12.
  const query = new URLSearchParams({ limit: '30' });
  if (q.trim()) query.set('q', q.trim());
  if (campusIds.length) query.set('campusId', campusIds.join());
  if (studyPlanIds.length) query.set('studyPlanId', studyPlanIds.join());
  return query.toString();
}

/** Filtros de la bandeja; vacío es «todos». */
export interface ReportFilter {
  status: ReportStatus | '';
  type: ReportType | '';
  subject: string;
}

/** Parámetros de una lista por páginas, sin los que están vacíos. */
function pageQuery(cursor: number | null, filter: Partial<ReportFilter> = {}): string {
  const given = Object.entries({ ...filter, cursor: cursor ?? '' }).filter(([, value]) => value !== '');
  const query = new URLSearchParams(given.map(([key, value]) => [key, String(value)])).toString();
  return query && `?${query}`;
}

/** Archivo de un plan de estudios. */
export interface PlanUpload {
  /** De aquí saca la API el plan: `plan-<carrera>-<número>.csv`. */
  name: string;
  file: Blob;
  /** El plan, si el nombre no lo dice. */
  target: { planCode: string; number: number } | null;
}
/** Opción elegida por id de caso. Los que no están quedan con la sugerencia. */
export type PlanChoices = Record<string, string>;

function plansForm(uploads: PlanUpload[], choices: PlanChoices, extra: Record<string, string>): FormData {
  const form = new FormData();
  const targets = Object.fromEntries(uploads.flatMap(({ target }, index) => target ? [[index, target]] : []));
  for (const [name, value] of Object.entries({ targets: JSON.stringify(targets), choices: JSON.stringify(choices), ...extra })) form.set(name, value);
  for (const { name, file } of uploads) form.append('files', file, name);
  return form;
}

/** Una función por cada ruta de la API. Todas lanzan ApiError. */
export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string }>('POST', '/auth/login', { email, password }),
  register: (input: { email: string; nickname: string; studentCode: string; password: string }) =>
    request<unknown>('POST', '/auth/register', input),
  me: () => request<User>('GET', '/auth/me'),
  logout: () => withSessionLock(() => request<null>('POST', '/auth/logout', {})),
  /** Devuelve la sesión si la cuenta era nueva, o null si ya existía antes de la verificación. */
  verify: (link: string, password?: string) =>
    request<{ accessToken: string } | null>('POST', '/auth/verify', { token: link, password }),
  resendVerification: (email: string) => request<null>('POST', '/auth/verification', { email }),
  forgotPassword: (email: string) => request<null>('POST', '/auth/password/forgot', { email }),
  resetPassword: (link: string, password: string) =>
    request<null>('POST', '/auth/password/reset', { token: link, password }),
  deleteAccount: (password: string) => request<null>('DELETE', '/auth/me', { password }),
  myStudyPlan: () => request<{ studyPlan: StudyPlan | null }>('GET', '/me/study-plan'),

  semesters: () => request<Semester[]>('GET', '/catalog/semesters'),
  campuses: () => request<Campus[]>('GET', '/catalog/campuses'),
  studyPlans: () => request<StudyPlan[]>('GET', '/catalog/study-plans'),
  searchSubjects: (search: Search) => request<Found>('GET', `/catalog/subjects?${searchQuery(search)}`),

  validate: (groupIds: number[], blocks: GuestSlots) =>
    request<Validation>('POST', '/planner/validate', { groupIds, blocks }),
  guestOptions: (subjectId: number, groupIds: number[], blocks: GuestSlots) =>
    request<GroupOption[]>('POST', '/planner/options', { subjectId, groupIds, blocks }),

  schedules: () => request<ScheduleSummary[]>('GET', '/schedules'),
  schedule: (id: number) => request<Schedule>('GET', `/schedules/${id}`),
  createSchedule: (name: string, notes: string) => request<Schedule>('POST', '/schedules', { name, notes }),
  updateNotes: (id: number, notes: string, leaving: boolean) => request<Schedule>('PATCH', `/schedules/${id}`, { notes }, leaving),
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

  sendReport: (report: NewReport) => request<Report>('POST', '/reports', report),
  myReports: (cursor: number | null) => request<Page<Report>>('GET', `/me/reports${pageQuery(cursor)}`),

  admin: {
    reports: (filter: ReportFilter, cursor: number | null) =>
      request<Page<AdminReport>>('GET', `/admin/reports${pageQuery(cursor, filter)}`),
    report: (id: number) => request<AdminReportDetail>('GET', `/admin/reports/${id}`),
    attendReport: (id: number, change: { status: ReportStatus; note: string; version: number }) =>
      request<AdminReportDetail>('PATCH', `/admin/reports/${id}`, change),
    upload: (form: FormData) => request<{ id: string }>('POST', '/admin/offer/imports', form),
    job: (id: string) => request<ImportJob>('GET', `/admin/offer/imports/${id}`),
    latestJob: () => request<{ job: ImportJob | null }>('GET', '/admin/offer/imports/latest').then(({ job }) => job),
    /** `detail`: posición del archivo del que se quieren las filas. */
    previewPlans: (uploads: PlanUpload[], choices: PlanChoices, detail: number | null = null) =>
      request<PlansPreview>('POST', '/admin/study-plans/preview', plansForm(uploads, choices, detail === null ? {} : { detail: String(detail) })),
    importPlans: (uploads: PlanUpload[], choices: PlanChoices, shown: string) =>
      request<PlansImported>('POST', `/admin/study-plans/import`, plansForm(uploads, choices, { token: shown })),
    semesters: () => request<AdminSemester[]>('GET', '/admin/offer/semesters'),
    activate: (id: number) => request<unknown>('POST', `/admin/offer/semesters/${id}/activate`),
    missingCredits: (q: string) => request<{ total: number; items: { internalCode: string; name: string }[] }>(
      'GET', `/admin/subjects/missing-credits?${new URLSearchParams({ q })}`),
    setCredits: (items: CreditItem[]) =>
      request<{ updated: number; notFound: string[] }>('PUT', '/admin/subjects/credits', { items }),
  },
};
