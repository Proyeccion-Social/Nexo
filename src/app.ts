import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { RequestMethod, type INestApplication } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { trustProxyHops } from './config/env.js';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

/** Prefijo de toda la API (D026); /ping queda en la raíz como health. */
export const API_PREFIX = 'api/v1';

/** Configuración compartida por el arranque real y las pruebas. */
export function configureApplication(app: INestApplication): INestApplication {
  (app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): void }).set('trust proxy', trustProxyHops(process.env));
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'ping', method: RequestMethod.GET }] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  SwaggerModule.setup('api', app, SwaggerModule.createDocument(app,
    new DocumentBuilder().setTitle('Nexo API').setVersion('1.0').addBearerAuth().build()));
  app.enableShutdownHooks();
  return app;
}

/** Aplicación lista para escuchar. Si algo falla al armarla, lanza el error en vez de cerrar el proceso. */
export async function createApplication(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  return configureApplication(app);
}
