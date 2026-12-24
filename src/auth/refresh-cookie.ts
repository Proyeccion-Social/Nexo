import { UnsupportedMediaTypeException } from '@nestjs/common';
import { profileOf } from '../config/env.js';
import { SESSION_DAYS } from './session.service.js';

export const REFRESH_COOKIE = 'nexo_refresh';

/** Sin `Secure` en local: WebKit no guarda cookies `Secure` por HTTP (D070). */
export function refreshCookieOptions(env: Record<string, unknown> = process.env) {
  return { httpOnly: true, sameSite: 'lax' as const, path: '/api/v1/auth',
    secure: profileOf(env) === 'production', maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 };
}

export function readRefreshCookie(header: string | undefined): string | undefined {
  return header?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${REFRESH_COOKIE}=`))?.slice(REFRESH_COOKIE.length + 1);
}

/**
 * Las rutas que se autentican con la cookie exigen JSON: un formulario de otro subdominio, que
 * `SameSite=Lax` no frena, no puede enviarlo sin un permiso CORS que no se concede (D071).
 */
export function requireJson(contentType: string | undefined): void {
  if (!/^application\/json\s*(;|$)/i.test(contentType ?? '')) {
    throw new UnsupportedMediaTypeException('Se requiere Content-Type: application/json');
  }
}

/** Lo que las rutas de sesión usan de Express. */
export interface CookieRequest { ip?: string; headers: { cookie?: string; 'content-type'?: string } }
export interface CookieResponse {
  cookie(name: string, value: string, options: object): unknown;
  clearCookie(name: string, options: object): unknown;
  status(code: number): unknown;
}
