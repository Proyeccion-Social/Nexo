# 19-ux-refinements: ajustes de la revisión de interfaz

Revisión de `develop` con la demo, a 360, 768 y 1440 px. No cambia la API, los datos ni las reglas.

## Cambios

1. El botón «Cerrar aviso» mide 44 px de ancho (medía 18).
2. Por debajo de 1024 px, los enlaces del pie miden al menos 44 px de alto (medían 20).
3. Los campos de contraseña tienen «Mostrar» y «Ocultar».
4. «Mis horarios» sin sesión enlaza al planificador y dice dónde queda el horario sin cuenta.
5. La guía de inscripción termina con «Armar mi horario».
6. Los formularios de correo, contraseña nueva y verificación no dejan hueco por los avisos vacíos.
7. El ejemplo del campo «Semestre» dice «Ej.: 2027-1», para que no parezca escrito.

8. «Dejar como semestre activo» ya no viene marcado al cargar la oferta.
9. En el registro, cada error sale junto a su campo y el foco va al primero. La validación sigue siendo la de la API: cambia D047 solo en dónde se muestra.
10. Los mensajes de correo y contraseña del registro salen en español.
11. En «Mis horarios», «Abrir» pasa a llamarse «Editar».
12. Las pestañas de los horarios miden al menos 132 px; si no caben, la tira se desplaza.
13. Al pasar de una vista a otra ya no hay fundido; se conserva al cambiar de horario. Modifica R058, que pide mostrar gradualmente el cambio de vista.
14. Tras la revisión por módulos: aviso en vez de página en blanco si una vista no carga; sin salto arriba al navegar; un toque fuera no borra un reporte escrito; errores de ingreso y recuperación en español; foco correcto en registro, color, filtros y créditos; «Reintentar» en semestres y reportes; las líneas de créditos no encontradas se conservan; el cruce de un bloque ya no tapa la clase; y ajustes menores de texto y espacio.
15. El calendario muestra siempre de lunes a sábado, y el domingo solo si tiene algo. Modifica R042, que ocultaba los días vacíos de los extremos.
16. Al cambiar la contraseña con la sesión abierta ya no sale «Tu sesión venció».
17. El detalle de un horario deja escoger «Día / Semana» en celular y tableta.
18. El aviso de cruce escribe las horas como «7:00 a 9:00».
19. Por debajo de 1024 px los créditos se ven una sola vez, en la barra de abajo.
20. En «Comparar», cada hora queda a la misma altura en los dos calendarios (R180). Un salón largo que por muy poco no cabe
    junta un poco sus letras en vez de partirse.

## Pendiente de decisión (no implementado)

- Ninguno de los hallazgos de esta revisión queda por decidir.
