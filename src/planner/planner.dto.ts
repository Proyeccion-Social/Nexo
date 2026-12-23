import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
  ValidateNested,
} from 'class-validator';

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const COLOR_MESSAGE = 'El color debe tener el formato #RRGGBB';

// Descripciones que se repiten en Swagger.
const DAY = '1 = lunes … 7 = domingo.';
const START_HOUR = 'Hora de inicio, en punto.';
const END_HOUR = 'Hora de fin, en punto y sin incluirla; 24 es la medianoche.';

/** Horario nuevo. No lleva semestre: siempre es el activo. */
export class CreateScheduleDto {
  @ApiProperty({ example: 'Opción mañana', minLength: 1, maxLength: 60 })
  @IsString() @MinLength(1) @MaxLength(60)
  name!: string;

  @ApiPropertyOptional({ description: 'Notas generales del horario (HOR-03).', maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}

/** Cambios al nombre o a las notas; lo que no se envía queda igual. */
export class UpdateScheduleDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 60 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}

/** Grupo que se agrega al horario. Sin color, toma uno por defecto. */
export class AddGroupDto {
  @ApiProperty({ description: 'Grupo ofertado en el semestre del horario.' })
  @IsInt() @Min(1)
  groupId!: number;

  @ApiPropertyOptional({ example: '#1E88E5' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

/** Lo único editable de un grupo ofertado. */
export class UpdateGroupDto {
  @ApiProperty({ example: '#1E88E5', description: 'Solo el color de un grupo es editable (HOR-03).' })
  @Matches(COLOR, { message: COLOR_MESSAGE })
  color!: string;
}

/** Grupo que reemplaza al actual de una asignatura. */
export class ChangeGroupDto {
  @ApiProperty({ description: 'Grupo nuevo de la misma asignatura, en el semestre del horario.' })
  @IsInt() @Min(1)
  groupId!: number;
}

/** Bloque personal nuevo. Que empiece antes de terminar lo revisa `TimeSlot`, porque depende de dos campos. */
export class BlockDto {
  @ApiProperty({ example: 'Trabajo', minLength: 1, maxLength: 60 })
  @IsString() @MinLength(1) @MaxLength(60)
  label!: string;

  @ApiProperty({ minimum: 1, maximum: 7, description: DAY })
  @IsInt() @Min(1) @Max(7)
  day!: number;

  @ApiProperty({ minimum: 0, maximum: 23, description: START_HOUR })
  @IsInt() @Min(0) @Max(23)
  startHour!: number;

  @ApiProperty({ minimum: 1, maximum: 24, description: END_HOUR })
  @IsInt() @Min(1) @Max(24)
  endHour!: number;

  @ApiPropertyOptional({ example: '#9E9E9E' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

/** Cambios a un bloque personal; lo que no se envía queda igual. */
export class UpdateBlockDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 60 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  label?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 7, description: DAY })
  @IsOptional() @IsInt() @Min(1) @Max(7)
  day?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 23, description: START_HOUR })
  @IsOptional() @IsInt() @Min(0) @Max(23)
  startHour?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 24, description: END_HOUR })
  @IsOptional() @IsInt() @Min(1) @Max(24)
  endHour?: number;

  @ApiPropertyOptional({ example: '#9E9E9E' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

/** Bloque personal de un visitante. No lleva color, porque no influye en las reglas. */
export class GuestBlockDto {
  @ApiPropertyOptional({ maxLength: 60, description: 'Sin etiqueta se llama «Bloque N», según su posición.' })
  @IsOptional() @IsString() @MaxLength(60)
  label?: string;

  @ApiProperty({ minimum: 1, maximum: 7, description: DAY })
  @IsInt() @Min(1) @Max(7)
  day!: number;

  @ApiProperty({ minimum: 0, maximum: 23, description: START_HOUR })
  @IsInt() @Min(0) @Max(23)
  startHour!: number;

  @ApiProperty({ minimum: 1, maximum: 24, description: END_HOUR })
  @IsInt() @Min(1) @Max(24)
  endHour!: number;
}

/** Horario completo de un visitante. */
export class ValidatePlanDto {
  @ApiPropertyOptional({ description: 'Semestre a validar; por defecto el activo.' })
  @IsOptional() @IsInt() @Min(1)
  semesterId?: number;

  @ApiProperty({ type: [Number], maxItems: 30, description: 'Grupos elegidos, sin repetir.' })
  @IsArray() @ArrayMaxSize(30) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  groupIds!: number[];

  @ApiPropertyOptional({ type: [GuestBlockDto], maxItems: 30, description: 'Bloques personales.' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => GuestBlockDto)
  blocks?: GuestBlockDto[];
}

/** Horario de un visitante y la asignatura cuyos grupos quiere comparar. */
export class GroupOptionsDto extends ValidatePlanDto {
  @ApiProperty({ description: 'Asignatura de la que se consultan los grupos; puede no estar en el horario.' })
  @IsInt() @Min(1)
  subjectId!: number;
}
