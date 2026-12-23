import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put, Req, UseFilters } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiNoContentResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import type { AuthenticatedUser } from '../auth/login.service.js';
import {
  AddGroupDto, BlockDto, ChangeGroupDto, CreateScheduleDto, GroupOptionsDto, UpdateBlockDto, UpdateGroupDto,
  UpdateScheduleDto, ValidatePlanDto,
} from './planner.dto.js';
import { PlannerErrorFilter } from './planner.errors.js';
import { PlannerService } from './planner.service.js';
import type { GroupOptionView, ScheduleSummary, ScheduleView } from './planner.types.js';

type AuthRequest = { user: AuthenticatedUser };
// Al declarar cualquier respuesta de una ruta, Swagger deja de mostrar la exitosa: hay que declararla también.
const CONFLICT = 'Regla académica incumplida: SCHEDULE_LIMIT_REACHED, CREDIT_LIMIT_EXCEEDED, SCHEDULE_CONFLICT, '
  + 'SUBJECT_ALREADY_IN_SCHEDULE, SEMESTER_CLOSED o GROUP_NOT_IN_SEMESTER.';
const UPDATED = 'El horario completo, ya con el cambio.';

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
  @ApiOkResponse({ description: 'Créditos, cruces y reglas incumplidas.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos o grupos inexistentes.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  validate(@Body() input: ValidatePlanDto) {
    return this.planner.validate(input);
  }

  @Post('options')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Grupos de una asignatura y si cada uno se puede elegir, sin sesión ni persistencia (R035)' })
  @ApiOkResponse({ description: 'Los grupos, cada uno con su status y su reason.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos o grupos inexistentes.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente o sin semestre activo.' })
  options(@Body() input: GroupOptionsDto): Promise<GroupOptionView[]> {
    return this.planner.guestGroupOptions(input);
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
  groupOptions(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number): Promise<GroupOptionView[]> {
    return this.planner.groupOptions(request.user.id, id, subjectId);
  }

  @Put(':id/subjects/:subjectId/group')
  @ApiOperation({ summary: 'Cambiar el grupo de una asignatura sin quitarla (R035)' })
  @ApiOkResponse({ description: UPDATED })
  @ApiBadRequestResponse({ description: 'Datos inválidos, o el grupo es de otra asignatura.' })
  @ApiConflictResponse({ description: CONFLICT })
  changeGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('subjectId', ParseIntPipe) subjectId: number, @Body() input: ChangeGroupDto): Promise<ScheduleView> {
    return this.planner.changeGroup(request.user.id, id, subjectId, input);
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
