import { Controller, Get, NotFoundException, Param, ParseIntPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { CatalogRepository } from './catalog.repository.js';
import type { CampusView, SemesterView, StudyPlanView, SubjectInfo } from './catalog.types.js';

@ApiTags('catalog')
@Public()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogRepository) {}

  @Get('semesters')
  @ApiOperation({ summary: 'Semestres, con el activo marcado' })
  semesters(): Promise<SemesterView[]> {
    return this.catalog.listSemesters();
  }

  @Get('campuses')
  @ApiOperation({ summary: 'Sedes de la universidad' })
  campuses(): Promise<CampusView[]> {
    return this.catalog.listCampuses();
  }

  @Get('study-plans')
  @ApiOperation({ summary: 'Planes de estudio con facultad y versión ANTIGUO/NUEVO' })
  studyPlans(): Promise<StudyPlanView[]> {
    return this.catalog.listStudyPlans();
  }

  @Get('study-plans/:id/subjects')
  @ApiOperation({ summary: 'Pensum de un plan con créditos, SNIES y tipo de electiva' })
  @ApiNotFoundResponse({ description: 'Plan inexistente.' })
  async planSubjects(@Param('id', ParseIntPipe) id: number): Promise<SubjectInfo[]> {
    if (!(await this.catalog.findStudyPlan(id))) throw new NotFoundException('Plan de estudios no encontrado');
    return this.catalog.listPlanSubjects(id);
  }
}
