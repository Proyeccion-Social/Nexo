// R084: envío de correos por consola en local y por la cola en production.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConsoleMailer } from '../dist/mail/console-mailer.js';
import { mailerFor } from '../dist/mail/mail.module.js';
import { SqsMailer } from '../dist/mail/sqs-mailer.js';
import { existingAccountMail, studentCodeInUseMail, textOf, verificationMail } from '../dist/mail/templates.js';

const url = 'https://nexo.example.org/verificar#token=abc_123-XYZ';

test('SqsMailer publica to, subject y html en la cola, con un doble y sin llamar a AWS', async () => {
  const commands = [];
  const mailer = new SqsMailer('https://sqs.us-east-1.amazonaws.com/1/cola', { send: async (command) => { commands.push(command); } });
  const logged = [];
  const originals = ['log', 'info', 'warn', 'error', 'debug'].map((name) => [name, console[name]]);
  for (const [name] of originals) console[name] = (...args) => logged.push(args.join(' '));
  try {
    await mailer.send(verificationMail('a@udistrital.edu.co', url));
  } finally {
    for (const [name, original] of originals) console[name] = original;
  }
  assert.equal(commands.length, 1);
  assert.equal(commands[0].input.QueueUrl, 'https://sqs.us-east-1.amazonaws.com/1/cola');
  const body = JSON.parse(commands[0].input.MessageBody);
  assert.deepEqual(Object.keys(body), ['to', 'subject', 'html']);
  assert.equal(body.to, 'a@udistrital.edu.co');
  assert.ok(body.html.includes(url));
  assert.deepEqual(logged, []);
});

test('el HTML se escapa y el texto de consola muestra el enlace', async () => {
  const hostile = verificationMail('a@udistrital.edu.co', 'http://x/"><script>alert(1)</script>');
  assert.ok(!hostile.html.includes('<script>'));
  const lines = [];
  await new ConsoleMailer((line) => lines.push(line)).send(verificationMail('a@udistrital.edu.co', url));
  assert.ok(lines.join('').includes(url));
  assert.ok(lines.join('').includes('a@udistrital.edu.co'));
});

test('el perfil decide el mailer: production usa la cola y local la consola', () => {
  assert.ok(mailerFor({ NODE_ENV: 'production', SQS_QUEUE_URL: 'https://sqs.example/1' }) instanceof SqsMailer);
  assert.ok(mailerFor({ NODE_ENV: 'development' }) instanceof ConsoleMailer);
  assert.ok(!(mailerFor({ NODE_ENV: 'test' }) instanceof ConsoleMailer));
});

test('el aviso de código en uso omite el contacto si SUPPORT_EMAIL no está definido', () => {
  assert.ok(!textOf(studentCodeInUseMail('a@udistrital.edu.co', 'http://x').html).includes('escribe a'));
  assert.ok(textOf(studentCodeInUseMail('a@udistrital.edu.co', 'http://x', 'ayuda@example.org').html).includes('ayuda@example.org'));
  assert.ok(!existingAccountMail('a@udistrital.edu.co', 'http://x').html.includes('#token='));
});
