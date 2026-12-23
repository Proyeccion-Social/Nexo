import { api, token } from '../api/client.ts';
import type { User } from '../api/types.ts';
import { createStore } from './store.ts';

/** `ready` es falso mientras se comprueba una sesión guardada. */
export const session = createStore<{ ready: boolean; user: User | null }>({ ready: false, user: null });

/** Recupera la sesión que quedó guardada en el navegador, si todavía vale. */
export async function loadUser(): Promise<void> {
  // Si el servidor no responde, el token se conserva para la próxima vez; un 401 ya lo borra el cliente.
  session.set({ ready: true, user: token.get() ? await api.me().catch(() => null) : null });
}

/** Ingresa. Si la API lo rechaza, lanza su mensaje para mostrarlo en el formulario. */
export async function login(email: string, password: string): Promise<void> {
  const { accessToken } = await api.login(email.trim(), password);
  token.set(accessToken);
  session.set({ user: await api.me() });
}

/** Crea la cuenta e ingresa con ella. */
export async function register(input: { email: string; nickname: string; studentCode: string; password: string }): Promise<void> {
  await api.register({ ...input, email: input.email.trim(), nickname: input.nickname.trim(), studentCode: input.studentCode.trim() });
  await login(input.email, input.password);
}

/**
 * Cierra la sesión en este navegador. La API no tiene cierre de sesión: el token deja de valer cuando vence.
 */
export function logout(): void {
  token.clear();
  session.set({ user: null });
}
