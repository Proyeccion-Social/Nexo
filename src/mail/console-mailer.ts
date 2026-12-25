import type { Mail, Mailer } from './mailer.js';
import { textOf } from './templates.js';

/** Solo en local: el mensaje, con su enlace, sale en la consola de la API. */
export class ConsoleMailer implements Mailer {
  constructor(private readonly write: (line: string) => void = console.log) {}

  async send({ to, subject, html }: Mail): Promise<void> {
    this.write(`\n--- Correo (local, no se envía) ---\nPara: ${to}\nAsunto: ${subject}\n\n${textOf(html)}\n-----------------------------------\n`);
  }
}
