import { Controller, Get, NotFoundException, Param, ParseIntPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { CatalogRepository } from './catalog.repository.js';
import type { CampusView, PlanSubjectView, SemesterView, StudyPlanView } from './catalog.types.js';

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
  @ApiOperation({ summary: 'Pensum de un plan con créditos, SNIES, tipo de electiva y prerrequisitos informativos' })
  @ApiNotFoundResponse({ description: 'Plan inexistente.' })
  async planSubjects(@Param('id', ParseIntPipe) id: number): Promise<PlanSubjectView[]> {
    if (!(await this.catalog.findStudyPlan(id))) throw new NotFoundException('Plan de estudios no encontrado');
    const [subjects, prerequisites] = await Promise.all([this.catalog.listPlanSubjects(id), this.catalog.listPrerequisites(id)]);
    return subjects.map((subject) => ({ ...subject, prerequisites: prerequisites.get(subject.id) ?? [] }));
  }
}
