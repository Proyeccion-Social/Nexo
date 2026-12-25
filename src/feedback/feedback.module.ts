import { Module } from '@nestjs/common';
import { AdminReportsController, ReportsController } from './report.controller.js';
import { ReportRepository } from './report.repository.js';
import { ReportService } from './report.service.js';

@Module({
  controllers: [ReportsController, AdminReportsController],
  providers: [ReportService, ReportRepository],
})
export class FeedbackModule {}
