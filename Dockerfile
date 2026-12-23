# Imagen para correr Nexo en local. La API y la interfaz usan la misma (ver docker-compose.yml).
FROM node:24-slim

# Python es para leer los PDF de la oferta.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3-venv \
  && npm install --global pnpm@11.25.0 \
  && install -d -o node -g node /app

USER node
WORKDIR /app

COPY --chown=node:node scripts/pdf-extractor/requirements.txt scripts/pdf-extractor/
RUN python3 -m venv scripts/pdf-extractor/.venv \
  && scripts/pdf-extractor/.venv/bin/pip install --no-cache-dir -r scripts/pdf-extractor/requirements.txt

COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node web/package.json web/
RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .
RUN pnpm run build && pnpm run web:build
