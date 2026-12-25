import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import type { Mail, Mailer } from './mailer.js';

/** Lo único que se usa del cliente de SQS; las pruebas pasan un doble. */
export interface QueueClient {
  send(command: SendMessageCommand): Promise<unknown>;
}

/** Publica en la cola que consume la función de correo de Atlas (SES). No registra nada del mensaje. */
export class SqsMailer implements Mailer {
  constructor(private readonly queueUrl: string,
    private readonly client: QueueClient = new SQSClient({ region: process.env.AWS_REGION || 'us-east-1' })) {}

  async send({ to, subject, html }: Mail): Promise<void> {
    await this.client.send(new SendMessageCommand({ QueueUrl: this.queueUrl, MessageBody: JSON.stringify({ to, subject, html }) }));
  }
}
