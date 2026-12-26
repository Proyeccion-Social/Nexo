import Joi from 'joi';

export type Profile = 'local' | 'test' | 'production';

/** Error de configuración: el mensaje nombra variables y motivos, nunca valores. */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Configuración inválida: ${problems.join('; ')}`);
    this.name = 'ConfigError';
  }
}

/** `production` y `test` son perfiles propios; `development` o ausente es `local` (D024). */
export function profileOf(env: Record<string, unknown>): Profile {
  const value = env.NODE_ENV;
  if (value === undefined || value === '' || value === 'development') return 'local';
  if (value === 'production' || value === 'test') return value;
  throw new ConfigError(['NODE_ENV (debe ser development, test o production)']);
}

const MIN_SECRET_BYTES = 32;

const postgresUrl = Joi.string().custom((value: string, helpers) => {
  try {
    const url = new URL(value);
    if (url.protocol === 'postgres:' || url.protocol === 'postgresql:') return value;
  } catch {
    // La URL no se puede interpretar: se informa sin repetirla.
  }
  return helpers.error('postgres.url');
}).messages({ 'postgres.url': 'debe ser una URL postgres:// o postgresql://' });

const secret = Joi.string().custom((value: string, helpers) =>
  Buffer.byteLength(value) >= MIN_SECRET_BYTES ? value : helpers.error('secret.short'))
  .messages({ 'secret.short': `debe tener al menos ${MIN_SECRET_BYTES} bytes` });

/** Variables propias de Nexo, además de NODE_ENV y PORT. La guía de despliegue las explica todas. */
export const VARIABLES = ['DATABASE_URL', 'JWT_SECRET', 'PYTHON_BIN', 'APP_URL', 'SQS_QUEUE_URL', 'AWS_REGION', 'SUPPORT_EMAIL', 'TRUST_PROXY_HOPS'] as const;

/** Dirección pública de la interfaz en local; en production APP_URL es obligatoria. */
export const LOCAL_APP_URL = 'http://localhost:5173';

/** Proxies de confianza para leer la IP del cliente: el de Vercel en production y ninguno fuera (D080). */
export function trustProxyHops(env: Record<string, unknown>): number {
  const value = env.TRUST_PROXY_HOPS;
  return value === undefined || value === '' ? (profileOf(env) === 'production' ? 1 : 0) : Number(value);
}

/** Esquema de cada perfil: obligatoria, opcional o ausente según D024 y D084. */
function schemaFor(profile: Profile): Joi.ObjectSchema {
  const databaseUrl = profile === 'production' ? postgresUrl.required() : postgresUrl.optional();
  const jwtSecret = profile === 'test' ? secret.optional() : secret.required();
  const production = profile === 'production';
  const appUrl = Joi.string().uri({ scheme: production ? ['https'] : ['http', 'https'] });
  const queueUrl = Joi.string().uri({ scheme: ['https'] });
  const supportEmail = Joi.string().email({ tlds: false });
  return Joi.object({
    APP_URL: production ? appUrl.required() : appUrl.optional(),
    SQS_QUEUE_URL: production ? queueUrl.required() : Joi.string().optional(),
    AWS_REGION: Joi.string().optional(),
    SUPPORT_EMAIL: production ? supportEmail.required() : supportEmail.optional(),
    TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(5).optional(),
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    PYTHON_BIN: Joi.string().optional(),
  }).unknown(true);
}

/**
 * Valida la configuración del proceso y devuelve el entorno ya normalizado.
 * Un valor vacío (por ejemplo `DATABASE_URL=` de un .env) cuenta como ausente.
 */
export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  const profile = profileOf(env);
  const normalized: Record<string, unknown> = { ...env };
  for (const name of VARIABLES) {
    if (normalized[name] === '') delete normalized[name];
  }
  const { error } = schemaFor(profile).validate(normalized, { abortEarly: false });
  if (error) {
    // Joi puede incluir el valor en su mensaje; solo se usan el nombre y el tipo de fallo.
    const problems = error.details.map((detail) => {
      const name = String(detail.path[0]);
      if (detail.type === 'any.required') {
        return `${name} (obligatoria en ${profile === 'production' ? 'production' : 'este perfil'})`;
      }
      return `${name} (${detail.message.replace(/^".*?" /, '').replace(/"[^"]*"/g, '…')})`;
    });
    throw new ConfigError(problems);
  }
  return normalized;
}
