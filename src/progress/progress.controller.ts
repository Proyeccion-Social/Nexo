import { BadRequestException, Body, Controller, Get, Inject, Injectable, Module, NotFoundException, Put, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiServiceUnavailableResponse, ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, Min } from 'class-validator';
import type { AuthenticatedUser } from '../auth/login.service.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { CatalogRepository } from '../catalog/catalog.repository.js';
import { planMembers } from '../catalog/plan-members.js';
import type { StudyPlanView } from '../catalog/catalog.types.js';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';

type Row = Record<string, unknown>;
type AuthRequest = { user: AuthenticatedUser };

export class StudyPlanSelectionDto {
  @ApiProperty({ description: 'Un plan o una carrera completa, de /catalog/study-plans.' }) @IsInt() @Min(1)
  studyPlanId!: number;
}

export class ApprovedSubjectsDto {
  @ApiProperty({ type: [Number], maxItems: 200 })
  @IsArray() @ArrayMaxSize(200) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  subjectIds!: number[];
}

/** Lo que eligió una cuenta: un plan o una carrera completa, y lo que ya aprobó de ahí. */
export interface StudyPlanState {
  /** null si todavía no ha elegido. */
  studyPlan: StudyPlanView | null;
  approvedSubjectIds: number[];
}

export interface ProgressView {
  /** null si no ha elegido plan: entonces lo demás es 0. */
  studyPlan: StudyPlanView | null;
  approvedCredits: number;
  totalCredits: number;
  /** De 0 a 100, con un decimal. Sale de los créditos. */
  percent: number;
  approvedSubjects: number;
  totalSubjects: number;
}

@Injectable()
export class ProgressService {
  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    private readonly catalog: CatalogRepository,
  ) {}

  async state(userId: string): Promise<StudyPlanState> {
    const [row] = await this.sql.query<Row>('SELECT study_plan_id FROM user_study_plans WHERE user_id = $1', [userId]);
    const studyPlan = row ? await this.catalog.findStudyPlan(Number(row.study_plan_id)) : null;
    const approved = await this.sql.query<Row>(
      'SELECT subject_id FROM user_approved_subjects WHERE user_id = $1 ORDER BY subject_id', [userId]);
    return { studyPlan, approvedSubjectIds: approved.map((r) => Number(r.subject_id)) };
  }

  /**
   * Cambiar de plan conserva solo las aprobadas que pertenecen al nuevo plan.
   *
   * @throws NotFoundException si el plan no existe.
   */
  async selectPlan(userId: string, studyPlanId: number): Promise<StudyPlanState> {
    await this.sql.transaction(async (tx) => {
      if (!(await this.catalog.findStudyPlan(studyPlanId, tx))) throw new NotFoundException('Plan de estudios no encontrado');
      await tx.query(`INSERT INTO user_study_plans (user_id, study_plan_id) VALUES ($1, $2)
        ON CONFLICT (user_id) DO UPDATE SET study_plan_id = EXCLUDED.study_plan_id, updated_at = now()`, [userId, studyPlanId]);
      await tx.query(`WITH ${planMembers('ARRAY[$2::bigint]')}
        DELETE FROM user_approved_subjects a WHERE a.user_id = $1
          AND NOT EXISTS (SELECT 1 FROM members m WHERE m.subject_id = a.subject_id)`, [userId, studyPlanId]);
    });
    return this.state(userId);
  }

  /**
   * Reemplaza las asignaturas aprobadas.
   *
   * @throws BadRequestException si no se ha elegido un plan o alguna no pertenece a él. Entonces no cambia nada.
   */
  async setApproved(userId: string, subjectIds: number[]): Promise<StudyPlanState> {
    await this.sql.transaction(async (tx) => {
      const [plan] = await tx.query<Row>('SELECT study_plan_id FROM user_study_plans WHERE user_id = $1 FOR UPDATE', [userId]);
      if (!plan) throw new BadRequestException('Primero elige tu plan de estudios');
      const inPlan = new Set((await this.catalog.listPlanSubjects(Number(plan.study_plan_id), tx)).map((s) => s.id));
      const outside = subjectIds.filter((id) => !inPlan.has(id));
      if (outside.length) throw new BadRequestException(`Asignaturas fuera del plan: ${outside.join(', ')}`);
      await tx.query('DELETE FROM user_approved_subjects WHERE user_id = $1', [userId]);
      if (subjectIds.length) {
        await tx.query(`INSERT INTO user_approved_subjects (user_id, subject_id)
          SELECT $1, unnest($2::bigint[])`, [userId, subjectIds]);
      }
    });
    return this.state(userId);
  }

  /** Créditos aprobados frente al total del plan, que es la suma de los de todas sus materias. */
  async progress(userId: string): Promise<ProgressView> {
    const { studyPlan, approvedSubjectIds } = await this.state(userId);
    if (!studyPlan) {
      return { studyPlan: null, approvedCredits: 0, totalCredits: 0, percent: 0, approvedSubjects: 0, totalSubjects: 0 };
    }
    const subjects = await this.catalog.listPlanSubjects(studyPlan.id);
    const approved = new Set(approvedSubjectIds);
    const totalCredits = subjects.reduce((sum, s) => sum + s.credits, 0);
    const done = subjects.filter((s) => approved.has(s.id));
    const approvedCredits = done.reduce((sum, s) => sum + s.credits, 0);
    return {
      studyPlan, approvedCredits, totalCredits,
      percent: totalCredits ? Math.round((approvedCredits / totalCredits) * 1000) / 10 : 0,
      approvedSubjects: done.length, totalSubjects: subjects.length,
    };
  }
}

@ApiTags('progress')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiServiceUnavailableResponse({ description: 'La conexión a PostgreSQL no está configurada.' })
@Controller('me')
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get('study-plan')
  @ApiOperation({ summary: 'Plan de estudios elegido y asignaturas aprobadas' })
  @ApiOkResponse({ description: 'studyPlan, como en /catalog/study-plans y sin campusIds, o null si no ha elegido, y approvedSubjectIds.' })
  studyPlan(@Req() request: AuthRequest): Promise<StudyPlanState> {
    return this.progressService.state(request.user.id);
  }

  @Put('study-plan')
  @ApiOperation({ summary: 'Elegir plan de estudios o carrera completa. Quita las aprobadas que no pertenecen a él' })
  @ApiOkResponse({ description: 'Lo mismo que GET /me/study-plan, con el cambio.' })
  @ApiBadRequestResponse({ description: 'studyPlanId no es un entero positivo.' })
  @ApiNotFoundResponse({ description: 'Plan inexistente.' })
  selectPlan(@Req() request: AuthRequest, @Body() input: StudyPlanSelectionDto): Promise<StudyPlanState> {
    return this.progressService.selectPlan(request.user.id, input.studyPlanId);
  }

  @Put('approved-subjects')
  @ApiOperation({ summary: 'Reemplazar las asignaturas aprobadas del plan' })
  @ApiOkResponse({ description: 'Lo mismo que GET /me/study-plan, con el cambio.' })
  @ApiBadRequestResponse({ description: 'Lista inválida, sin un plan elegido, o con asignaturas que no son de él.' })
  setApproved(@Req() request: AuthRequest, @Body() input: ApprovedSubjectsDto): Promise<StudyPlanState> {
    return this.progressService.setApproved(request.user.id, input.subjectIds);
  }

  @Get('progress')
  @ApiOperation({ summary: 'Progreso de créditos frente al total del plan' })
  @ApiOkResponse({ description: 'studyPlan, approvedCredits, totalCredits, percent, approvedSubjects y totalSubjects. Sin plan elegido, null y ceros.' })
  progress(@Req() request: AuthRequest): Promise<ProgressView> {
    return this.progressService.progress(request.user.id);
  }
}

@Module({
  imports: [CatalogModule],
  controllers: [ProgressController],
  providers: [ProgressService],
})
export class ProgressModule {}
