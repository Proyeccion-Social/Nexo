import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

/** Carpeta de la interfaz web, relativa a dist/ para que funcione igual compilada. */
export const WEB_ROOT = fileURLToPath(new URL('../public/app/', import.meta.url));

/** Prefijo de toda la API (D026); /ping queda en la raíz como health. */
export const API_PREFIX = 'api/v1';

/** Configuración compartida por el arranque real y las pruebas. */
export function configureApplication(app: INestApplication): INestApplication {
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'ping', method: RequestMethod.GET }] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  SwaggerModule.setup('api', app, SwaggerModule.createDocument(app,
    new DocumentBuilder().setTitle('Nexo API').setVersion('1.0').addBearerAuth().build()));
  // Interfaz navegable en /app/; GET / conserva su 404 (R027).
  (app as NestExpressApplication).useStaticAssets(WEB_ROOT, { prefix: '/app/', index: 'index.html', fallthrough: true });
  app.enableShutdownHooks();
  return app;
}

export async function createApplication(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { abortOnError: false });
  return configureApplication(app);
}
