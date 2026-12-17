import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Public } from '../auth/public.decorator.js';
import { CatalogRepository } from './catalog.repository.js';
import type { CampusView, OfferedSubject, SemesterView, StudyPlanView, SubjectInfo } from './catalog.types.js';

export class SubjectSearchQuery {
  @ApiPropertyOptional({ description: 'Palabras clave sobre nombre, código interno o SNIES.', maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Solo grupos con al menos una sesión en esta sede.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  campusId?: number;

  @ApiPropertyOptional({ description: 'Solo asignaturas del plan; agrega su tipo de electiva.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  studyPlanId?: number;

  @ApiPropertyOptional({ description: 'Semestre de la oferta; por defecto el activo.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  semesterId?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}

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

  @Get('subjects')
  @ApiOperation({ summary: 'Buscar asignaturas ofertadas con sus grupos y sesiones' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  async subjects(@Query() query: SubjectSearchQuery): Promise<OfferedSubject[]> {
    const semester = query.semesterId
      ? await this.catalog.findSemester(query.semesterId)
      : await this.catalog.activeSemester();
    if (!semester) throw new NotFoundException(query.semesterId ? 'Semestre no encontrado' : 'No hay un semestre activo');
    return this.catalog.searchOffer({ semesterId: semester.id, q: query.q, campusId: query.campusId,
      studyPlanId: query.studyPlanId, limit: query.limit ?? 30 });
  }
}
