// Conexión de los comandos que cargan datos: las cargas de src/offer/ reciben un ejecutor con `query` y `transaction`.
import pg from 'pg';
import { clientOptions } from '../../dist/database/connection-options.js';

/** Se conecta a `url`, llama a `work` con el ejecutor y cierra, también si falla. */
export async function withDatabase(url, work) {
  const client = new pg.Client(clientOptions(url));
  const query = async (sql, params = []) => (await client.query(sql, params)).rows;
  try {
    await client.connect();
    return await work({
      query,
      async transaction(change) {
        await client.query('BEGIN');
        try {
          const result = await change({ query });
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      },
    });
  } finally {
    await client.end();
  }
}
