// Carga sedes y planes de estudio en DATABASE_URL (requiere 0001 y 0002). Es idempotente.
// Las materias, grupos y horarios se cargan desde los PDF oficiales (panel de administración
// o pnpm run db:import-offer).
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { clientOptions } from '../dist/database/connection-options.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Define DATABASE_URL antes de cargar los datos de referencia.');
  process.exitCode = 1;
} else {
  const sql = await readFile(new URL('../migrations/seed/reference.sql', import.meta.url), 'utf8');
  const client = new pg.Client(clientOptions(url));
  try {
    await client.connect();
    await client.query(sql);
    console.log('Sedes y planes de estudio cargados.');
  } catch (error) {
    console.error('No se pudieron cargar:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
