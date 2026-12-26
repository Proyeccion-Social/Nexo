// Genera de forma determinista migrations/seed/reference.sql (sedes y carreras, para la app)
// y test/fixtures/demo_catalog.sql (catálogo inventado, solo para las pruebas).
// Uso: pnpm run db:seed:generate. También lo llama plans:build al terminar.
// Las carreras salen de data/study-plans/carreras.csv, que es la única lista (D178), y las sedes, de NEXO-UD (V6 y V7).
// El pensum, los créditos, los códigos SNIES, los grupos y los horarios son DATOS DE DEMOSTRACIÓN, no oficiales.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseCareers } from '../dist/offer/plan-lists.js';

const q = (value) => value === null ? 'NULL' : `'${String(value).replaceAll("'", "''")}'`;

const campuses = [
  ['Sede Ingeniería (Calle 40)', 'Ingeniería', 'Calle 40 Sur No. 8B-84'],
  ['Sede Macarena A', 'Ciencias y Educación', 'Carrera 3 No. 26A-40'],
  ['Sede Macarena B', 'Ciencias y Educación', 'Carrera 3 No. 26A-40'],
  ['Sede Tecnológica', 'Tecnológica', 'Cra. 7 No. 40B-53'],
  ['Sede Vivero', 'Medio Ambiente', 'Carrera 5 Este No. 15-82'],
  ['Ciudadela Universitaria Bosa Porvenir', 'Ingeniería', 'Diagonal 86J No. 77G-15'],
  ['Sede ASAB', 'Artes', 'Plaza de La Macarena No. 5-41'],
  ['Edificio Calle 34', 'Ciencias y Educación', 'Calle 34 No. 6-31'],
  ['Edificio Crisanto Luque', 'Ciencias Matemáticas y Naturales', 'Carrera 4 No. 26B-54'],
  ['Aduanilla de Paiba', 'General', 'Av. Cra. 30 No. 45A-53'],
];

const { careers, errors } = parseCareers(readFileSync(new URL('../data/study-plans/carreras.csv', import.meta.url)));
if (errors.length) throw new Error(`carreras.csv: ${errors.map(({ line, message }) => `línea ${line}. ${message}`).join(' ')}`);
// Una carrera que repite a otra no se ofrece aparte: sembrarla la devolvería cada vez que se quita.
const plans = careers.filter(({ repeats }) => !repeats).map(({ code, name, faculty }) => [code, name, faculty]);
// Sistemas es la única con planes por número. Industrial queda como una carrera cargada antes de que existieran.
const CURRENT = 335;
const PREVIOUS = 205;

// [código interno, nombre, créditos]
const subjects = [
  ['1001', 'Cálculo Diferencial', 4], ['1002', 'Programación Básica', 3], ['1003', 'Lógica Matemática', 3],
  ['1004', 'Cátedra Francisco José de Caldas', 1], ['1005', 'Producción y Comprensión de Textos I', 2],
  ['1006', 'Seminario de Ingeniería', 1],
  ['1011', 'Cálculo Integral', 3], ['1012', 'Álgebra Lineal', 3], ['1013', 'Programación Orientada a Objetos', 3],
  ['1014', 'Física I: Mecánica Newtoniana', 3], ['1015', 'Cátedra Democracia y Ciudadanía', 1], ['1016', 'Ética y Sociedad', 2],
  ['1021', 'Cálculo Multivariado', 3], ['1022', 'Ecuaciones Diferenciales', 3], ['1023', 'Programación Avanzada', 3],
  ['1024', 'Física II: Electromagnetismo', 3], ['1025', 'Matemáticas Discretas', 3],
  ['1031', 'Probabilidad y Estadística', 3], ['1032', 'Modelos de Programación I', 3], ['1033', 'Bases de Datos I', 3],
  ['1034', 'Física III: Ondas y Física Moderna', 3], ['1035', 'Teoría General de Sistemas', 3],
  ['1041', 'Análisis de Sistemas', 3], ['1042', 'Bases de Datos II', 3], ['1043', 'Arquitectura de Computadores', 3],
  ['1044', 'Investigación de Operaciones I', 3],
  ['1051', 'Ingeniería de Software', 3], ['1052', 'Redes de Comunicaciones I', 3], ['1053', 'Sistemas Operativos', 3],
  ['1061', 'Inteligencia Artificial', 3], ['1062', 'Computación Gráfica', 3], ['1063', 'Emprendimiento', 2],
  ['1064', 'Segunda Lengua: Inglés I', 2], ['1065', 'Gestión de Proyectos', 3],
  // Códigos del pensum antiguo de Sistemas.
  ['0913', 'Programación Orientada a Objetos (pensum antiguo)', 4], ['0921', 'Cálculo Vectorial (pensum antiguo)', 4],
  ['0931', 'Bases de Datos (pensum antiguo)', 4],
  // Industrial: otro proyecto curricular en el mismo horario.
  ['2001', 'Fundamentos de Ingeniería Industrial', 3], ['2002', 'Química General', 3], ['2003', 'Dibujo Técnico', 2],
  ['2004', 'Contabilidad General', 3], ['2011', 'Procesos Industriales', 3], ['2012', 'Ergonomía', 2],
];
const snies = (code) => `90${code.padStart(6, '0')}`;

// [carrera, número del plan o null, código asignatura, tipo de electiva, nivel]
const planSubjects = [];
const sistemasNuevo = [
  ['1001', 1], ['1002', 1], ['1003', 1], ['1004', 1], ['1005', 1], ['1006', 1],
  ['1011', 2], ['1012', 2], ['1013', 2], ['1014', 2], ['1015', 2], ['1016', 2],
  ['1021', 3], ['1022', 3], ['1023', 3], ['1024', 3], ['1025', 3],
  ['1031', 4], ['1032', 4], ['1033', 4], ['1034', 4], ['1035', 4],
  ['1041', 5], ['1042', 5], ['1043', 5], ['1044', 5],
  ['1051', 6], ['1052', 6], ['1053', 6],
];
for (const [code, level] of sistemasNuevo) planSubjects.push(['020', CURRENT, code, 'NINGUNA', level]);
planSubjects.push(['020', CURRENT, '1061', 'INTRINSECA', 7], ['020', CURRENT, '1062', 'INTRINSECA', 7],
  ['020', CURRENT, '1063', 'EXTRINSECA', null], ['020', CURRENT, '1064', 'EXTRINSECA', null],
  ['020', CURRENT, '1065', 'EXTRINSECA', null]);
for (const [code, level] of [['1001', 1], ['1002', 1], ['1003', 1], ['0913', 2], ['1012', 2], ['0921', 3],
  ['1025', 3], ['0931', 4], ['1031', 4]]) planSubjects.push(['020', PREVIOUS, code, 'NINGUNA', level]);
planSubjects.push(['020', PREVIOUS, '1061', 'INTRINSECA', 8]);
for (const [code, level] of [['1001', 1], ['2001', 1], ['2002', 1], ['2003', 1], ['1012', 2], ['2004', 2],
  ['2011', 3], ['1031', 3]]) planSubjects.push(['015', null, code, 'NINGUNA', level]);
planSubjects.push(['015', null, '2012', 'INTRINSECA', 5], ['015', null, '1065', 'INTRINSECA', 6],
  ['015', null, '1063', 'EXTRINSECA', null]);

// Patrones de sesiones [día, inicio, fin]; día 1 = lunes … 7 = domingo.
const patterns = [
  [[1, 7, 9], [3, 7, 9]], [[2, 9, 11], [4, 9, 11]], [[1, 11, 13], [3, 11, 13]], [[2, 14, 16], [4, 14, 16]],
  [[5, 7, 10]], [[1, 16, 18], [3, 16, 18]], [[2, 18, 20], [4, 18, 20]], [[6, 8, 11]],
  [[5, 14, 16], [6, 11, 13]], [[2, 7, 9], [4, 7, 9]], [[1, 9, 11], [3, 9, 11]], [[5, 11, 13], [5, 14, 15]],
];
const campusFor = (code, g) => code.startsWith('2') ? (g % 2 ? 'Sede Macarena A' : 'Sede Ingeniería (Calle 40)')
  : (g === 2 ? 'Ciudadela Universitaria Bosa Porvenir' : 'Sede Ingeniería (Calle 40)');
const offered = subjects.filter(([code]) => !code.startsWith('09'));
// Como al cargar los horarios: la carrera recibe lo que ofrece, sin tipo ni semestre.
for (const [code] of offered) if (!code.startsWith('2')) planSubjects.push(['020', null, code, null, null]);
const sessions = []; // [semestre, asignatura, grupo, docente, día, inicio, fin, sede, salón]
offered.forEach(([code], i) => {
  const groups = i % 3 === 0 ? 3 : 2;
  for (let g = 0; g < groups; g++) {
    const groupCode = `${code.startsWith('2') ? '015' : '020'}-${81 + g}`;
    const teacher = `Docente demo ${String((i * 3 + g) % 40 + 1).padStart(2, '0')}`;
    const campus = campusFor(code, g);
    for (const [day, start, end] of patterns[(i * 2 + g * 5) % patterns.length]) {
      sessions.push(['2027-1', code, groupCode, teacher, day, start, end, campus,
        `Bloque ${(i % 4) + 1} - Salón ${100 + ((i * 7 + g) % 40)}`]);
    }
  }
});
// Oferta histórica 2026-3.
for (const [i, code] of ['1001', '1002', '1003', '1004', '1005'].entries()) {
  for (const [day, start, end] of patterns[i]) {
    sessions.push(['2026-3', code, '020-81', `Docente demo ${String(i + 1).padStart(2, '0')}`, day, start, end,
      'Sede Ingeniería (Calle 40)', `Bloque 1 - Salón ${200 + i}`]);
  }
}

const lines = [];
lines.push(`-- Seed de demostración generado por scripts/generate-demo-seed.mjs. No editar a mano.
-- Idempotente: puede ejecutarse varias veces (pnpm run db:seed).
-- Planes y sedes: tomados de NEXO-UD. Pensum, créditos, códigos SNIES, docentes,
-- grupos y horarios: DATOS DE DEMOSTRACIÓN, no corresponden a la oferta oficial.
BEGIN;

INSERT INTO semesters (code, active) VALUES ('2026-3', FALSE) ON CONFLICT (code) DO NOTHING;
INSERT INTO semesters (code, active) VALUES ('2027-1', FALSE) ON CONFLICT (code) DO NOTHING;
-- Activa 2027-1 solo si no hay otro semestre activo.
UPDATE semesters SET active = TRUE
  WHERE code = '2027-1' AND NOT EXISTS (SELECT 1 FROM semesters WHERE active);
`);
lines.push(`INSERT INTO campuses (name, faculty, address) VALUES\n${campuses.map((c) => `  (${c.map(q).join(', ')})`).join(',\n')}\nON CONFLICT (name) DO UPDATE SET faculty = EXCLUDED.faculty, address = EXCLUDED.address;\n`);
// Nombre y facultad se actualizan siempre: así una corrección de carreras.csv llega a las bases que ya existen.
lines.push(`INSERT INTO study_plans (code, name, faculty) VALUES\n${plans.map((p) => `  (${p.map(q).join(', ')})`).join(',\n')}\nON CONFLICT (code) WHERE number IS NULL DO UPDATE SET name = EXCLUDED.name, faculty = EXCLUDED.faculty;\n`);
const referenceLines = lines.slice(1);
lines.push(`INSERT INTO study_plans (code, name, faculty, number, is_current)
SELECT p.code, p.name, p.faculty, v.number, v.is_current
FROM study_plans p, (VALUES (${CURRENT}, TRUE), (${PREVIOUS}, FALSE)) AS v(number, is_current)
WHERE p.code = '020' AND p.number IS NULL
ON CONFLICT (code, number) DO UPDATE SET is_current = EXCLUDED.is_current;
`);
lines.push(`INSERT INTO subjects (internal_code, snies_code, name, credits) VALUES\n${subjects.map(([code, name, credits]) => `  (${q(code)}, ${q(snies(code))}, ${q(name)}, ${credits})`).join(',\n')}\nON CONFLICT (internal_code) DO UPDATE SET snies_code = EXCLUDED.snies_code, name = EXCLUDED.name, credits = EXCLUDED.credits;\n`);
lines.push(`INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level)
SELECT p.id, s.id, v.elective_type, v.level FROM (VALUES
${planSubjects.map(([plan, number, code, type, level]) => `  (${q(plan)}, ${number ?? 'NULL::int'}, ${q(code)}, ${type === null ? 'NULL::text' : q(type)}, ${level === null ? 'NULL::smallint' : `${level}::smallint`})`).join(',\n')}
) AS v(plan_code, number, subject_code, elective_type, level)
JOIN study_plans p ON p.code = v.plan_code AND p.number IS NOT DISTINCT FROM v.number
JOIN subjects s ON s.internal_code = v.subject_code
ON CONFLICT (study_plan_id, subject_id) DO UPDATE SET elective_type = EXCLUDED.elective_type, level = EXCLUDED.level;
`);
lines.push(`CREATE TEMP TABLE demo_sessions (semester TEXT, subject TEXT, group_code TEXT, teacher TEXT,
  day SMALLINT, start_hour SMALLINT, end_hour SMALLINT, campus TEXT, room TEXT) ON COMMIT DROP;
INSERT INTO demo_sessions VALUES
${sessions.map((s) => `  (${s.map((v) => typeof v === 'number' ? v : q(v)).join(', ')})`).join(',\n')};

INSERT INTO course_groups (semester_id, subject_id, code, teacher)
SELECT DISTINCT se.id, su.id, d.group_code, d.teacher
FROM demo_sessions d
JOIN semesters se ON se.code = d.semester
JOIN subjects su ON su.internal_code = d.subject
ON CONFLICT (semester_id, subject_id, code) DO UPDATE SET teacher = EXCLUDED.teacher;

-- Reemplaza solo las sesiones de los grupos de demostración.
DELETE FROM course_sessions cs USING course_groups g, semesters se, subjects su, demo_sessions d
WHERE cs.group_id = g.id AND g.semester_id = se.id AND g.subject_id = su.id
  AND se.code = d.semester AND su.internal_code = d.subject AND g.code = d.group_code;

INSERT INTO course_sessions (group_id, day, start_hour, end_hour, campus_id, room)
SELECT g.id, d.day, d.start_hour, d.end_hour, c.id, d.room
FROM demo_sessions d
JOIN semesters se ON se.code = d.semester
JOIN subjects su ON su.internal_code = d.subject
JOIN course_groups g ON g.semester_id = se.id AND g.subject_id = su.id AND g.code = d.group_code
LEFT JOIN campuses c ON c.name = d.campus;

COMMIT;
`);

const target = fileURLToPath(new URL('../test/fixtures/demo_catalog.sql', import.meta.url));
mkdirSync(fileURLToPath(new URL('../test/fixtures/', import.meta.url)), { recursive: true });
writeFileSync(target, lines.join('\n'), 'utf8');

const reference = fileURLToPath(new URL('../migrations/seed/reference.sql', import.meta.url));
mkdirSync(fileURLToPath(new URL('../migrations/seed/', import.meta.url)), { recursive: true });
writeFileSync(reference, ['-- Sedes y planes de estudio de NEXO-UD. Generado por scripts/generate-demo-seed.mjs; idempotente.\nBEGIN;\n',
  ...referenceLines, 'COMMIT;\n'].join('\n'), 'utf8');
console.log(`Seed escrito en ${target}: ${subjects.length} asignaturas, ${sessions.length} sesiones.`);
