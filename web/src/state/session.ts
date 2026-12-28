import { api, renew, sessionExpired, token } from '../api/client.ts';
import type { User } from '../api/types.ts';
import { forgetAccountHistory } from './history.ts';
import { createStore } from './store.ts';

/** `ready` es falso mientras se comprueba una sesión guardada. */
export const session = createStore<{ ready: boolean; user: User | null }>({ ready: false, user: null });

/** Recupera la sesión que quedó en el navegador, si todavía vale. */
export async function loadUser(): Promise<void> {
  // La versión anterior guardaba aquí su token, que ya no sirve: hay que ingresar de nuevo.
  if (sessionStorage.getItem('nexo.token') !== null) {
    sessionStorage.removeItem('nexo.token');
    if (!token.saved()) sessionExpired();
  }
  // Un visitante no pide nada. Si el servidor no responde, la marca se conserva para la próxima vez.
  const renewed = token.saved() && await renew().catch(() => false);
  session.set({ ready: true, user: renewed ? await api.me().catch(() => null) : null });
}

async function start(accessToken: string): Promise<void> {
  token.set(accessToken);
  session.set({ ready: true, user: await api.me() });
}

/** Ingresa. Si la API lo rechaza, lanza su mensaje para mostrarlo en el formulario. */
export async function login(email: string, password: string): Promise<void> {
  const { accessToken } = await api.login(email.trim(), password);
  await start(accessToken);
}

/** Pide la cuenta. No ingresa: antes hay que confirmar el correo. */
export async function register(input: { email: string; nickname: string; studentCode: string; password: string }): Promise<void> {
  await api.register({ ...input, email: input.email.trim(), nickname: input.nickname.trim(), studentCode: input.studentCode.trim() });
}

/** Confirma el correo con el enlace. Devuelve si además quedó la sesión iniciada. */
export async function verifyEmail(link: string, password?: string): Promise<boolean> {
  const grant = await api.verify(link, password);
  if (grant) {
    await start(grant.accessToken);
    return true;
  }
  // Una cuenta anterior ya podía estar dentro: se vuelve a leer para quitar el aviso.
  if (session.get().user) await refreshUser();
  return false;
}

/** Vuelve a leer la cuenta: el correo pudo confirmarse en otra pestaña. */
export async function refreshUser(): Promise<void> {
  const fresh = await api.me();
  // Mientras tanto se pudo salir o entrar con otra cuenta.
  if (session.get().user?.id === fresh.id) session.set({ user: fresh });
}

/** Elimina la cuenta. El servidor ya cierra sus sesiones y borra la cookie. */
export async function deleteAccount(password: string): Promise<void> {
  await api.deleteAccount(password);
  token.clear();
  endSession();
}

/** La sesión dejó de valer: se actualiza la vista y se olvida lo que se podía deshacer en la cuenta. */
export function endSession(): void {
  session.set({ user: null });
  forgetAccountHistory();
}

/** Cierra la sesión aquí y en el servidor. */
export function logout(): void {
  token.clear();
  endSession();
  // Si no hay conexión, sin la marca este navegador no vuelve a usar la cookie.
  void api.logout().catch(() => {});
}
