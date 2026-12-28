# Demo local

Nexo completo en tu equipo, con datos ficticios. Necesitas Node 24 y pnpm 11.25.0; no hace falta PostgreSQL ni Docker.

```sh
pnpm install --frozen-lockfile
pnpm run demo
```

Tarda alrededor de un minuto. Cuando diga «Demo de Nexo lista», abre `http://127.0.0.1:4180`.

| Cuenta | Correo | Contraseña |
| --- | --- | --- |
| Estudiante | `estudiante.demo@udistrital.edu.co` | `Demo-Nexo-2027` |
| Administrador | `admin.demo@udistrital.edu.co` | `Demo-Nexo-2027` |

## Qué mostrar

1. **Sin cuenta:** «Armar mi horario», buscar una materia, elegir un grupo y exportar la imagen.
2. **Estudiante:** «Planificador» tiene un horario armado: agrega una materia sin grupo, deshaz el cambio, duplica el horario y compáralo con «Comparar». En «Mis reportes» hay uno en cada estado, con su respuesta.
3. **Administrador:** «Administrar → Reportes» para responder uno, y luego verlo con la otra cuenta. Usa otro navegador o una ventana privada para tener las dos abiertas.
4. **Cuenta nueva:** crea una con cualquier correo `@udistrital.edu.co` inventado. El enlace de confirmación aparece en la terminal.

## Ten en cuenta

- Las materias tienen nombres comunes, pero los docentes, créditos, grupos y horarios son inventados.
- Todo se pierde al cerrar con `Ctrl+C`. La próxima vez empieza igual.
- No usa tu `.env` ni otra base, y no envía correos. Solo se abre desde el mismo equipo.
- Cargar los PDF de horarios necesita además Python: ver [Cargar la oferta](../README.md#cargar-la-oferta).
- Si el puerto está ocupado: `pnpm run demo --port 4200`.
- El comando vuelve a compilar, así que reemplaza `dist/` y `web/dist/`.
