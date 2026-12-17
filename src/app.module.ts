import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { PlannerModule } from './planner/planner.module.js';
import { ProgressModule } from './progress/progress.controller.js';
import { OfferModule } from './offer/offer.module.js';

@Module({ imports: [DatabaseModule, HealthModule, AuthModule, CatalogModule, PlannerModule, ProgressModule, OfferModule] })
export class AppModule {}
