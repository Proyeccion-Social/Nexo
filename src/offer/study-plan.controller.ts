import {
  BadRequestException, Body, Controller, HttpCode, PayloadTooLargeException, Post, UploadedFiles, UseGuards, UseInterceptors,
  type CallHandler, type ExecutionContext, type NestInterceptor,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiConsumes, ApiForbiddenResponse, ApiOkResponse, ApiOperation,
  ApiPayloadTooLargeResponse, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { catchError, throwError, type Observable } from 'rxjs';
import { AdminGuard } from '../auth/admin.guard.js';
import { StudyPlanImport, type PlansImportResult, type PlansPreview, type PlansRequest, type PlanTarget } from './study-plan-import.js';

const MB = 1024 * 1024;
const MAX_FILES = 200;
/** Entre todos los archivos: cada petición admite hasta 4,5 MB en el despliegue. */
const MAX_TOTAL_BYTES = 4 * MB;

/** Explica en español los límites que impone la lectura del formulario. */
class UploadLimits implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(catchError((error: unknown) => throwError(() => {
      if (error instanceof PayloadTooLargeException && error.message === 'File too large') return new PayloadTooLargeException('Cada archivo puede pesar hasta 1 MB.');
      if (error instanceof BadRequestException && /^Too many files|^Unexpected field/.test(error.message)) {
        return new BadRequestException(`Se pueden cargar hasta ${MAX_FILES} archivos a la vez, en el campo «files».`);
      }
      return error;
    })));
  }
}
const planFiles = () => UseInterceptors(new UploadLimits(), FilesInterceptor('files', MAX_FILES, { limits: { fileSize: MB, files: MAX_FILES } }));

/** El formulario solo lleva textos: `targets` y `choices` van en JSON. */
class PlansDto {
  /** Posición del archivo a `{ planCode, number }`, para los que no dicen su plan en el nombre. */
  @IsOptional() @IsString() @MaxLength(50_000)
  targets?: string;

  /** Id de cada caso a la opción elegida. */
  @IsOptional() @IsString() @MaxLength(1_000_000)
  choices?: string;
}

class PlansPreviewDto extends PlansDto {
  /** Posición del archivo del que se quieren las filas. */
  @IsOptional() @Matches(/^\d{1,3}$/)
  detail?: string;
}

class PlansImportDto extends PlansDto {
  @Matches(/^[0-9a-f]{64}$/, { message: 'Falta la vista previa de los archivos' })
  token!: string;
}

const formSchema = (extra: Record<string, { type: string; description: string }>, required: string[] = []) => ({ schema: { type: 'object',
  required: ['files', ...required], properties: {
    files: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'plan-<carrera>-<número>.csv. Hasta 200, 1 MB cada uno y 4 MB en total.' },
    targets: { type: 'string', description: 'JSON, por ejemplo {"0":{"planCode":"020","number":335}}, para los que no lo dicen en el nombre.' },
    choices: { type: 'string', description: 'JSON del id de cada caso a la opción elegida. Sin él vale la sugerida.' }, ...extra } } });

@ApiTags('administración')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'La cuenta no es de administrador.' })
@ApiPayloadTooLargeResponse({ description: 'Un archivo pasa de 1 MB o entre todos pasan de 4 MB.' })
@ApiServiceUnavailableResponse({ description: 'La conexión a PostgreSQL no está configurada.' })
@UseGuards(AdminGuard)
@Controller('admin/study-plans')
export class StudyPlanController {
  constructor(private readonly plans: StudyPlanImport) {}

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Muestra qué cambiarían uno o varios CSV en sus planes, sin guardar nada (R130)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(formSchema({ detail: { type: 'string', description: 'Posición del archivo del que se quieren las filas.' } }))
  @ApiOkResponse({ description: 'semester, plans con sus totales, casos, errores y detail, cuántos cambiarían y el token para confirmar.' })
  @ApiBadRequestResponse({ description: 'Sin archivos, con más de 200, con targets o choices que no se entienden, o con una opción que no es de su caso.' })
  @planFiles()
  preview(@UploadedFiles() files: UploadedPlan[] | undefined, @Body() body: PlansPreviewDto): Promise<PlansPreview> {
    return this.plans.preview(requestFrom(files, body), body.detail === undefined ? null : Number(body.detail));
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({ summary: 'Aplica lo que mostró la vista previa: todos los planes sin errores, o ninguno (R041)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody(formSchema({ token: { type: 'string', description: 'El de la vista previa.' } }, ['token']))
  @ApiOkResponse({ description: 'plans con lo que cambió en cada uno, y skipped, los archivos que no se cargaron.' })
  @ApiBadRequestResponse({ description: 'PLAN_FILE_INVALID: ningún archivo se puede cargar. También una solicitud incompleta.' })
  @ApiConflictResponse({ description: 'PLAN_PREVIEW_CHANGED: algo cambió desde la vista previa y hay que revisar otra vez.' })
  @planFiles()
  apply(@UploadedFiles() files: UploadedPlan[] | undefined, @Body() body: PlansImportDto): Promise<PlansImportResult> {
    return this.plans.apply(requestFrom(files, body), body.token);
  }
}

interface UploadedPlan { originalname: string; buffer: Buffer }

function requestFrom(files: UploadedPlan[] | undefined, { targets, choices }: PlansDto): PlansRequest {
  if (!files?.length) throw new BadRequestException('Adjunta al menos un CSV');
  if (files.reduce((sum, { buffer }) => sum + buffer.length, 0) > MAX_TOTAL_BYTES) {
    throw new PayloadTooLargeException('Los archivos suman más de 4 MB. Cárgalos por partes.');
  }
  const isTarget = (value: unknown): value is PlanTarget => {
    const { planCode, number } = (value ?? {}) as Partial<PlanTarget>;
    return typeof planCode === 'string' && planCode.length <= 10 && Number.isInteger(number) && number! > 0 && number! < 1e9;
  };
  const byFile = entriesOf(targets, isTarget, 'Cada archivo necesita el código de su carrera y el número del plan');
  return {
    // El lector del formulario entrega los nombres como si fueran latin1.
    files: files.map(({ originalname, buffer }) => ({ name: Buffer.from(originalname, 'latin1').toString('utf8'), content: buffer })),
    targets: new Map(byFile.map(([file, target]) => [Number(file), target])),
    choices: new Map(entriesOf(choices, (value): value is string => typeof value === 'string', 'Cada caso necesita una de sus opciones')),
  };
}

/** Pares de un objeto JSON; 400 con `problem` si no es un objeto o alguno de sus valores no sirve. */
function entriesOf<T>(text: string | undefined, isValid: (value: unknown) => value is T, problem: string): [string, T][] {
  let value: unknown = {};
  try { value = JSON.parse(text ?? '{}'); } catch { value = null; }
  const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null;
  if (!entries?.every((entry): entry is [string, T] => isValid(entry[1]))) throw new BadRequestException(problem);
  return entries;
}
