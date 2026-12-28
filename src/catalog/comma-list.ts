import { Transform } from 'class-transformer';

/** Lista separada por comas de una consulta. Un parámetro repetido llega como lista y no pasa la validación. */
export const CommaList = () => Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.split(',') : value === undefined ? undefined : false);

/** Identificador positivo de una consulta, todavía como texto. */
export const ID = /^[1-9]\d{0,14}$/;
