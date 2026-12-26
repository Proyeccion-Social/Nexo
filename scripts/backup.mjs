// Uso: pnpm run db:backup nexo-2026-12-25.sql.gz   (documentacion/respaldo.md)
import { backup, runCommand } from './lib/backup.mjs';

await runCommand('Define DATABASE_URL. Uso: pnpm run db:backup <archivo.sql.gz>', async (url, path) => {
  const { tables, rows } = await backup(url, path);
  console.log(`Respaldo listo: ${tables} tablas y ${rows} filas en ${path}.`);
  console.log('Lleva datos personales: guárdalo en un lugar privado, nunca en el repositorio.');
});
