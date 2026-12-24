-- Cuentas: sesiones, verificación del correo, recuperación y límite de intentos (R045–R048, R062).
-- Solo añade: el código anterior sigue funcionando con este esquema.
BEGIN;

-- Las cuentas que ya existen quedan con las dos columnas en NULL: sin verificar y sin plazo de borrado.
-- Solo el registro pone verify_by (D067).
ALTER TABLE users
  ADD COLUMN email_verified_at TIMESTAMPTZ,
  ADD COLUMN verify_by TIMESTAMPTZ;
CREATE INDEX ix_users_verify_by ON users (verify_by) WHERE email_verified_at IS NULL;

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL,
  previous_hash CHAR(64),
  rotated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_sessions_user ON sessions (user_id);

CREATE TABLE email_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose VARCHAR(10) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT uq_email_tokens_hash UNIQUE (token_hash),
  CONSTRAINT ck_email_tokens_purpose CHECK (purpose IN ('VERIFY', 'RESET'))
);
CREATE INDEX ix_email_tokens_user ON email_tokens (user_id, purpose);

-- Apodo y código de un registro que no creó cuenta, para no revelar qué correos existen (D077).
CREATE TABLE signup_reservations (
  id BIGSERIAL PRIMARY KEY,
  nickname VARCHAR(30) NOT NULL,
  student_code VARCHAR(11) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_signup_reservations_nickname ON signup_reservations (nickname);
CREATE INDEX ix_signup_reservations_code ON signup_reservations (student_code);

-- Correo e IP solo como HMAC (D079).
CREATE TABLE auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  action VARCHAR(30) NOT NULL,
  email_hash CHAR(64),
  ip_hash CHAR(64),
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_auth_attempts_email ON auth_attempts (action, email_hash, at);
CREATE INDEX ix_auth_attempts_ip ON auth_attempts (action, ip_hash, at);

COMMIT;
