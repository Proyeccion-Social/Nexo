import { Body, Controller, Get, Headers, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiNotFoundResponse,
  ApiOkResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard.js';
import type { AuthenticatedUser } from '../auth/login.service.js';
import { ChangeStatusDto, CreateReportDto, ReportInboxQuery, ReportPageQuery } from './report.dto.js';
import { ReportService } from './report.service.js';
import type { AdminReport, AdminReportDetail, OwnReport, ReportPage } from './report.types.js';

type AuthRequest = { user: AuthenticatedUser };

/** Enviar y seguir los propios. El autor sale siempre del token, nunca de la solicitud. */
@ApiTags('reports')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportService) {}

  @Post('reports')
  @ApiOperation({ summary: 'Enviar un reporte (HOR-15)',
    description: 'Puede asociarse a una asignatura, un grupo o una sesión de la oferta activa: se guarda una copia de sus datos.' })
  @ApiCreatedResponse({ description: 'El reporte, en PENDIENTE.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos.' })
  @ApiForbiddenResponse({ description: 'EMAIL_NOT_VERIFIED: falta confirmar el correo.' })
  @ApiConflictResponse({ description: 'NOT_IN_ACTIVE_OFFER: lo reportado ya no está en la oferta activa.' })
  @ApiTooManyRequestsResponse({ description: 'REPORT_LIMIT_REACHED: 10 reportes en 24 horas. Retry-After dice cuándo.' })
  create(@Req() request: AuthRequest, @Body() input: CreateReportDto, @Headers('user-agent') browser = ''): Promise<OwnReport> {
    return this.reports.create(request.user.id, input, browser);
  }

  @Get('me/reports')
  @ApiOperation({ summary: 'Mis reportes, del más reciente al más antiguo (ESTUD-06)' })
  @ApiOkResponse({ description: 'total, nextCursor e items con el estado y la última nota.' })
  list(@Req() request: AuthRequest, @Query() query: ReportPageQuery): Promise<ReportPage<OwnReport>> {
    return this.reports.own(request.user.id, query);
  }

  @Get('me/reports/:id')
  @ApiOperation({ summary: 'Uno de mis reportes (ESTUD-06)' })
  @ApiNotFoundResponse({ description: 'Inexistente o ajeno.' })
  detail(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number): Promise<OwnReport> {
    return this.reports.ownDetail(request.user.id, id);
  }
}

@ApiTags('administración')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Sin el rol administrador o sin el correo confirmado.' })
@UseGuards(AdminGuard)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportService) {}

  @Get()
  @ApiOperation({ summary: 'Bandeja de reportes con filtros (ADMIN-07)' })
  @ApiOkResponse({ description: 'total, nextCursor e items con su contexto y su version.' })
  list(@Query() query: ReportInboxQuery): Promise<ReportPage<AdminReport>> {
    return this.reports.inbox(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Un reporte con su historial (ADMIN-07)' })
  @ApiNotFoundResponse({ description: 'Reporte inexistente.' })
  detail(@Param('id', ParseIntPipe) id: number): Promise<AdminReportDetail> {
    return this.reports.detail(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cambiar el estado con una nota (ADMIN-07)' })
  @ApiOkResponse({ description: 'El reporte con su historial, ya con el cambio.' })
  @ApiNotFoundResponse({ description: 'Reporte inexistente.' })
  @ApiConflictResponse({ description: 'REPORT_CHANGED: la version no es la vigente. REPORT_STATUS_UNCHANGED: ya tiene ese estado.' })
  change(@Req() request: AuthRequest, @Param('id', ParseIntPipe) id: number, @Body() input: ChangeStatusDto): Promise<AdminReportDetail> {
    return this.reports.changeStatus(request.user.id, id, input);
  }
}
