// Cliente HTTP de la API de Nexo (mismo origen).
const TOKEN_KEY = 'nexo.token';

export class ApiError extends Error {
  constructor(status, body) {
    const message = Array.isArray(body?.message) ? body.message.join('. ') : body?.message;
    super(message || `Error ${status}`);
    this.status = status;
    this.code = body?.code ?? null;
    this.conflicts = body?.conflicts ?? [];
  }
}

export const session = {
  get token() { return sessionStorage.getItem(TOKEN_KEY); },
  set token(value) {
    if (value) sessionStorage.setItem(TOKEN_KEY, value);
    else sessionStorage.removeItem(TOKEN_KEY);
  },
};

let onUnauthorized = () => {};
export function handleUnauthorized(callback) { onUnauthorized = callback; }

// Toda la API cuelga de /api/v1 (D026); aquí es el único lugar donde se escribe el prefijo.
const API_PREFIX = '/api/v1';

async function request(method, path, body) {
  const headers = {};
  const form = body instanceof FormData; // el navegador pone el boundary
  if (body !== undefined && !form) headers['content-type'] = 'application/json';
  if (session.token) headers.authorization = `Bearer ${session.token}`;
  const response = await fetch(`${API_PREFIX}${path}`, { method, headers, body: body === undefined || form ? body : JSON.stringify(body) });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (response.status === 401 && session.token) {
    session.token = null;
    onUnauthorized();
  }
  if (!response.ok) throw new ApiError(response.status, data);
  return data;
}

export const api = {
  // Sesión
  login: (email, password) => request('POST', '/auth/login', { email, password }),
  register: (input) => request('POST', '/auth/register', input),
  me: () => request('GET', '/auth/me'),
  // Catálogo público
  semesters: () => request('GET', '/catalog/semesters'),
  campuses: () => request('GET', '/catalog/campuses'),
  studyPlans: () => request('GET', '/catalog/study-plans'),
  planSubjects: (id) => request('GET', `/catalog/study-plans/${id}/subjects`),
  searchSubjects: (params) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== '') query.set(key, value);
    return request('GET', `/catalog/subjects?${query}`);
  },
  validate: (groupIds, blocks) => request('POST', '/planner/validate', { groupIds, blocks }),
  // Horarios
  schedules: () => request('GET', '/schedules'),
  schedule: (id) => request('GET', `/schedules/${id}`),
  createSchedule: (name, notes) => request('POST', '/schedules', { name, notes }),
  updateSchedule: (id, patch) => request('PATCH', `/schedules/${id}`, patch),
  deleteSchedule: (id) => request('DELETE', `/schedules/${id}`),
  addGroup: (id, groupId, color) => request('POST', `/schedules/${id}/groups`, { groupId, color }),
  updateGroup: (id, groupId, color) => request('PATCH', `/schedules/${id}/groups/${groupId}`, { color }),
  removeGroup: (id, groupId) => request('DELETE', `/schedules/${id}/groups/${groupId}`),
  addBlock: (id, block) => request('POST', `/schedules/${id}/blocks`, block),
  updateBlock: (id, blockId, patch) => request('PATCH', `/schedules/${id}/blocks/${blockId}`, patch),
  removeBlock: (id, blockId) => request('DELETE', `/schedules/${id}/blocks/${blockId}`),
  // Administración
  admin: {
    upload: (formData) => request('POST', '/admin/offer/imports', formData),
    job: (id) => request('GET', `/admin/offer/imports/${id}`),
    semesters: () => request('GET', '/admin/offer/semesters'),
    activate: (id) => request('POST', `/admin/offer/semesters/${id}/activate`),
    missingCredits: (q) => request('GET', `/admin/subjects/missing-credits?q=${encodeURIComponent(q)}`),
    setCredits: (items) => request('PUT', '/admin/subjects/credits', { items }),
  },
  // Progreso
  myPlan: () => request('GET', '/me/study-plan'),
  selectPlan: (studyPlanId) => request('PUT', '/me/study-plan', { studyPlanId }),
  setApproved: (subjectIds) => request('PUT', '/me/approved-subjects', { subjectIds }),
  progress: () => request('GET', '/me/progress'),
};
