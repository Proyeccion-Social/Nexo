import {
  BadRequestException, Body, Controller, Get, HttpCode, Inject, Module, NotFoundException, Param, ParseIntPipe,
  Post, Put, Query, UploadedFiles, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConflictResponse, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsInt, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { SQL_EXECUTOR, type SqlExecutor } from '../database/sql-executor.js';
import { lockCatalog } from './catalog-lock.js';
import { OFFER_EXTRACTOR, PythonProcessExtractor } from './extractor.js';
import { ImportJobs, type ImportJob } from './import-jobs.js';
import { StudyPlanImport } from './study-plan-import.js';
import { StudyPlanController } from './study-plan.controller.js';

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
    return this.jobs.start(files.map((file, index) => ({ name: file.originalname ?? `horario-${index}.pdf`, content: file.buffer })),
      { semester: body.semester, activate: body.activate === 'true', prune: body.prune === 'true' });
  }

  // Antes de la ruta con id, que también la recibiría. Un cuerpo null no es JSON en Express: va dentro de un objeto.
  @Get('offer/imports/latest')
  async latest(): Promise<{ job: ImportJob | null }> {
    return { job: await this.jobs.latest() };
  }

  @Get('offer/imports/:id')
  status(@Param('id') id: string): Promise<ImportJob> {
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
    const rows = await this.sql.transaction(async (tx) => {
      await lockCatalog(tx);
      return tx.query<{ code: string }>(`UPDATE subjects s SET credits = v.credits
        FROM jsonb_to_recordset($1::jsonb) AS v("internalCode" text, credits smallint)
        WHERE s.internal_code = v."internalCode" RETURNING s.internal_code AS code`, [JSON.stringify(body.items)]);
    });
    const found = new Set(rows.map((row) => row.code));
    return { updated: found.size, notFound: body.items.map((i) => i.internalCode).filter((code) => !found.has(code)) };
  }
}

@Module({
  controllers: [AdminController, StudyPlanController],
  providers: [ImportJobs, StudyPlanImport, { provide: OFFER_EXTRACTOR, useClass: PythonProcessExtractor }],
})
export class OfferModule {}
