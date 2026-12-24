export const MAILER = Symbol('MAILER');

/** Mensaje de la cola de correo: el mismo formato que publica Atlas (R084). */
export interface Mail {
  to: string;
  subject: string;
  html: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}
