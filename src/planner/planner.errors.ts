import {
  BadRequestException, Catch, ConflictException, NotFoundException, type ArgumentsHost, type HttpException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { InvalidValue, NotInSchedule, RuleViolation } from './domain/errors.js';

type PlannerError = RuleViolation | NotInSchedule | InvalidValue;

function toHttp(error: PlannerError): HttpException {
  if (error instanceof RuleViolation) {
    const { code, message, conflicts } = error;
    return new ConflictException({ statusCode: 409, error: 'Conflict', code, message,
      ...(conflicts.length ? { conflicts } : {}) });
  }
  return error instanceof NotInSchedule ? new NotFoundException(error.message) : new BadRequestException(error.message);
}

/** Traduce los errores del horario a HTTP: 409 con un código estable por regla, 404 y 400. */
@Catch(RuleViolation, NotInSchedule, InvalidValue)
export class PlannerErrorFilter extends BaseExceptionFilter {
  override catch(error: PlannerError, host: ArgumentsHost): void {
    super.catch(toHttp(error), host);
  }
}
