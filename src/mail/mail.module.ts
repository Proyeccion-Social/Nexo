import { Module } from '@nestjs/common';
import { profileOf } from '../config/env.js';
import { ConsoleMailer } from './console-mailer.js';
import { MAILER, type Mailer } from './mailer.js';
import { SqsMailer } from './sqs-mailer.js';

/** El perfil decide: producción nunca puede caer en la consola. Las pruebas inyectan su propio doble. */
export function mailerFor(env: Record<string, string | undefined>): Mailer {
  const profile = profileOf(env);
  if (profile === 'production') return new SqsMailer(env.SQS_QUEUE_URL!);
  if (profile === 'local') return new ConsoleMailer();
  return { async send() {} };
}

@Module({
  providers: [{ provide: MAILER, useFactory: () => mailerFor(process.env) }],
  exports: [MAILER],
})
export class MailModule {}
