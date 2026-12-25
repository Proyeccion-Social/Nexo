import { ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac, randomBytes } from 'node:crypto';

export function signingSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new ServiceUnavailableException('JWT_SECRET debe contener al menos 32 bytes');
  }
  return secret;
}

/** Secreto de 32 bytes para una cookie o un enlace; en la base solo se guarda su resumen. */
export const newSecret = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
/** Correos e IP de los contadores: sin JWT_SECRET no se pueden relacionar con nadie. */
export const hmac = (value: string) => createHmac('sha256', signingSecret()).update(value).digest('hex');
