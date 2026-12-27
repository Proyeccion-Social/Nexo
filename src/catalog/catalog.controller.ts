import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { PrerequisitesQuery } from './catalog.dto.js';
import { CatalogRepository } from './catalog.repository.js';
import type { CampusView, PlanPrerequisitesView, PlanSubjectView, SemesterView, StudyPlanListItem } from './catalog.types.js';

@ApiTags('catalog')
@ApiServiceUnavailableResponse({ description: 'La conexión a PostgreSQL no está configurada.' })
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
  @ApiOperation({ summary: 'Carreras y sus planes de estudio, con las sedes donde tienen clases',
    description: 'Lista plana. number null es la carrera completa; enseguida van sus planes, el vigente primero.' })
  @ApiQuery({ name: 'semesterId', required: false, description: 'Semestre del que salen las sedes; por defecto el activo.' })
  @ApiOkResponse({ description: 'id, code, name, faculty, number, current, incompleteTo y campusIds, vacía si no se conoce ninguna.' })
  @ApiBadRequestResponse({ description: 'semesterId no es un número.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente.' })
  async studyPlans(@Query('semesterId', new ParseIntPipe({ optional: true })) semesterId?: number): Promise<StudyPlanListItem[]> {
    const semester = semesterId === undefined ? await this.catalog.activeSemester() : await this.catalog.findSemester(semesterId);
    if (semesterId !== undefined && !semester) throw new NotFoundException('Semestre no encontrado');
    // Sin semestre activo se listan igual, sin sedes.
    return this.catalog.listStudyPlans(semester?.id ?? null);
  }

  @Get('study-plans/:id/subjects')
  @ApiOperation({ summary: 'Materias de un plan o de una carrera, con créditos, SNIES, tipo y prerrequisitos informativos',
    description: 'En una carrera completa mandan los datos de su plan vigente, si tiene uno solo.' })
  @ApiOkResponse({ description: 'id, internalCode, sniesCode, name, credits (0 es sin registrar), electiveType y level (null si no se conocen o los planes no '
    + 'coinciden) y prerequisites, vacía si no hay datos.' })
  @ApiBadRequestResponse({ description: 'El id no es un número.' })
  @ApiNotFoundResponse({ description: 'Plan inexistente.' })
  async planSubjects(@Param('id', ParseIntPipe) id: number): Promise<PlanSubjectView[]> {
    if (!(await this.catalog.findStudyPlan(id))) throw new NotFoundException('Plan de estudios no encontrado');
    const [subjects, prerequisites] = await Promise.all([this.catalog.listPlanSubjects(id), this.catalog.listPrerequisites(id)]);
    return subjects.map((subject) => ({ ...subject, prerequisites: prerequisites.get(subject.id) ?? [] }));
  }

  @Get('subjects/:id/prerequisites')
  @ApiOperation({ summary: 'Prerrequisitos informativos de una materia en uno o varios planes (R179)',
    description: 'En una carrera completa, solo los que coinciden en sus planes, como en study-plans/:id/subjects.' })
  @ApiOkResponse({ description: 'Un elemento por plan con su lista. Los planes sin prerrequisitos registrados para la materia no salen: '
    + 'no quiere decir que no los tenga.' })
  @ApiBadRequestResponse({ description: 'El id no es un número, o falta studyPlanId o no es válido.' })
  @ApiNotFoundResponse({ description: 'Materia inexistente.' })
  async prerequisites(@Param('id', ParseIntPipe) id: number, @Query() query: PrerequisitesQuery): Promise<PlanPrerequisitesView[]> {
    if (!(await this.catalog.subjectExists(id))) throw new NotFoundException('Asignatura no encontrada');
    return this.catalog.subjectPrerequisites(id, query.studyPlanId.map(Number));
  }
}
