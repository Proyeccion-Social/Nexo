import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength,
  ValidateNested,
} from 'class-validator';

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const COLOR_MESSAGE = 'El color debe tener el formato #RRGGBB';

export class CreateScheduleDto {
  @ApiProperty({ example: 'Opción mañana', minLength: 1, maxLength: 60 })
  @IsString() @MinLength(1) @MaxLength(60)
  name!: string;

  @ApiPropertyOptional({ description: 'Notas generales del horario (RF-54).', maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}

export class UpdateScheduleDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 60 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}

export class AddGroupDto {
  @ApiProperty({ description: 'Grupo ofertado en el semestre del horario.' })
  @IsInt() @Min(1)
  groupId!: number;

  @ApiPropertyOptional({ example: '#1E88E5' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

export class UpdateGroupDto {
  @ApiProperty({ example: '#1E88E5', description: 'Solo el color de un grupo es editable (RF-36).' })
  @Matches(COLOR, { message: COLOR_MESSAGE })
  color!: string;
}

export class BlockDto {
  @ApiProperty({ example: 'Trabajo', minLength: 1, maxLength: 60 })
  @IsString() @MinLength(1) @MaxLength(60)
  label!: string;

  @ApiProperty({ minimum: 1, maximum: 7, description: '1 = lunes … 7 = domingo.' })
  @IsInt() @Min(1) @Max(7)
  day!: number;

  @ApiProperty({ minimum: 0, maximum: 23 })
  @IsInt() @Min(0) @Max(23)
  startHour!: number;

  @ApiProperty({ minimum: 1, maximum: 24 })
  @IsInt() @Min(1) @Max(24)
  endHour!: number;

  @ApiPropertyOptional({ example: '#9E9E9E' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

export class UpdateBlockDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 60 })
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  label?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 7 })
  @IsOptional() @IsInt() @Min(1) @Max(7)
  day?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 23 })
  @IsOptional() @IsInt() @Min(0) @Max(23)
  startHour?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 24 })
  @IsOptional() @IsInt() @Min(1) @Max(24)
  endHour?: number;

  @ApiPropertyOptional({ example: '#9E9E9E' })
  @IsOptional() @Matches(COLOR, { message: COLOR_MESSAGE })
  color?: string;
}

export class GuestBlockDto {
  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional() @IsString() @MaxLength(60)
  label?: string;

  @ApiProperty({ minimum: 1, maximum: 7 })
  @IsInt() @Min(1) @Max(7)
  day!: number;

  @ApiProperty({ minimum: 0, maximum: 23 })
  @IsInt() @Min(0) @Max(23)
  startHour!: number;

  @ApiProperty({ minimum: 1, maximum: 24 })
  @IsInt() @Min(1) @Max(24)
  endHour!: number;
}

export class ValidatePlanDto {
  @ApiPropertyOptional({ description: 'Semestre a validar; por defecto el activo.' })
  @IsOptional() @IsInt() @Min(1)
  semesterId?: number;

  @ApiProperty({ type: [Number], maxItems: 30 })
  @IsArray() @ArrayMaxSize(30) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true })
  groupIds!: number[];

  @ApiPropertyOptional({ type: [GuestBlockDto], maxItems: 30 })
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => GuestBlockDto)
  blocks?: GuestBlockDto[];
}
