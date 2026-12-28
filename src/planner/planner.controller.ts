import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put, Query, Req, UseFilters } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiNoContentResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AllowUnverified } from '../auth/allow-unverified.decorator.js';
import { Public } from '../auth/public.decorator.js';
import type { AuthenticatedUser } from '../auth/login.service.js';
import {
  AddGroupDto, AddSubjectDto, BlockDto, ChangeGroupDto, ContentsDto, CreateScheduleDto, GroupOptionsDto, GuestSelectableDto,
  OptionsQuery, SelectableDto, UpdateBlockDto, UpdateGroupDto, UpdateScheduleDto, UpdateSubjectDto, ValidatePlanDto,
} from './planner.dto.js';
import { PlannerErrorFilter } from './planner.errors.js';
import { PlannerService } from './planner.service.js';
import type { GroupOptionView, ScheduleSummary, ScheduleView, SelectableView } from './planner.types.js';

type AuthRequest = { user: AuthenticatedUser };
// Al declarar cualquier respuesta de una ruta, Swagger deja de mostrar la exitosa: hay que declararla también.
const CONFLICT = 'Regla académica incumplida: SCHEDULE_LIMIT_REACHED, CREDIT_LIMIT_EXCEEDED, SCHEDULE_CONFLICT, '
  + 'SUBJECT_ALREADY_IN_SCHEDULE, SUBJECT_LIMIT_REACHED, SEMESTER_CLOSED o GROUP_NOT_IN_SEMESTER.';
const CLOSED = 'SEMESTER_CLOSED: el horario es de otro semestre.';
const UPDATED = 'El horario completo, ya con el cambio.';
const OPTIONS = 'Los grupos, cada uno con su status, su reason, la regla que lo impide y con qué se cruza. Con sedes, cada clase trae campusStatus: '
  + 'REQUESTED, OTHER o UNKNOWN; sin ellas es null.';
const COUNTED = 'Por materia, en el orden pedido: total, selectable (cuenta el grupo elegido) y blockedBy, la regla que los impide todos. '
  + 'Una sin grupos en el semestre trae total 0.';

/**
 * Rutas públicas del modo invitado (HOR-01). El navegador envía el horario completo en cada solicitud y aquí no
 * se guarda nada; por eso responden 200 aunque sean POST.
 */
@ApiTags('planner')
@Controller('planner')
@UseFilters(PlannerErrorFilter)
export class PlannerValidationController {
  constructor(private readonly planner: PlannerService) {}

  @Post('validate')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Validar un horario sin sesión ni persistencia (HOR-01)',
    description: 'Un horario que incumple reglas también responde 200, con valid en falso y todas las violaciones.' })
  @ApiOkResponse({ description: 'Créditos y su estado, cruces y reglas incumplidas.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos, grupos inexistentes o materias que no se ofrecen en el semestre.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  validate(@Body() input: ValidatePlanDto) {
    return this.planner.validate(input);
  }

  @Post('options')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Grupos de una asignatura y si cada uno se puede elegir, sin sesión ni persistencia (R035)' })
  @ApiOkResponse({ description: OPTIONS })
  @ApiBadRequestResponse({ description: 'Datos inválidos, grupos inexistentes o materias que no se ofrecen en el semestre.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  options(@Body() input: GroupOptionsDto): Promise<GroupOptionView[]> {
    return this.planner.guestGroupOptions(input);
  }

  @Post('selectable')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Cuántos grupos de cada materia se pueden elegir, sin sesión ni persistencia (R174)' })
  @ApiOkResponse({ description: COUNTED })
  @ApiBadRequestResponse({ description: 'Datos inválidos, grupos inexistentes o materias que no se ofrecen en el semestre.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  selectable(@Body() input: GuestSelectableDto): Promise<SelectableView[]> {
    return this.planner.guestSelectable(input);
  }
}

/** Horarios de la cuenta que inició sesión. El dueño sale siempre del token, nunca de la solicitud (R023). */
@ApiTags('schedules')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiBadRequestResponse({ description: 'Datos inválidos.' })
@ApiNotFoundResponse({ description: 'Horario, grupo o bloque inexistente o ajeno.' })
@Controller('schedules')
@UseFilters(PlannerErrorFilter)
export class SchedulesController {
  constructor(private readonly planner: PlannerService) {}

  @Get()
  @ApiOperation({ summary: 'Horarios propios de todos los semestres (histórico incluido)' })
  list(@Req() request: AuthRequest): Promise<ScheduleSummary[]> {
    return this.planner.list(request.user.id);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Crear un horario en el semestre activo (máximo 5)' })
  @ApiCreatedResponse({ description: 'El horario creado, vacío.' })
  @ApiNotFoundResponse({ description: 'No hay un semestre activo.' })
  @ApiConflictResponse({ description: CONFLICT })
  create(@Req() request: AuthRequest, @Body() input: CreateScheduleDto): Promise<ScheduleView> {
    return this.planner.create(request.user.id, input);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar un horario propio' })
  get(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number): Promise<ScheduleView> {
    return this.planner.get(request.user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cambiar nombre o notas' })
  @ApiOkResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  update(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: UpdateScheduleDto): Promise<ScheduleView> {
    return this.planner.update(request.user.id, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un horario del semestre activo' })
  @ApiNoContentResponse({ description: 'Eliminado con todo su contenido.' })
  @ApiConflictResponse({ description: CONFLICT })
  async remove(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.planner.remove(request.user.id, id);
  }

  @Post(':id/duplicate')
  @HttpCode(201)
  @ApiOperation({ summary: 'Duplicar un horario del semestre activo (R171)',
    description: 'La copia lleva las materias, los grupos, los colores, los bloques y las notas, y cuenta para el máximo de cinco.' })
  @ApiCreatedResponse({ description: 'La copia, con el nombre «Copia de» y el original.' })
  @ApiConflictResponse({ description: 'SCHEDULE_LIMIT_REACHED o SEMESTER_CLOSED.' })
  duplicate(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number): Promise<ScheduleView> {
    return this.planner.duplicate(request.user.id, id);
  }

  @Put(':id/contents')
  @ApiOperation({ summary: 'Reemplazar todas las materias y los bloques, en una sola operación (R038)',
    description: 'Se guarda completo o no se guarda nada. Las materias quedan en el orden en que llegan.' })
  @ApiOkResponse({ description: UPDATED })
  @ApiBadRequestResponse({ description: 'Datos inválidos, o un grupo es de otra asignatura.' })
  @ApiNotFoundResponse({ description: 'Horario ajeno o inexistente, grupo inexistente, o materia que no se ofrece en el semestre.' })
  @ApiConflictResponse({ description: `SCHEDULE_CHANGED si la versión no es la actual. ${CONFLICT}` })
  replaceContents(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: ContentsDto): Promise<ScheduleView> {
    return this.planner.replaceContents(request.user.id, id, input);
  }

  @Post(':id/subjects')
  @ApiOperation({ summary: 'Agregar una materia sin elegirle grupo (R170)' })
  @ApiCreatedResponse({ description: UPDATED })
  @ApiNotFoundResponse({ description: 'Horario ajeno o inexistente, o materia que no se ofrece en su semestre.' })
  @ApiConflictResponse({ description: 'SUBJECT_ALREADY_IN_SCHEDULE, SUBJECT_LIMIT_REACHED o SEMESTER_CLOSED.' })
  addSubject(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: AddSubjectDto): Promise<ScheduleView> {
    return this.planner.addSubject(request.user.id, id, input);
  }

  @Patch(':id/subjects/:subjectId')
  @ApiOperation({ summary: 'Cambiar el color de una materia, con grupo o sin él' })
  @ApiOkResponse({ description: UPDATED })
  @ApiNotFoundResponse({ description: 'Horario ajeno o inexistente, o materia que no está en él.' })
  @ApiConflictResponse({ description: CLOSED })
  updateSubject(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number, @Body() input: UpdateSubjectDto): Promise<ScheduleView> {
    return this.planner.updateSubject(request.user.id, id, subjectId, input.color);
  }

  @Delete(':id/subjects/:subjectId')
  @ApiOperation({ summary: 'Quitar una materia, con grupo o sin él' })
  @ApiOkResponse({ description: UPDATED })
  @ApiNotFoundResponse({ description: 'Horario ajeno o inexistente, o materia que no está en él.' })
  @ApiConflictResponse({ description: CLOSED })
  removeSubject(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number): Promise<ScheduleView> {
    return this.planner.removeSubject(request.user.id, id, subjectId);
  }

  @Post(':id/groups')
  @ApiOperation({ summary: 'Agregar un grupo ofertado' })
  @ApiCreatedResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  addGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: AddGroupDto): Promise<ScheduleView> {
    return this.planner.addGroup(request.user.id, id, input);
  }

  @Get(':id/subjects/:subjectId/groups')
  @ApiOperation({ summary: 'Grupos de una asignatura y si cada uno se puede elegir en el horario (R035)',
    description: 'La asignatura puede no estar en el horario. status: CHOSEN, AVAILABLE o BLOCKED, con su reason.' })
  @ApiOkResponse({ description: OPTIONS })
  groupOptions(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number, @Query() { campusId }: OptionsQuery): Promise<GroupOptionView[]> {
    return this.planner.groupOptions(request.user.id, id, subjectId, campusId?.map(Number));
  }

  // Es POST pero solo lee: una cuenta anterior sin correo confirmado también puede ver sus horarios.
  @Post(':id/selectable')
  @AllowUnverified()
  @HttpCode(200)
  @ApiOperation({ summary: 'Cuántos grupos de cada materia se pueden elegir en el horario (R174)',
    description: 'No guarda nada: es POST porque la lista de materias puede ser larga.' })
  @ApiOkResponse({ description: COUNTED })
  selectable(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number, @Body() input: SelectableDto): Promise<SelectableView[]> {
    return this.planner.selectable(request.user.id, id, input.candidateIds);
  }

  @Put(':id/subjects/:subjectId/group')
  @ApiOperation({ summary: 'Cambiar el grupo de una asignatura sin quitarla, o elegirlo si no tenía (R035, R170)' })
  @ApiOkResponse({ description: UPDATED })
  @ApiBadRequestResponse({ description: 'Datos inválidos, o el grupo es de otra asignatura.' })
  @ApiConflictResponse({ description: CONFLICT })
  changeGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number, @Body() input: ChangeGroupDto): Promise<ScheduleView> {
    return this.planner.changeGroup(request.user.id, id, subjectId, input);
  }

  @Delete(':id/subjects/:subjectId/group')
  @ApiOperation({ summary: 'Sacar una materia del calendario: queda en el horario, sin grupo (R170)' })
  @ApiOkResponse({ description: UPDATED })
  @ApiNotFoundResponse({ description: 'Horario ajeno o inexistente, o materia que no está en él.' })
  @ApiConflictResponse({ description: CLOSED })
  releaseGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number): Promise<ScheduleView> {
    return this.planner.releaseGroup(request.user.id, id, subjectId);
  }

  @Patch(':id/groups/:groupId')
  @ApiOperation({ summary: 'Cambiar el color de un grupo' })
  @ApiOkResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  updateGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('groupId', ParseIntPipe) groupId: number, @Body() input: UpdateGroupDto): Promise<ScheduleView> {
    return this.planner.updateGroup(request.user.id, id, groupId, input.color);
  }

  @Delete(':id/groups/:groupId')
  @ApiOperation({ summary: 'Quitar un grupo' })
  @ApiOkResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  removeGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('groupId', ParseIntPipe) groupId: number): Promise<ScheduleView> {
    return this.planner.removeGroup(request.user.id, id, groupId);
  }

  @Post(':id/blocks')
  @ApiOperation({ summary: 'Agregar un bloque manual' })
  @ApiCreatedResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  addBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: BlockDto): Promise<ScheduleView> {
    return this.planner.addBlock(request.user.id, id, input);
  }

  @Patch(':id/blocks/:blockId')
  @ApiOperation({ summary: 'Mover o editar un bloque manual' })
  @ApiOkResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  updateBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('blockId', ParseIntPipe) blockId: number, @Body() input: UpdateBlockDto): Promise<ScheduleView> {
    return this.planner.updateBlock(request.user.id, id, blockId, input);
  }

  @Delete(':id/blocks/:blockId')
  @ApiOperation({ summary: 'Eliminar un bloque manual' })
  @ApiOkResponse({ description: UPDATED })
  @ApiConflictResponse({ description: CONFLICT })
  removeBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('blockId', ParseIntPipe) blockId: number): Promise<ScheduleView> {
    return this.planner.removeBlock(request.user.id, id, blockId);
  }
}
