import { SetMetadata } from '@nestjs/common';

export const ALLOW_UNVERIFIED = 'allowUnverified';
/** Excepción a la regla de que sin correo verificado no se cambia nada (D081): borrar la cuenta propia, o un POST que solo lee. */
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED, true);
