# Proposal

## Why

La interfaz actual copia la identidad de Atlas, depende de fuentes externas, exige desplazamiento horizontal en el móvil, vive dentro del servidor y no tiene página de inicio. Además, cambiar el grupo de una materia obliga a quitarla. La 1.0 necesita una aplicación web propia y accesible sobre la que construir el planificador nuevo.

## What Changes

- Aplicación web propia en web/, con una dirección por vista.
- Cambio de grupo con un clic desde la tabla de materias y la búsqueda, con vista previa en el calendario.
- Página de inicio con las opciones del portal; el planificador queda a un clic.
- **BREAKING:** el servidor deja de servir la interfaz en /app/.
- Las vistas actuales se migran sin perder funciones y Progreso se oculta; su API no cambia.
- Exportación a JPG, además de PNG y PDF.
- Calendario de lunes a sábado, con el domingo solo si se usa y horas ajustadas a lo ocupado.
- Sistema de diseño propio: tokens, modo claro y oscuro, tipografía, iconos, logotipo y siete componentes base.
- Accesibilidad WCAG 2.2 AA, incluido mover bloques personales con el teclado.
- Funcionamiento de 360 a 1920 px sin desplazamiento horizontal, y en las dos últimas versiones de Chrome, Firefox, Edge y Safari.
- Términos leídos y aceptados antes del registro, y avisos en una franja descartable y en el pie.
- Cada página carga en 5 segundos o menos con 3G, con 1 MB o menos, y las fuentes las sirve la propia aplicación.
- docker-compose levanta también la API y la interfaz en local, además de la base.

## Capabilities

### New Capabilities

- `design-system`: identidad visual propia de Nexo, con sus modos de color y sus componentes base.

### Modified Capabilities

- `planner-web`: la interfaz pasa a ser una aplicación propia, suma página de inicio y exportación a JPG, ajusta los días del calendario, oculta Progreso y agrega accesibilidad, adaptación a pantallas, navegadores compatibles, avisos legales y límites de carga.
- `schedule-planner`: cambio de grupo y estado de cada grupo antes de elegirlo; las reglas existentes no cambian.
- `deployment-platform`: el servidor de la API deja de servir la interfaz, y docker-compose puede levantar la aplicación completa en local.

## Impact

- web/ (nuevo), public/app/ (se elimina), src/planner (reglas del horario y cambio de grupo), src/app.ts (deja de servir archivos estáticos), pruebas, CI, README y specs globales.
- Dependencias nuevas de la interfaz: Vite, React y Radix.
- La API conserva sus rutas y suma las de los grupos de una materia y el cambio de grupo. Sin cambios en src/catalog ni en la base de datos.
- Fuera de alcance: el resto del planificador nuevo, filtros nuevos, cuentas, avisos, reportes, imágenes del diseño y cualquier despliegue.
