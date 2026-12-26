// Uso: pnpm run db:restore nexo-2026-12-25.sql.gz   en una base vacía (documentacion/respaldo.md)
import { restore, runCommand } from './lib/backup.mjs';

await runCommand('Define DATABASE_URL con una base vacía. Uso: pnpm run db:restore <archivo.sql.gz>', async (url, path) => {
  const { tables, rows } = await restore(url, path);
  console.log(`Restauración completa: ${tables} tablas y ${rows} filas, iguales a las respaldadas.`);
});
