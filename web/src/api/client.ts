import type {
  AdminReport, AdminReportDetail, AdminSemester, Campus, Conflict, Contents, CreditItem, GroupCount, GroupOption, ImportJob, NewBlock,
  NewReport, OfferedSubject, Page, PlanPrerequisites, PlansImported, PlansPreview, Report, ReportStatus, ReportType, Schedule, ScheduleSummary, Semester, SlotTime,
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
  /** Cada motivo por separado, para ponerlo junto a su campo. */
  readonly messages: string[];

  constructor(status: number, body: ErrorBody | null) {
    // Dos reglas pueden decir lo mismo: se escribe una vez.
    const message = Array.isArray(body?.message) ? [...new Set(body.message)].join('. ') : body?.message;
    super(message || 'El servidor no responde. Inténtalo de nuevo.');
    this.status = status;
    this.code = body?.code ?? null;
    this.conflicts = body?.conflicts ?? [];
    this.messages = [body?.message ?? []].flat();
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
  /** Lo olvida solo en esta pestaña: la marca es de todas. */
  drop: (): void => { accessToken = null; },
  /** Este navegador inició una sesión y no la ha cerrado. */
  saved: (): boolean => localStorage.getItem(SESSION_KEY) !== null,
};

let onUnauthorized: (replaced?: boolean) => void = () => {};
let onRenewed = (): void => {};

/**
 * Define qué hacer cuando el servidor deja de aceptar la sesión. Al llamarla, el token ya está borrado. `replaced` es cierto si la
 * cookie ya es de otra persona, que ingresó en otra pestaña: esa sesión sigue valiendo. `renewed` se llama cuando la cookie sigue siendo de la
 * misma persona.
 */
export function handleUnauthorized(callback: (replaced?: boolean) => void, renewed = (): void => {}): void {
  onUnauthorized = callback;
  onRenewed = renewed;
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

/**
 * Las pestañas de un navegador comparten la cookie: la usan de una en una. Así la respuesta tardía de una sesión que ya venció no borra
 * la cookie de la que se acaba de iniciar.
 */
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
    const { accessToken: next } = dataOf<{ accessToken: string }>(answer);
    if (previous && ownerOf(previous) !== ownerOf(next)) {
      // En otra pestaña ingresó otra persona: esta no sigue con su cuenta sin decirlo.
      accessToken = null;
      onUnauthorized(true);
      return false;
    }
    token.set(next);
    onRenewed();
    return true;
  }).finally(() => { renewal = null; });
  return renewal;
}

/** El cuerpo de la respuesta. Lanza ApiError si el servidor no aceptó lo que se envió. */
function dataOf<T>({ ok, status, data }: Awaited<ReturnType<typeof send>>): T {
  if (!ok) throw new ApiError(status, data as ErrorBody | null);
  return data as T;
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
  return dataOf(answer);
}

/**
 * Para las rutas que cambian la cookie de la sesión: esperan su turno entre las pestañas. Un 401 es de lo que se envió, y no se renueva:
 * la renovación espera el mismo turno.
 */
function requestInTurn<T>(path: string, body: unknown, method = 'POST', bearer: string | null = null): Promise<T> {
  return withSessionLock(async () => dataOf<T>(await send(method, path, body, bearer)));
}

export type Band = 'MANANA' | 'TARDE' | 'NOCHE';
/** OBLIGATORIA es la que en las materias llega como NINGUNA. */
export type SearchType = 'OBLIGATORIA' | 'INTRINSECA' | 'EXTRINSECA' | 'PROPEDEUTICA';

/** Filtros de la búsqueda; una lista o un texto vacíos es «sin filtrar». Dentro de una lista basta con cumplir una opción. */
export interface Search {
  q: string;
  campusIds: number[];
  studyPlanIds: number[];
  /** Solo grupos que no se cruzan con el horario. */
  fits: boolean;
  /** Todas las clases del grupo son en estos días, y en estas franjas. */
  days: number[];
  bands: Band[];
  /** Solo valen con un plan elegido. */
  types: SearchType[];
  teacher: string;
  /** Código completo, «020-81», o solo su número. */
  group: string;
  faculties: string[];
}
/** Una página de resultados y cuántos hay en total. */
export interface Found {
  items: OfferedSubject[];
  totals: { subjects: number; groups: number };
  /** Lo que hay que enviar para la página siguiente; null si esta es la última. */
  nextCursor: string | null;
}
/** Horario con el que se compara la oferta: el id de uno guardado, o el contenido del de un invitado. */
export type Compared = number | GuestPlan;

/** Bloques de un invitado como los espera la API: sin id ni color. */
export type GuestSlots = (SlotTime & { label: string })[];
/** Horario de un invitado como lo espera la API, que no guarda nada. */
export interface GuestPlan {
  groupIds: number[];
  /** Materias sin grupo. */
  subjectIds: number[];
  blocks: GuestSlots;
}

/** Materias que trae cada página de la búsqueda. */
export const PAGE_SIZE = 30;
/** La API lee hasta seis palabras del docente y rechaza más: las demás no se envían. */
const MAX_WORDS = 6;

interface SearchOptions {
  /** Con él, cada materia dice cuántos de sus grupos se pueden elegir. */
  compared?: Compared | null;
  /** De la página anterior. */
  cursor?: string | null;
  limit?: number;
  /** Busca solo entre esas materias. */
  subjectIds?: number[];
}

/** Los filtros que están puestos, y con qué horario se comparan. */
function searchQuery(search: Partial<Search>, { compared = null, cursor = null, limit = PAGE_SIZE, subjectIds = [] }: SearchOptions): string {
  const { q = '', campusIds = [], studyPlanIds = [], fits = false, days = [], bands = [], types = [], teacher = '', group = '', faculties = [] } = search;
  const plan = typeof compared === 'object' ? compared : null;
  // Un horario de invitado sin nada no se puede enviar, y tampoco descartaría ningún grupo.
  const comparing = plan ? plan.groupIds.length + plan.subjectIds.length + plan.blocks.length > 0 : compared !== null;
  const given = {
    limit, q: q.trim(), campusId: campusIds, studyPlanId: studyPlanIds, days, bands, type: types, group, faculty: faculties, subjectId: subjectIds,
    teacher: teacher.trim().split(/\s+/).slice(0, MAX_WORDS).join(' '), cursor,
    scheduleId: typeof compared === 'number' ? compared : null,
    groupIds: plan?.groupIds, ungroupedIds: plan?.subjectIds,
    blocks: plan?.blocks.map(({ day, startHour, endHour }) => `${day}-${startHour}-${endHour}`),
    ...(comparing && { counts: true, onlyCompatible: fits }),
  };
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(given)) if (value !== null && String(value ?? '')) query.set(name, String(value));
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
    requestInTurn<{ accessToken: string }>('/auth/login', { email, password }),
  register: (input: { email: string; nickname: string; studentCode: string; password: string }) =>
    request<unknown>('POST', '/auth/register', input),
  me: () => request<User>('GET', '/auth/me'),
  logout: () => requestInTurn<null>('/auth/logout', {}),
  /** Devuelve la sesión si la cuenta era nueva, o null si ya existía antes de la verificación. */
  verify: (link: string, password?: string) =>
    requestInTurn<{ accessToken: string } | null>('/auth/verify', { token: link, password }),
  resendVerification: (email: string) => request<null>('POST', '/auth/verification', { email }),
  forgotPassword: (email: string) => request<null>('POST', '/auth/password/forgot', { email }),
  resetPassword: (link: string, password: string) =>
    requestInTurn<null>('/auth/password/reset', { token: link, password }),
  /** La respuesta borra la cookie: antes se renueva, para saber que todavía es de esta persona y no de quien ingresó en otra pestaña. */
  deleteAccount: async (password: string) => {
    if (!await renew()) throw new ApiError(401, { message: 'Tu sesión venció. Ingresa de nuevo.' });
    await requestInTurn<null>('/auth/me', { password }, 'DELETE', accessToken);
  },
  myStudyPlan: () => request<{ studyPlan: StudyPlan | null }>('GET', '/me/study-plan'),
  /** Quita las materias aprobadas que no sean de ese plan. */
  chooseStudyPlan: (studyPlanId: number) => request<unknown>('PUT', '/me/study-plan', { studyPlanId }),

  semesters: () => request<Semester[]>('GET', '/catalog/semesters'),
  campuses: () => request<Campus[]>('GET', '/catalog/campuses'),
  studyPlans: () => request<StudyPlan[]>('GET', '/catalog/study-plans'),
  searchSubjects: (search: Partial<Search>, options: SearchOptions = {}) => request<Found>('GET', `/catalog/subjects?${searchQuery(search, options)}`),
  /** Uno por cada plan que tenga prerrequisitos registrados para la materia. */
  prerequisites: (subjectId: number, studyPlanIds: number[]) =>
    request<PlanPrerequisites[]>('GET', `/catalog/subjects/${subjectId}/prerequisites?${new URLSearchParams({ studyPlanId: studyPlanIds.join() })}`),

  validate: (plan: GuestPlan) => request<Validation>('POST', '/planner/validate', plan),
  guestOptions: (subjectId: number, plan: GuestPlan, campusIds: number[] = []) =>
    request<GroupOption[]>('POST', '/planner/options', { subjectId, ...plan, ...(campusIds.length && { campusIds }) }),
  /** Cuántos grupos de cada materia se pueden elegir, en el orden pedido. Hasta 500 materias. */
  selectable: (compared: Compared, candidateIds: number[]) => (typeof compared === 'number'
    ? request<(GroupCount & { subjectId: number })[]>('POST', `/schedules/${compared}/selectable`, { candidateIds })
    : request<(GroupCount & { subjectId: number })[]>('POST', '/planner/selectable', { ...compared, candidateIds })),

  schedules: () => request<ScheduleSummary[]>('GET', '/schedules'),
  schedule: (id: number) => request<Schedule>('GET', `/schedules/${id}`),
  createSchedule: (name: string, notes: string) => request<Schedule>('POST', '/schedules', { name, notes }),
  updateNotes: (id: number, notes: string, leaving: boolean) => request<Schedule>('PATCH', `/schedules/${id}`, { notes }, leaving),
  updateSchedule: (id: number, changes: { name?: string; notes?: string }) =>
    request<Schedule>('PATCH', `/schedules/${id}`, changes),
  deleteSchedule: (id: number) => request<null>('DELETE', `/schedules/${id}`),
  duplicateSchedule: (id: number) => request<Schedule>('POST', `/schedules/${id}/duplicate`),
  /** Se guarda completo o no se guarda nada. */
  replaceContents: (id: number, contents: Contents) => request<Schedule>('PUT', `/schedules/${id}/contents`, contents),
  options: (id: number, subjectId: number, campusIds: number[] = []) =>
    request<GroupOption[]>('GET', `/schedules/${id}/subjects/${subjectId}/groups${campusIds.length ? `?campusId=${campusIds.join()}` : ''}`),
  /** Agrega una materia sin grupo. */
  addSubject: (id: number, subjectId: number, color: string) => request<Schedule>('POST', `/schedules/${id}/subjects`, { subjectId, color }),
  recolorSubject: (id: number, subjectId: number, color: string) =>
    request<Schedule>('PATCH', `/schedules/${id}/subjects/${subjectId}`, { color }),
  removeSubject: (id: number, subjectId: number) => request<Schedule>('DELETE', `/schedules/${id}/subjects/${subjectId}`),
  /** Cambia el grupo de una materia del horario, o le elige uno si no tenía. */
  changeGroup: (id: number, subjectId: number, groupId: number) =>
    request<Schedule>('PUT', `/schedules/${id}/subjects/${subjectId}/group`, { groupId }),
  /** Deja la materia en el horario, sin grupo. */
  releaseGroup: (id: number, subjectId: number) => request<Schedule>('DELETE', `/schedules/${id}/subjects/${subjectId}/group`),
  addGroup: (id: number, groupId: number, color: string) =>
    request<Schedule>('POST', `/schedules/${id}/groups`, { groupId, color }),
  updateBlock: (id: number, blockId: number, changes: Partial<NewBlock>) =>
    request<Schedule>('PATCH', `/schedules/${id}/blocks/${blockId}`, changes),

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
