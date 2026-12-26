# Respaldo y restauración

Dos comandos guardan la base de Nexo en un archivo y la restauran en una base vacía. Están probados con PostgreSQL local. **Contra Neon no se han probado todavía.**

El respaldo diario automático aún no existe: falta decidir dónde se guardan los archivos ([despliegue.md](despliegue.md#lo-que-falta-para-publicar)).

## Antes de empezar

- El proyecto instalado con `pnpm install --frozen-lockfile`.
- `pg_dump` y `psql`, de una versión igual o mayor que la del servidor. Si no están en el `PATH`, indica su carpeta en `PG_BIN`.
- `DATABASE_URL` definida en la terminal. En Neon, la URL **directa**, sin pooler. Estos comandos no leen `.env`.

## Respaldar

```sh
export DATABASE_URL='<URL directa de la base>'
pnpm run db:backup nexo-2027-01-15.sql.gz
```

En PowerShell, la primera línea es `$env:DATABASE_URL = '<URL directa de la base>'`.

Se puede hacer con Nexo en uso. El comando no reemplaza un archivo que ya exista.

**El archivo lleva correos, códigos estudiantiles y contraseñas cifradas de forma irreversible (hashes), y no está protegido con clave.** Guárdalo en un lugar privado con acceso limitado. Nunca en el repositorio, que es público, ni como artefacto de GitHub Actions. Git ignora los `.sql.gz`, pero no lo fuerces.

## Restaurar

1. Crea una base nueva y vacía. En Neon, otra base o rama; en local, `createdb nexo_restaurada`.
2. Apunta `DATABASE_URL` a esa base y restaura:

   ```sh
   pnpm run db:restore nexo-2027-01-15.sql.gz
   ```

3. Espera el mensaje «Restauración completa». El comando ya comparó el contenido de cada tabla con el del momento del respaldo.
4. Ejecuta `pnpm run db:migrate`, por si el código es más nuevo que el respaldo.
5. Arranca Nexo con esa base, ingresa con una cuenta y revisa un horario.
6. Solo entonces cambia la `DATABASE_URL` de la aplicación. Conserva la base anterior hasta estar seguro.

Si algo falla, la base nueva queda vacía y puedes repetir. Si la base ya tiene tablas, el comando no hace nada.

Restaurar ejecuta el SQL del archivo: usa solo respaldos hechos por ustedes.

## Qué cambia al restaurar

- **Las sesiones no se guardan.** Todas las personas vuelven a ingresar con su contraseña de siempre.
- **Los enlaces de correo tampoco.** Quien no había confirmado su cuenta, o pedía otra contraseña, solicita un enlace nuevo. Una cuenta sin confirmar conserva su plazo de 24 horas y se borra si ya venció.
- **Vuelven las cuentas eliminadas después del respaldo.** Antes de abrir Nexo al público hay que eliminarlas otra vez, así que anota la fecha del respaldo y las cuentas que se hayan borrado desde entonces. Nexo no lleva una lista de cuentas eliminadas.
- **Se pierde lo guardado después del respaldo.**

## Cuándo probarlo

Restaura el último respaldo en una base aparte al menos una vez por semestre, antes de las inscripciones.
