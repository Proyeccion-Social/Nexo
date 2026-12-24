import { BadRequestException, Body, Controller, HttpCode, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConflictResponse, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AdminGuard } from '../auth/admin.guard.js';
import type { CreditDecision } from './plan-changes.js';
import { StudyPlanImport, type PlanImportResult, type PlanPreview } from './study-plan-import.js';

const MAX_FILE_BYTES = 1024 * 1024;
const planFile = () => FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

class PlanTargetDto {
  @IsString() @MaxLength(10)
  planCode!: string;

  @IsIn(['NUEVO', 'ANTIGUO'], { message: 'La versión debe ser NUEVO o ANTIGUO' })
  version!: 'NUEVO' | 'ANTIGUO';
}

class PlanImportDto extends PlanTargetDto {
  @Matches(/^[0-9a-f]{64}$/, { message: 'Falta la vista previa del archivo' })
  token!: string;

  /** JSON de código a ARCHIVO o NEXO: el formulario solo lleva textos. */
  @IsOptional() @IsString() @MaxLength(100_000)
  decisions?: string;
}

@ApiTags('administración')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin/study-plans')
export class StudyPlanController {
  constructor(private readonly plans: StudyPlanImport) {}

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Muestra qué cambiaría un CSV en el plan, sin guardar nada' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(planFile())
  preview(@UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: PlanTargetDto): Promise<PlanPreview> {
    return this.plans.preview(body, contentOf(file));
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({ summary: 'Aplica lo que mostró la vista previa' })
  @ApiConsumes('multipart/form-data')
  @ApiConflictResponse({ description: 'PLAN_PREVIEW_CHANGED: hay que revisar otra vez. CREDITS_DECISION_REQUIRED: falta elegir créditos' })
  @UseInterceptors(planFile())
  apply(@UploadedFile() file: { buffer: Buffer } | undefined, @Body() body: PlanImportDto): Promise<PlanImportResult> {
    return this.plans.apply(body, contentOf(file), body.token, decisionsFrom(body.decisions));
  }
}

function contentOf(file: { buffer: Buffer } | undefined): Buffer {
  if (!file) throw new BadRequestException('Adjunta el CSV del plan');
  return file.buffer;
}

function decisionsFrom(text = '{}'): Map<string, CreditDecision> {
  let value: unknown;
  try { value = JSON.parse(text); } catch { /* Se rechaza abajo. */ }
  const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null;
  if (!entries?.every((entry): entry is [string, CreditDecision] => entry[1] === 'ARCHIVO' || entry[1] === 'NEXO')) {
    throw new BadRequestException('Cada decisión de créditos debe ser ARCHIVO o NEXO');
  }
  return new Map(entries);
}
