import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
  ValidateIf, ValidateNested,
} from 'class-validator';
import { CommaList, ID } from '../catalog/comma-list.js';
import { MAX_SUBJECTS } from './domain/schedule.js';

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const COLOR_MESSAGE = 'El color debe tener el formato #RRGGBB';

// Bloques de un horario completo: 7 días de 24 horas. Más no caben sin cruzarse, así que ninguno guardado queda por fuera.
const MAX_BLOCKS = 168;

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

/** Materia que se agrega sin elegirle grupo (R170). Sin color, toma uno por defecto. */
export class AddSubjectDto {
  @ApiProperty({ description: 'Materia con grupos en el semestre del horario.' })
  @IsInt() @Min(1)
  subjectId!: number;

  @ApiPropertyOptional({ example: '#1E88E5' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

/** Color nuevo de una materia, con grupo o sin él. */
export class UpdateSubjectDto {
  @ApiProperty({ example: '#1E88E5' })
  @Matches(COLOR, { message: COLOR_MESSAGE })
  color!: string;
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

/** Materia de un horario que se reemplaza completo. */
export class ContentSubjectDto {
  @ApiProperty()
  @IsInt() @Min(1)
  subjectId!: number;

  @ApiProperty({ type: Number, nullable: true, description: 'null la deja sin grupo.' })
  @ValidateIf(({ groupId }: ContentSubjectDto) => groupId !== null) @IsInt() @Min(1)
  groupId!: number | null;

  @ApiProperty({ example: '#1E88E5' })
  @Matches(COLOR, { message: COLOR_MESSAGE })
  color!: string;
}

/** Bloque de un horario que se reemplaza completo. */
export class ContentBlockDto extends BlockDto {
  @ApiPropertyOptional({ description: 'El que tenía. Sin él, o si ya se borró, se crea uno nuevo.' })
  @IsOptional() @IsInt() @Min(1)
  id?: number;
}

/** Contenido completo de un horario, para deshacer o guardar varios cambios de una vez (D223). */
export class ContentsDto {
  @ApiProperty({ minimum: 0, description: 'La versión del horario que se está reemplazando. Si ya no es esa, no se cambia nada.' })
  @IsInt() @Min(0)
  version!: number;

  @ApiProperty({ type: [ContentSubjectDto], maxItems: MAX_SUBJECTS, description: 'En el orden de la lista, sin repetir materia.' })
  @IsArray() @ArrayMaxSize(MAX_SUBJECTS) @ArrayUnique((subject?: ContentSubjectDto) => subject?.subjectId)
  @ValidateNested({ each: true }) @Type(() => ContentSubjectDto)
  subjects!: ContentSubjectDto[];

  @ApiProperty({ type: [ContentBlockDto], maxItems: MAX_BLOCKS })
  @IsArray() @ArrayMaxSize(MAX_BLOCKS) @ArrayUnique((block?: ContentBlockDto) => block?.id ?? block)
  @ValidateNested({ each: true }) @Type(() => ContentBlockDto)
  blocks!: ContentBlockDto[];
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

  @ApiProperty({ type: [Number], maxItems: MAX_SUBJECTS, description: 'Grupos elegidos, sin repetir.' })
  @IsArray() @ArrayMaxSize(MAX_SUBJECTS) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  groupIds!: number[];

  @ApiPropertyOptional({ type: [Number], maxItems: MAX_SUBJECTS, description: 'Materias sin grupo elegido, sin repetir (R170).' })
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_SUBJECTS) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  subjectIds?: number[];

  @ApiPropertyOptional({ type: [GuestBlockDto], maxItems: 30, description: 'Bloques personales.' })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => GuestBlockDto)
  blocks?: GuestBlockDto[];
}

// Más que cualquier lista cargada en pantalla: la búsqueda da 50 por página.
const MAX_CANDIDATES = 500;
const CANDIDATES = 'Materias cuyos grupos se cuentan, sin repetir; pueden no estar en el horario.';

/** Materias cuyos grupos se cuentan en un horario guardado. */
export class SelectableDto {
  @ApiProperty({ type: [Number], maxItems: MAX_CANDIDATES, description: CANDIDATES })
  @IsArray() @ArrayMaxSize(MAX_CANDIDATES) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  candidateIds!: number[];
}

/** Lo mismo, con el horario de un visitante. */
export class GuestSelectableDto extends ValidatePlanDto {
  @ApiProperty({ type: [Number], maxItems: MAX_CANDIDATES, description: CANDIDATES })
  @IsArray() @ArrayMaxSize(MAX_CANDIDATES) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  candidateIds!: number[];
}

// Tantas como admite la búsqueda.
const MAX_CAMPUSES = 100;

/** Consulta de los grupos de una asignatura en un horario guardado. */
export class OptionsQuery {
  @ApiPropertyOptional({ type: String, example: '1,3', description: 'Sedes buscadas: cada clase dice si es en una de ellas (R034). No descarta grupos.' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(MAX_CAMPUSES) @ArrayUnique() @Matches(ID, { each: true })
  campusId?: string[];
}

/** Horario de un visitante y la asignatura cuyos grupos quiere comparar. */
export class GroupOptionsDto extends ValidatePlanDto {
  @ApiProperty({ description: 'Asignatura de la que se consultan los grupos; puede no estar en el horario.' })
  @IsInt() @Min(1)
  subjectId!: number;

  @ApiPropertyOptional({ type: [Number], maxItems: MAX_CAMPUSES, description: 'Sedes buscadas: cada clase dice si es en una de ellas. No descarta grupos.' })
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_CAMPUSES) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  campusIds?: number[];
}
