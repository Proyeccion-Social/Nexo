// Páginas inventadas con la forma de las que guardan los scripts de scripts/sga/. Ningún dato es de la universidad.
import { mkdir, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Lo que nunca debe salir de una página: la sesión, el nombre y el correo de quien la guardó. */
export const PRIVATE = { session: 'SESION-INVENTADA-123', person: 'PERSONA INVENTADA', mail: 'persona@ejemplo.invalid' };
const LINK = `https://ejemplo.invalid/index.php?index=${PRIVATE.session}&usuario=${PRIVATE.mail}`;

const row = (...cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
const link = (text, attributes = '') => `<a href="${LINK}" ${attributes}>${text}</a>`;
/** El contenido va dentro de otra tabla, como en el SGA, con los datos de la sesión alrededor. */
const page = (rows) => `<!DOCTYPE html><html><head><script>var sesion = "${LINK}";</script><style>td { color: red }</style></head><body>
<table><tr><td>${PRIVATE.person}<br>${link('Cerrar sesión')}<table>${rows.flat(Infinity).join('\n')}</table></td></tr></table></body></html>`;

/** @param faculties `{ nombre: [[código, nombre de la carrera]] }`. */
export const listPage = (faculties) => page(Object.entries(faculties).map(([faculty, careers]) => [row(faculty),
  careers.map(([code, name]) => row(code, link(name), link('Ver')))]));

/**
 * @param sections `{ level, subjects, slots, total }`. `level` null es el componente propedéutico. Una materia es
 *   `[código, nombre, créditos, clasificación]`, y con un quinto valor `true` es de las que se escogen para un cupo.
 */
export const planPage = ({ number, name = '', declared = null, sections, requirements = false }) => page([
  row('Mi Plan de Estudio', link('Imprimir'), link('Otros planes'), link(requirements ? 'Requisitos' : '')),
  row(`PLAN DE ESTUDIOS EN CR&Eacute;DITOS N&Uacute;MERO ${number}${name && ` - ${name}`}`),
  sections.map(({ level, subjects = [], slots = [], total }) => [
    row(level === null ? 'COMPONENTE PROPEDÉUTICO' : `PERIODO DE FORMACIÓN ${level}`), row('Cod.', 'Nombre', 'Créditos', 'HTD', 'HTC', 'HTA', 'Clasificación'),
    subjects.map(([code, title, credits, kind, option]) => row(option ? link(code, 'class="agrupado"') : code, title, credits, 2, 2, 5, kind)),
    slots.map((credits, index) => row(`Electiva ${index + 1}`, credits, '', '')),
    row(`TOTAL DE CRÉDITOS: ${total}`)]),
  row('RANGOS DE CRÉDITOS INGRESADOS POR EL COORDINADOR'), row(`Total de créditos: ${declared ?? 0}`)]);

/** @param requirements `[código, prerrequisito, 'SI' o 'NO' si hay que aprobarlo]`. */
export const requirementsPage = (number, requirements) => page([row(`REQUISITOS DEL PLAN DE ESTUDIOS ${number}`),
  requirements.map(([code, prerequisite, mustPass]) => row(code, 'Materia', 1, prerequisite, 'Requisito', mustPass))]);

/** @param electives con la misma forma que las materias de `planPage`. */
export const electivesPage = (electives) => page(electives.map(([code, name, credits, kind]) => row(code, name, credits, 2, 0, 4, kind)));

/** Escribe `{ archivo: contenido }` en la carpeta, con la fecha en que se habrían guardado. */
export async function writePages(folder, pages, savedAt = new Date('2026-03-02T03:00:00Z')) {
  await mkdir(folder, { recursive: true });
  for (const [name, content] of Object.entries(pages)) {
    await writeFile(join(folder, name), content);
    await utimes(join(folder, name), savedAt, savedAt);
  }
}
