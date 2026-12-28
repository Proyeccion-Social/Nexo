import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from 'class-validator';
import { CommaList, ID } from '../catalog/comma-list.js';
import { MAX_SUBJECTS } from '../planner/domain/schedule.js';
import type { TimeBand } from './offer-search-rules.js';
import { CURSOR_MAX_LENGTH } from './search-cursor.js';

const SEARCH_TYPES = ['OBLIGATORIA', 'INTRINSECA', 'EXTRINSECA', 'PROPEDEUTICA'] as const;
/** Tipos por los que se filtra. OBLIGATORIA es la que en los planes se guarda como NINGUNA. */
export type SearchType = typeof SEARCH_TYPES[number];

const NOT_BLANK = /\S/;
/** `true` o `false` como texto; cualquier otro valor no pasa la validación. */
const BooleanText = () => Transform(({ value }: { value: unknown }) => value === 'true' ? true : value === 'false' ? false : value);

export class OfferSearchQuery {
  @ApiPropertyOptional({ description: 'Palabras clave sobre nombre, código interno o SNIES.', maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ type: String, example: '1,3', description: 'Grupos con al menos una sesión en alguna de estas sedes (hasta 100).' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(100) @ArrayUnique() @Matches(ID, { each: true })
  campusId?: string[];

  @ApiPropertyOptional({ type: String, example: '12,15',
    description: 'Asignaturas de alguno de estos planes o carreras completas (hasta 300); agrega su tipo y su semestre.' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(300) @ArrayUnique() @Matches(ID, { each: true })
  studyPlanId?: string[];

  @ApiPropertyOptional({ description: 'Semestre de la oferta; por defecto el activo.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  semesterId?: number;

  @ApiPropertyOptional({ type: String, example: '2,4', description: 'Todas las sesiones en estos días (1 = lunes).' })
  @IsOptional() @CommaList() @IsArray() @ArrayUnique() @IsIn(['1', '2', '3', '4', '5', '6', '7'], { each: true })
  days?: string[];

  @ApiPropertyOptional({ type: String, example: 'MANANA,TARDE',
    description: 'Todas las sesiones en estas franjas: MANANA (6-12), TARDE (12-18), NOCHE (18-22).' })
  @IsOptional() @CommaList() @IsArray() @ArrayUnique() @IsIn(['MANANA', 'TARDE', 'NOCHE'], { each: true })
  bands?: TimeBand[];

  @ApiPropertyOptional({ description: 'Palabras del nombre del docente, en cualquier orden.', maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100) @Matches(/^\s*\S+(?:\s+\S+){0,5}\s*$/, { message: 'teacher admite de 1 a 6 palabras' })
  teacher?: string;

  @ApiPropertyOptional({ example: '020-81', description: 'Código completo del grupo o solo su número.' })
  @IsOptional() @Matches(/^[A-Za-z0-9-]{1,20}$/)
  group?: string;

  @ApiPropertyOptional({ type: String, example: 'Facultad de Ingeniería,Facultad Tecnológica',
    description: 'Grupos de un proyecto de alguna de estas facultades (hasta 30).' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(30) @ArrayUnique() @MaxLength(120, { each: true }) @Matches(NOT_BLANK, { each: true })
  faculty?: string[];

  @ApiPropertyOptional({ type: String, example: 'INTRINSECA,EXTRINSECA',
    description: `Asignaturas que tengan alguno de estos tipos en al menos uno de los planes pedidos: ${SEARCH_TYPES.join(', ')}. Exige studyPlanId.` })
  @IsOptional() @CommaList() @IsArray() @ArrayUnique() @IsIn(SEARCH_TYPES, { each: true })
  type?: SearchType[];

  @ApiPropertyOptional({ type: String, example: '7,31', description: 'Solo entre estas asignaturas (hasta 100).' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(100) @ArrayUnique() @Matches(ID, { each: true })
  subjectId?: string[];

  @ApiPropertyOptional({ type: String, example: '12,40', description: 'Grupos del horario de un invitado (hasta 30).' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(30) @ArrayUnique() @Matches(ID, { each: true })
  groupIds?: string[];

  @ApiPropertyOptional({ type: String, example: '1-6-8,3-14-16',
    description: 'Bloques personales de un invitado como día-inicio-fin (hasta 30).' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(30) @ArrayUnique()
  @Matches(/^[1-7]-(?:1?\d|2[0-3])-(?:[1-9]|1\d|2[0-4])$/, { each: true })
  blocks?: string[];

  @ApiPropertyOptional({ type: String, example: '7', description: `Materias sin grupo del horario de un invitado (hasta ${MAX_SUBJECTS}). `
    + 'No ocupan horas; cuentan para el máximo de materias.' })
  @IsOptional() @CommaList() @IsArray() @ArrayMaxSize(MAX_SUBJECTS) @ArrayUnique() @Matches(ID, { each: true })
  ungroupedIds?: string[];

  @ApiPropertyOptional({ description: 'Horario guardado propio, para compararlo con los grupos; exige token.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  scheduleId?: number;

  @ApiPropertyOptional({ default: true, description: 'Con un horario, descarta los grupos que se cruzan con él. Con false salen todos.' })
  @IsOptional() @BooleanText() @IsBoolean()
  onlyCompatible?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Dice cuántos grupos de cada asignatura se pueden elegir en el horario. Exige uno.' })
  @IsOptional() @BooleanText() @IsBoolean()
  counts?: boolean;

  @ApiPropertyOptional({ description: 'El nextCursor de la página anterior.' })
  @IsOptional() @IsString() @MaxLength(CURSOR_MAX_LENGTH) @Matches(NOT_BLANK)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 30 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}
