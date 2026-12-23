import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PlannerModule } from '../planner/planner.module.js';
import { OfferSearchController } from './offer-search.controller.js';
import { OfferSearchRepository } from './offer-search.repository.js';
import { OfferSearchService } from './offer-search.service.js';

@Module({
  imports: [AuthModule, CatalogModule, PlannerModule],
  controllers: [OfferSearchController],
  providers: [OfferSearchService, OfferSearchRepository],
})
export class OfferSearchModule {}
