# Planes de estudio

Las materias de cada plan de estudios de la universidad, en los CSV que carga Nexo. Salen del reporte «Otros Planes de Estudio» del Sistema de Gestión Académica (SGA) de la Universidad Distrital. La fecha de consulta de cada plan está en `planes.csv`. Nexo no es oficial: ante una diferencia, vale lo que diga la universidad.

**Todos los CSV los escribe `pnpm run plans:build`. No se corrigen a mano:** el cambio se perdería la próxima vez. Si un dato está mal porque se leyó mal, se corrige la regla en [plan-normalize.ts](../../src/study-plans/plan-normalize.ts). Si está mal en el SGA, se espera a que la universidad lo cambie.

| Archivo | Qué trae |
| --- | --- |
| `plan-<carrera>-<número>.csv` | Las materias de un plan, con sus créditos, semestre, tipo y prerrequisitos |
| `planes.csv` | Todos los planes: cuáles son vigentes, su estado, los créditos que declara el SGA y los que se leyeron |
| `carreras.csv` | La única lista de carreras de Nexo. De ella sale [reference.sql](../../migrations/seed/reference.sql) |
| `electivos-extrinsecos.csv` | Las electivas que comparten todas las carreras |
| `avisos.csv` | Lo que se dedujo o llamó la atención. Es solo para consultar: ningún aviso espera una respuesta |

La carrera va con el código que usa Nexo, el de los horarios. Si en el SGA tiene otro, está en la columna `codigo_sga` de `carreras.csv`; `repite` dice que es la misma carrera con un código anterior.

## Cargarlos en Nexo

```sh
pnpm run db:import-plans                                   # todos
pnpm run db:import-plans data/study-plans/plan-020-335.csv # solo algunos
```

No pregunta nada. Al terminar dice qué cargó, qué no y por qué, y repetirlo no cambia nada. También se pueden subir desde la interfaz, como explica el [README principal](../../README.md#cargar-planes-de-estudio).

## Actualizarlos

Conviene hacerlo cada semestre, o cuando la universidad publique un plan nuevo. Hace falta Chrome, una sesión propia del SGA y Python 3, sin instalar nada más.

1. Crea una carpeta vacía **fuera del repositorio**.
2. En Chrome, entra al SGA con tu cuenta y abre la página donde está el enlace «Otros Planes de Estudio».
3. Abre la consola (F12, pestaña «Consola»), pega el contenido de [extraer-planes-sga.js](../../scripts/sga/extraer-planes-sga.js) y presiona Enter. Pulsa «Elegir la carpeta y empezar» y elige la carpeta. Tarda varios minutos, y se puede pausar. Si se detiene, repite este paso con la misma carpeta: sigue donde iba.
4. Haz lo mismo con [extraer-electivos-sga.js](../../scripts/sga/extraer-electivos-sga.js), en la misma carpeta.
5. En el repositorio, corre `pnpm run plans:build <carpeta>`. Si falta una página o alguna quedó a medias, lo dice y no cambia nada.
6. Mira los cambios con `git diff`: con las mismas páginas los archivos salen idénticos, así que todo lo que aparezca lo cambió la universidad.

Los scripts usan la sesión que ya está abierta. No piden ni leen la clave, y no envían nada a ningún sitio: solo escriben en la carpeta. **Las páginas guardadas traen los enlaces de tu sesión: no las compartas ni las subas.** De ellas solo pasan a los CSV los datos de las materias.

## Qué reglas se aplican

- **Vigente:** el plan completo de número más alto de cada carrera, o uno por énfasis si la carrera se divide en ellos.
- **Incompleto:** el SGA trae menos del 90 % de los créditos que él mismo declara para el plan. Se carga hasta donde llega y nunca es vigente. Cuando la universidad lo termine de registrar, la siguiente actualización lo deja como vigente.
- **No cuadra:** las materias leídas no suman el total que dice el reporte. Queda su CSV para revisarlo, y no se carga.
- **Sin materias:** está en el SGA, pero vacío. No tiene CSV.
- **Tipo:** «Electivo», sin más, es intrínseca. El componente propedéutico es `PROPEDEUTICA` en una tecnología y obligatorio en una ingeniería.
- **Un dato que el SGA no dice, o que se contradice, queda vacío.** Nunca se supone.
