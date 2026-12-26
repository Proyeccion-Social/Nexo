import { Controller, Get, Headers, Query, Res, UseFilters } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { PlannerErrorFilter } from '../planner/planner.errors.js';
import { OfferSearchQuery } from './offer-search.dto.js';
import { OfferSearchService } from './offer-search.service.js';
import type { OfferSearchResult } from './offer-search.types.js';

@ApiTags('catalog')
@ApiServiceUnavailableResponse({ description: 'La conexión a PostgreSQL no está configurada.' })
@Public()
@Controller('catalog')
@UseFilters(PlannerErrorFilter)
export class OfferSearchController {
  constructor(private readonly offer: OfferSearchService) {}

  @Get('subjects')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Buscar la oferta con filtros, totales y cursor (HOR-02)',
    description: 'Pública. Solo pide token si se envía scheduleId. Las listas van separadas por comas.' })
  @ApiOkResponse({ description: 'Semestre, totales, nextCursor e items con sus grupos y sesiones.' })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos, cursor de otra búsqueda o horario de otro semestre.' })
  @ApiUnauthorizedResponse({ description: 'scheduleId sin un token válido.' })
  @ApiNotFoundResponse({ description: 'Semestre inexistente, sin semestre activo, u horario inexistente o ajeno.' })
  async subjects(@Query() query: OfferSearchQuery, @Headers('authorization') authorization: string | undefined,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void }): Promise<OfferSearchResult> {
    // El resultado depende del horario de una persona: ningún intermediario debe guardarlo.
    if (query.scheduleId !== undefined) response.setHeader('Cache-Control', 'private, no-store');
    return this.offer.search(query, authorization);
  }
}
