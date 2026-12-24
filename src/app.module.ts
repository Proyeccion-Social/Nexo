import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { PlannerModule } from './planner/planner.module.js';
import { ProgressModule } from './progress/progress.controller.js';
import { OfferModule } from './offer/offer.module.js';
import { OfferSearchModule } from './offer-search/offer-search.module.js';
import { FeedbackModule } from './feedback/feedback.module.js';

@Module({ imports: [
  ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env', ignoreEnvFile: process.env.NODE_ENV === 'test', validate: validateEnv }),
  DatabaseModule, HealthModule, AuthModule, CatalogModule, PlannerModule, ProgressModule, OfferModule, OfferSearchModule,
  FeedbackModule,
] })
export class AppModule {}
