## Why

La API ya permite consultar y eliminar la cuenta (feature 9) y reportar problemas con seguimiento (feature 10), pero nada de eso se puede usar desde la interfaz (ESTUD-01, ESTUD-02, ESTUD-04, ESTUD-06, HOR-15, ADMIN-07).

## What Changes

- «Mi cuenta» con los datos propios, el cambio de contraseña por correo y la eliminación con contraseña.
- Formulario de reporte en el menú y en el pie, listo para abrirse con una materia, un grupo o una sesión.
- «Mis reportes» con el estado y la nota del administrador.
- Bandeja de administración con filtros, historial y cambio de estado.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `planner-web`: R120 a R124.

## Impact

Solo `web/` y su documentación. Sin cambios en la API, la base ni las dependencias.
