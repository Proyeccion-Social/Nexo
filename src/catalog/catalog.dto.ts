import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, Matches } from 'class-validator';
import { CommaList, ID } from './comma-list.js';

/** Planes en los que se consultan los prerrequisitos de una materia. */
export class PrerequisitesQuery {
  @ApiProperty({ type: String, example: '12,15', description: 'Planes o carreras completas (hasta 300).' })
  @CommaList() @IsArray() @ArrayMaxSize(300) @ArrayUnique() @Matches(ID, { each: true })
  studyPlanId!: string[];
}
