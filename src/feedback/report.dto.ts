import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { FreeText } from './free-text.decorator.js';
import { pathOnly, REPORT_STATUSES, REPORT_TYPES, type ReportStatus, type ReportType } from './report-rules.js';

const change = (work: (text: string) => string) => Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? work(value) : value);
const Trim = () => change((text) => text.trim());

class ScreenDto {
  @ApiProperty({ example: 1366 })
  @IsInt() @Min(1) @Max(20000)
  width!: number;

  @ApiProperty({ example: 768 })
  @IsInt() @Min(1) @Max(20000)
  height!: number;
}

/** Lista cerrada: cualquier otro campo se rechaza (R050). El navegador sale de la cabecera User-Agent. */
class ReportContextDto {
  @ApiProperty({ example: '/mis-reportes', description: 'Ruta de la app. Se descarta lo que siga a «?» o «#».' })
  @change(pathOnly) @IsString() @MaxLength(200) @Matches(/^\/[A-Za-z0-9/_-]*$/)
  path!: string;

  @ApiProperty({ example: '1.0.0' })
  @IsString() @Matches(/^[A-Za-z0-9.+-]{1,40}$/)
  appVersion!: string;

  @ApiProperty({ type: ScreenDto })
  @IsDefined() @IsObject() @ValidateNested() @Type(() => ScreenDto)
  screen!: ScreenDto;
}

class ReportedSessionDto {
  @ApiProperty({ example: 1, description: '1 = lunes.' })
  @IsInt() @Min(1) @Max(7)
  day!: number;

  @ApiProperty({ example: 6 })
  @IsInt() @Min(0) @Max(23)
  startHour!: number;
}

export class CreateReportDto {
  @ApiProperty({ enum: REPORT_TYPES })
  @IsIn(REPORT_TYPES)
  type!: ReportType;

  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @Trim() @FreeText(10, 2000)
  description!: string;

  @ApiProperty({ type: ReportContextDto })
  @IsDefined() @IsObject() @ValidateNested() @Type(() => ReportContextDto)
  context!: ReportContextDto;

  @ApiPropertyOptional({ description: 'Asignatura reportada. No se combina con groupId.' })
  @IsOptional() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  subjectId?: number;

  @ApiPropertyOptional({ description: 'Grupo reportado.' })
  @IsOptional() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  groupId?: number;

  @ApiPropertyOptional({ type: ReportedSessionDto, description: 'Sesión del grupo; exige groupId.' })
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ReportedSessionDto)
  session?: ReportedSessionDto;
}

export class ReportPageQuery {
  @ApiPropertyOptional({ description: 'El nextCursor de la página anterior.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  cursor?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}

export class ReportInboxQuery extends ReportPageQuery {
  @ApiPropertyOptional({ enum: REPORT_STATUSES })
  @IsOptional() @IsIn(REPORT_STATUSES)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: REPORT_TYPES })
  @IsOptional() @IsIn(REPORT_TYPES)
  type?: ReportType;

  @ApiPropertyOptional({ description: 'Palabras del nombre o código de la asignatura.', maxLength: 100 })
  @IsOptional() @FreeText(0, 100)
  subject?: string;
}

export class ChangeStatusDto {
  @ApiProperty({ enum: REPORT_STATUSES })
  @IsIn(REPORT_STATUSES)
  status!: ReportStatus;

  @ApiProperty({ minLength: 1, maxLength: 1000, description: 'La lee quien envió el reporte.' })
  @Trim() @FreeText(1, 1000)
  note!: string;

  @ApiProperty({ description: 'La version del reporte que se estaba viendo.' })
  @IsInt() @Min(1) @Max(2147483647)
  version!: number;
}
