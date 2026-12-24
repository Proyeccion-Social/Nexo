## Why

Hoy la sesión se pierde al cerrar la pestaña, el correo institucional no se comprueba, no hay forma de recuperar la contraseña ni de borrar la cuenta, y el registro revela qué correos existen (INI-02, INI-03, INI-06, ESTUD-02, ESTUD-04; R045–R048, R062).

## What Changes

- Sesión persistente con token de renovación en cookie y cierre de sesión.
- **BREAKING**: una cuenta nueva no entra hasta verificar su correo, y se borra si no lo hace en 24 horas.
- **BREAKING**: las cuentas actuales sin verificar entran y ven, pero no guardan cambios.
- **BREAKING**: el registro deja de responder 409 por correo o código repetido.
- **BREAKING**: el ingreso entrega un token de 15 minutos en vez de 1 hora.
- Recuperación de contraseña, consulta y borrado de la cuenta, límite de intentos.
- Correos por una interfaz `Mailer`, con consola en local y SQS en producción.
- Dependencias actualizadas sin avisos de seguridad.

## Capabilities

### New Capabilities

- `user-accounts`: sesión, verificación, recuperación, borrado, límites y correos.

### Modified Capabilities

- `planner-web`: la cuenta en la interfaz (R087).
- `deployment-platform`: dependencias sin avisos (R088).

## Impact

API de `auth`, rutas que guardan datos, migración `0004`, `web/` fuera de `views/planner` y `views/schedule`, configuración nueva (dirección pública y cola) y una dependencia para SQS.
