export const MIN_RESPONSE_MS = Symbol('MIN_RESPONSE_MS');
export const DEFAULT_MIN_RESPONSE_MS = 600;

/**
 * Responde tras `ms` como mínimo, para que el tiempo no delate si un correo existe (D078).
 * El trabajo se espera siempre: una función de Vercel se congela al responder.
 */
export async function atLeast<T>(ms: number, work: () => Promise<T>): Promise<T> {
  const [result] = await Promise.allSettled([work(), new Promise((resolve) => setTimeout(resolve, ms))]);
  if (result.status === 'rejected') throw result.reason;
  return result.value;
}
