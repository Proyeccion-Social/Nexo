import type { Mail } from './mailer.js';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ENTITIES[char]);

/** Texto plano del HTML propio de estas plantillas: un párrafo por línea. */
export function textOf(html: string): string {
  return html.replace(/<\/p>/g, '\n').replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (entity) => Object.keys(ENTITIES).find((char) => ENTITIES[char] === entity) ?? entity)
    .trim();
}

const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`;
const link = (url: string) => `<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`;
const mail = (to: string, subject: string, ...parts: string[]): Mail =>
  ({ to, subject, html: [...parts, paragraph('Nexo no es un servicio oficial de la universidad.')].join('') });

export const verificationMail = (to: string, url: string): Mail => mail(to, 'Nexo: confirma tu correo',
  paragraph('Confirma que este correo es tuyo con el siguiente enlace. Sirve una sola vez y vence en 24 horas como máximo.'), link(url),
  paragraph('Si no creaste una cuenta en Nexo, ignora este mensaje.'));

export const resetMail = (to: string, url: string): Mail => mail(to, 'Nexo: define una contraseña nueva',
  paragraph('Para definir una contraseña nueva usa el siguiente enlace. Sirve una sola vez y vence en 1 hora como máximo.'), link(url),
  paragraph('Si no lo pediste, ignora este mensaje: tu contraseña no cambia.'));

export const existingAccountMail = (to: string, appUrl: string, verifyUrl?: string): Mail => mail(to, 'Nexo: ya tienes una cuenta',
  paragraph('Alguien intentó registrar este correo, que ya tiene una cuenta. Ingresa o, si olvidaste la contraseña, recupérala.'),
  link(appUrl),
  ...(verifyUrl ? [paragraph('Tu cuenta aún no está verificada. Puedes confirmarla con este enlace:'), link(verifyUrl)] : []));

export const studentCodeInUseMail = (to: string, appUrl: string, supportEmail?: string): Mail => mail(to, 'Nexo: tu código estudiantil ya está en uso',
  paragraph('No se creó la cuenta porque el código estudiantil que escribiste ya está en uso.'),
  paragraph('Si ya tienes cuenta, ingresa o recupera la contraseña con el correo que usaste entonces.'), link(appUrl),
  paragraph('Si esa otra cuenta nunca se verificó, el código se libera en 24 horas y podrás registrarte de nuevo.'),
  ...(supportEmail ? [paragraph(`Si nada de esto aplica, escribe a ${supportEmail}.`)] : []));
