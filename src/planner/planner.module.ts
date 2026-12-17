import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PlannerValidationController, SchedulesController } from './planner.controller.js';
import { PlannerService } from './planner.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [PlannerValidationController, SchedulesController],
  providers: [PlannerService],
})
export class PlannerModule {}
