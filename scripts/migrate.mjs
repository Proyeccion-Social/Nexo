// Uso: pnpm run db:migrate                         aplica las migraciones pendientes
//      pnpm run db:migrate -- --mark-applied 0002  registra, sin ejecutar, una base creada a mano
// Con Neon usa la URL directa (sin pooler). Nunca imprime la cadena de conexión.
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { clientOptions } from '../dist/database/connection-options.js';
import { loadMigrations, markApplied, migrate, MigrationError } from './lib/migrations.mjs';

const USAGE = 'Define DATABASE_URL. Uso: pnpm run db:migrate [-- --mark-applied NNNN]';
const url = process.env.DATABASE_URL;
const args = process.argv.slice(2);
const markIndex = args.indexOf('--mark-applied');
if (!url || (markIndex !== -1 && !args[markIndex + 1])) {
  console.error(USAGE);
  process.exitCode = 1;
} else {
  const client = new pg.Client(clientOptions(url));
  const adapter = { query: (sql, params) => client.query(sql, params), exec: async (sql) => { await client.query(sql); } };
  try {
    await client.connect();
    const migrations = await loadMigrations(fileURLToPath(new URL('../migrations/', import.meta.url)));
    if (markIndex !== -1) {
      const marked = await markApplied(adapter, migrations, args[markIndex + 1], console.log);
      console.log(`Marcadas ${marked.length} migración(es) sin ejecutarlas.`);
    } else {
      const { applied, unchanged } = await migrate(adapter, migrations, console.log);
      console.log(`Migraciones: ${applied.length} aplicada(s), ${unchanged} sin cambios.`);
    }
  } catch (error) {
    console.error(error instanceof MigrationError ? error.message : `Error de migración: ${error.code ?? error.message}`);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}
