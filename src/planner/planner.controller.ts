import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiNotFoundResponse, ApiOperation, ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import type { AuthenticatedUser } from '../auth/login.service.js';
import {
  AddGroupDto, BlockDto, CreateScheduleDto, UpdateBlockDto, UpdateGroupDto, UpdateScheduleDto, ValidatePlanDto,
} from './planner.dto.js';
import { PlannerService, type ScheduleSummary, type ScheduleView } from './planner.service.js';

type AuthRequest = { user: AuthenticatedUser };
const CONFLICT = 'Regla académica incumplida: SCHEDULE_LIMIT_REACHED, CREDIT_LIMIT_EXCEEDED, SCHEDULE_CONFLICT, '
  + 'SUBJECT_ALREADY_IN_SCHEDULE, SEMESTER_CLOSED o GROUP_NOT_IN_SEMESTER.';

@ApiTags('planner')
@Controller('planner')
export class PlannerValidationController {
  constructor(private readonly planner: PlannerService) {}

  @Post('validate')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Validar un horario sin sesión ni persistencia (RF-44)' })
  @ApiBadRequestResponse({ description: 'Datos inválidos o grupos inexistentes.' })
  validate(@Body() input: ValidatePlanDto) {
    return this.planner.validate(input);
  }
}

@ApiTags('schedules')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiNotFoundResponse({ description: 'Horario, grupo o bloque inexistente o ajeno.' })
@Controller('schedules')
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
  @ApiConflictResponse({ description: CONFLICT })
  update(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: UpdateScheduleDto): Promise<ScheduleView> {
    return this.planner.update(request.user.id, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Eliminar un horario del semestre activo' })
  @ApiConflictResponse({ description: CONFLICT })
  async remove(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.planner.remove(request.user.id, id);
  }

  @Post(':id/groups')
  @ApiOperation({ summary: 'Agregar un grupo ofertado' })
  @ApiConflictResponse({ description: CONFLICT })
  addGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: AddGroupDto): Promise<ScheduleView> {
    return this.planner.addGroup(request.user.id, id, input);
  }

  @Patch(':id/groups/:groupId')
  @ApiOperation({ summary: 'Cambiar el color de un grupo' })
  updateGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('groupId', ParseIntPipe) groupId: number, @Body() input: UpdateGroupDto): Promise<ScheduleView> {
    return this.planner.updateGroup(request.user.id, id, groupId, input.color);
  }

  @Delete(':id/groups/:groupId')
  @ApiOperation({ summary: 'Quitar un grupo' })
  removeGroup(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('groupId', ParseIntPipe) groupId: number): Promise<ScheduleView> {
    return this.planner.removeGroup(request.user.id, id, groupId);
  }

  @Post(':id/blocks')
  @ApiOperation({ summary: 'Agregar un bloque manual' })
  @ApiConflictResponse({ description: CONFLICT })
  addBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Body() input: BlockDto): Promise<ScheduleView> {
    return this.planner.addBlock(request.user.id, id, input);
  }

  @Patch(':id/blocks/:blockId')
  @ApiOperation({ summary: 'Mover o editar un bloque manual' })
  @ApiConflictResponse({ description: CONFLICT })
  updateBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('blockId', ParseIntPipe) blockId: number, @Body() input: UpdateBlockDto): Promise<ScheduleView> {
    return this.planner.updateBlock(request.user.id, id, blockId, input);
  }

  @Delete(':id/blocks/:blockId')
  @ApiOperation({ summary: 'Eliminar un bloque manual' })
  removeBlock(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number,
    @Param('blockId', ParseIntPipe) blockId: number): Promise<ScheduleView> {
    return this.planner.removeBlock(request.user.id, id, blockId);
  }
}
