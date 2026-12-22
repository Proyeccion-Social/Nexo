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

/** Esquema de cada perfil: obligatoria, opcional o ausente según D024. */
function schemaFor(profile: Profile): Joi.ObjectSchema {
  const databaseUrl = profile === 'production' ? postgresUrl.required() : postgresUrl.optional();
  const jwtSecret = profile === 'test' ? secret.optional() : secret.required();
  return Joi.object({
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
  for (const name of ['DATABASE_URL', 'JWT_SECRET', 'PYTHON_BIN']) {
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
