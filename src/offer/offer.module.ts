import { randomUUID } from 'node:crypto';
import {
  BadRequestException, Body, CanActivate, ConflictException, Controller, ExecutionContext, ForbiddenException, Get,
  HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseIntPipe, Post, Put, Query, UploadedFiles,
  UseGuards, UseInterceptors,
} from '@nestjs/common';
import { emailNotVerified } from '../auth/jwt-auth.guard.js';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConflictResponse, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsInt, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { OFFER_EXTRACTOR, PythonProcessExtractor, type OfferExtractor, type OfferPdf } from './extractor.js';
import { importOffer, type ImportReport } from './offer-import.js';

const MAX_FILES = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

class ImportDto {
  @Matches(/^\d{4}-[13]$/, { message: 'El semestre debe tener el formato AAAA-1 o AAAA-3' })
  semester!: string;

  @IsIn(['true', 'false'])
  activate: string = 'false';

  @IsIn(['true', 'false'])
  prune: string = 'false';
}

class CreditDto {
  @IsString() @MaxLength(20)
  internalCode!: string;

  @IsInt() @Min(1) @Max(30)
  credits!: number;
}

class CreditsDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(3000) @ValidateNested({ each: true }) @Type(() => CreditDto)
  items!: CreditDto[];
}

/** El rol lo pone el guard JWT desde la base de datos, no el cliente. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user, emailVerified } = context.switchToHttp().getRequest<{ user?: { role?: string }; emailVerified?: boolean }>();
    if (user?.role !== 'ADMINISTRADOR') throw new ForbiddenException('Se requiere el rol administrador');
    if (!emailVerified) throw emailNotVerified();
    return true;
  }
}

/** 409 con código estable, con el mismo formato que las reglas del planeador (D016). */
export class ImportInProgressException extends ConflictException {
  constructor() {
    super({ statusCode: 409, error: 'Conflict', code: 'IMPORT_IN_PROGRESS', message: 'Ya hay una carga en proceso' });
  }
}

export interface ImportJob { id: string; status: 'processing' | 'done' | 'failed'; report?: ImportReport; error?: string }

/** Cargas en segundo plano, una a la vez. PROVISIONAL (D019): el estado vive en memoria del proceso. */
@Injectable()
export class ImportJobs {
  private readonly jobs = new Map<string, ImportJob>();
  private running = false;

  constructor(
    @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor,
    @Inject(OFFER_EXTRACTOR) private readonly extractor: OfferExtractor,
  ) {}

  find(id: string): ImportJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundException('Carga no encontrada');
    return job;
  }

  async start(files: OfferPdf[], semester: string, activate: boolean, prune: boolean): Promise<ImportJob> {
    // PROVISIONAL (D020): el bloqueo vive en memoria; la feature 14 lo pasa a Postgres.
    if (this.running) throw new ImportInProgressException();
    this.running = true;
    const job: ImportJob = { id: randomUUID(), status: 'processing' };
    this.jobs.set(job.id, job);
    void this.process(job, files, semester, activate, prune);
    return { ...job };
  }

  private async process(job: ImportJob, files: OfferPdf[], semester: string, activate: boolean, prune: boolean): Promise<void> {
    try {
      job.report = await importOffer(this.sql, semester, await this.extractor.extract(files), activate, prune);
      job.status = 'done';
    } catch (error) {
      console.error('Carga de oferta:', error);
      job.status = 'failed';
      job.error = error instanceof Error && /horarios|PDF/.test(error.message) ? error.message : 'No se pudo cargar la oferta.';
    } finally {
      this.running = false;
    }
  }
}

@ApiTags('administración')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly jobs: ImportJobs, @Inject(SQL_EXECUTOR) private readonly sql: SqlExecutor) {}

  @Post('offer/imports')
  @HttpCode(202)
  @ApiConsumes('multipart/form-data')
  @ApiConflictResponse({ description: 'IMPORT_IN_PROGRESS: ya hay una carga en proceso' })
  @UseInterceptors(FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES } }))
  upload(@UploadedFiles() files: { buffer: Buffer; originalname?: string }[] | undefined, @Body() body: ImportDto): Promise<ImportJob> {
    if (!files?.length) throw new BadRequestException('Adjunta al menos un PDF de horarios');
    if (files.some((file) => file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-')) {
      throw new BadRequestException('Todos los archivos deben ser PDF');
    }
    return this.jobs.start(files.map((file, index) => ({ name: file.originalname ?? `horario-${index}.pdf`, content: file.buffer })), body.semester, body.activate === 'true', body.prune === 'true');
  }

  @Get('offer/imports/:id')
  status(@Param('id') id: string): ImportJob {
    return this.jobs.find(id);
  }

  @Get('offer/semesters')
  semesters() {
    return this.sql.query(`SELECT s.id::int AS id, s.code, s.active, count(g.id)::int AS groups,
      count(DISTINCT g.subject_id)::int AS subjects
      FROM semesters s LEFT JOIN course_groups g ON g.semester_id = s.id GROUP BY s.id ORDER BY s.code DESC`);
  }

  @Post('offer/semesters/:id/activate')
  @HttpCode(200)
  activate(@Param('id', ParseIntPipe) id: number) {
    return this.sql.transaction(async (tx) => {
      const rows = await tx.query('SELECT id FROM semesters WHERE id = $1 FOR UPDATE', [id]);
      if (!rows.length) throw new NotFoundException('Semestre no encontrado');
      await tx.query('UPDATE semesters SET active = FALSE WHERE active AND id <> $1', [id]);
      await tx.query('UPDATE semesters SET active = TRUE WHERE id = $1', [id]);
      return { id, active: true };
    });
  }

  @Get('subjects/missing-credits')
  async missing(@Query('q') q = '') {
    const term = `%${String(q).toLowerCase().replace(/[\\%_]/g, '\\$&').slice(0, 100)}%`;
    const items = await this.sql.query(`SELECT internal_code AS "internalCode", name FROM subjects
      WHERE credits = 0 AND (lower(name) LIKE $1 OR internal_code LIKE $1) ORDER BY name, internal_code LIMIT 30`, [term]);
    const [{ total }] = await this.sql.query<{ total: number }>('SELECT count(*)::int AS total FROM subjects WHERE credits = 0');
    return { total, items };
  }

  @Put('subjects/credits')
  async credits(@Body() body: CreditsDto) {
    const rows = await this.sql.query<{ code: string }>(`UPDATE subjects s SET credits = v.credits
      FROM jsonb_to_recordset($1::jsonb) AS v("internalCode" text, credits smallint)
      WHERE s.internal_code = v."internalCode" RETURNING s.internal_code AS code`, [JSON.stringify(body.items)]);
    const found = new Set(rows.map((row) => row.code));
    return { updated: found.size, notFound: body.items.map((i) => i.internalCode).filter((code) => !found.has(code)) };
  }
}

@Module({
  controllers: [AdminController],
  providers: [ImportJobs, AdminGuard, { provide: OFFER_EXTRACTOR, useClass: PythonProcessExtractor }],
})
export class OfferModule {}
