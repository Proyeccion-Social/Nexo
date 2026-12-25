## Why

Los datos de la oferta salen de PDF y cambian durante el semestre, pero hoy un estudiante no tiene cómo avisar de un error ni saber si alguien lo revisó (HOR-15, ESTUD-06, ADMIN-07; R049–R054).

## What Changes

- Enviar reportes con tipo, descripción, contexto y una copia de lo reportado; 10 por usuario cada 24 horas.
- Consultar los propios reportes con su estado y la nota del administrador.
- Bandeja de administración con filtros, cambio de estado e historial que no se edita.
- La búsqueda marca los grupos con reportes de horario abiertos.
- Borrar la cuenta borra sus reportes.

## Capabilities

### New Capabilities

- `feedback-reports`: envío, seguimiento y atención de reportes.

### Modified Capabilities

- `academic-catalog`: marca de reporte abierto en la búsqueda (R054).

## Impact

Módulo `feedback`, un campo nuevo en `GET /catalog/subjects`, migración `0006`. Sin cambios en `web/` ni dependencias nuevas.
