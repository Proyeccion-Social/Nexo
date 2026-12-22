import { existsSync } from 'node:fs';
import { validateEnv } from './config/env.js';

function readPort(): number {
  const value = process.env.PORT ?? '3000';
  const port = Number(value);

  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return port;
}

async function bootstrap(): Promise<void> {
  // El .env solo se usa fuera de las pruebas y nunca pisa variables ya definidas.
  if (process.env.NODE_ENV !== 'test' && existsSync('.env')) process.loadEnvFile('.env');
  // La configuración se valida antes de cargar la aplicación para fallar con un mensaje claro (D024).
  validateEnv(process.env);
  const port = readPort();
  const { createApplication } = await import('./app.js');
  const app = await createApplication();

  try {
    await app.listen(port);
  } catch (error) {
    await app.close();
    throw error;
  }
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start application:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
