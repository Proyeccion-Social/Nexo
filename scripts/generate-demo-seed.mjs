// Genera de forma determinista migrations/seed/reference.sql (sedes y planes, para la app)
// y test/fixtures/demo_catalog.sql (catálogo inventado, solo para las pruebas).
// Uso: node scripts/generate-demo-seed.mjs
// Los planes y sedes provienen de NEXO-UD (V6 y V7). El pensum, los créditos, los
// códigos SNIES, los grupos y los horarios son DATOS DE DEMOSTRACIÓN, no oficiales.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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

const plans = [
  ['005', 'Ingeniería Electrónica', 'Facultad de Ingeniería'],
  ['007', 'Ingeniería Eléctrica', 'Facultad de Ingeniería'],
  ['015', 'Ingeniería Industrial', 'Facultad de Ingeniería'],
  ['020', 'Ingeniería de Sistemas', 'Facultad de Ingeniería'],
  ['025', 'Ingeniería Catastral y Geodesia', 'Facultad de Ingeniería'],
  ['372', 'Ingeniería Eléctrica (ciclos propedéuticos)', 'Facultad Tecnológica'],
  ['373', 'Ingeniería en Telecomunicaciones (ciclos propedéuticos)', 'Facultad Tecnológica'],
  ['375', 'Ingeniería Mecánica (ciclos propedéuticos)', 'Facultad Tecnológica'],
  ['377', 'Ingeniería de Producción (ciclos propedéuticos)', 'Facultad Tecnológica'],
  ['379', 'Tecnología en Construcciones Civiles', 'Facultad Tecnológica'],
  ['572', 'Tecnología en Electricidad de Media y Baja Tensión', 'Facultad Tecnológica'],
  ['573', 'Ingeniería Eléctrica (por ciclos)', 'Facultad Tecnológica'],
  ['574', 'Tecnología en Mecánica Industrial', 'Facultad Tecnológica'],
  ['577', 'Tecnología en Gestión de la Producción Industrial', 'Facultad Tecnológica'],
  ['578', 'Tecnología en Sistematización de Datos', 'Facultad Tecnológica'],
  ['579', 'Ingeniería Civil', 'Facultad Tecnológica'],
  ['583', 'Ingeniería en Control y Automatización', 'Facultad Tecnológica'],
  ['673', 'Tecnología en Electrónica Industrial', 'Facultad Tecnológica'],
  ['675', 'Ingeniería Mecánica', 'Facultad Tecnológica'],
  ['676', 'Ingeniería de Producción', 'Facultad Tecnológica'],
  ['678', 'Ingeniería en Telemática', 'Facultad Tecnológica'],
  ['052', 'Comunicación Social y Periodismo', 'Facultad de Ciencias y Educación'],
  ['053', 'Archivística y Gestión de la Información Digital', 'Facultad de Ciencias y Educación'],
  ['133', 'Formación de Profesores en Nuevas Experiencias Educativas Incluyentes y Solidarias', 'Facultad de Ciencias y Educación'],
  ['134', 'Investigación y Extensión de Pedagogía', 'Facultad de Ciencias y Educación'],
  ['135', 'Licenciatura en Física', 'Facultad de Ciencias y Educación'],
  ['140', 'Licenciatura en Biología', 'Facultad de Ciencias y Educación'],
  ['145', 'Licenciatura en Matemáticas', 'Facultad de Ciencias y Educación'],
  ['150', 'Licenciatura en Química', 'Facultad de Ciencias y Educación'],
  ['155', 'Licenciatura en Ciencias Sociales', 'Facultad de Ciencias y Educación'],
  ['160', 'Licenciatura en Humanidades y Lengua Castellana', 'Facultad de Ciencias y Educación'],
  ['165', 'Licenciatura en Lenguas Extranjeras (Inglés)', 'Facultad de Ciencias y Educación'],
  ['187', 'Licenciatura en Educación Infantil', 'Facultad de Ciencias y Educación'],
  ['188', 'Licenciatura en Educación Artística', 'Facultad de Ciencias y Educación'],
  ['245', 'Licenciatura en Matemáticas (plan 245)', 'Facultad de Ciencias y Educación'],
  ['255', 'Licenciatura en Ciencias Sociales (plan 255)', 'Facultad de Ciencias y Educación'],
  ['260', 'Licenciatura en Humanidades y Lengua Castellana (plan 260)', 'Facultad de Ciencias y Educación'],
  ['265', 'Licenciatura en Lenguas Extranjeras con Énfasis en Inglés', 'Facultad de Ciencias y Educación'],
  ['287', 'Licenciatura en Educación Infantil (plan 287)', 'Facultad de Ciencias y Educación'],
  ['288', 'Licenciatura en Educación Artística (plan 288)', 'Facultad de Ciencias y Educación'],
  ['001', 'Administración Deportiva', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['010', 'Ingeniería Forestal', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['030', 'Tecnología en Topografía', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['031', 'Tecnología en Levantamientos Topográficos', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['032', 'Ingeniería Topográfica', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['081', 'Tecnología en Gestión Ambiental y Servicios Públicos', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['085', 'Tecnología en Saneamiento Ambiental', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['131', 'Tecnología en Levantamientos Topográficos (plan 131)', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['180', 'Ingeniería Ambiental', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['181', 'Ingeniería Sanitaria', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['185', 'Administración Ambiental', 'Facultad del Medio Ambiente y Recursos Naturales'],
  ['016', 'Artes Plásticas y Visuales', 'Facultad de Artes - ASAB'],
  ['098', 'Artes Musicales', 'Facultad de Artes - ASAB'],
  ['102', 'Arte Danzario', 'Facultad de Artes - ASAB'],
  ['104', 'Artes Escénicas', 'Facultad de Artes - ASAB'],
  ['107', 'Física', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['108', 'Química', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['109', 'Biología', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['167', 'Matemáticas (pregrado profesional)', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['168', 'Química (pregrado profesional)', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['169', 'Física (pregrado profesional)', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['309', 'Biología (pregrado profesional)', 'Facultad de Ciencias Matemáticas y Naturales'],
  ['042', 'Enfermería', 'Facultad de Ciencias de la Salud'],
  ['105', 'Instituto de Lenguas Universidad Distrital', 'Institutos y otros'],
  ['106', 'Instituto para la Pedagogía, la Paz y el Conflicto Urbano', 'Institutos y otros'],
  ['132', 'Capacitación Docente Segunda Lengua', 'Institutos y otros'],
];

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
  // Códigos del pensum antiguo de Sistemas (RF-31).
  ['0913', 'Programación Orientada a Objetos (pensum antiguo)', 4], ['0921', 'Cálculo Vectorial (pensum antiguo)', 4],
  ['0931', 'Bases de Datos (pensum antiguo)', 4],
  // Industrial (RF-32: otro proyecto curricular en el mismo horario).
  ['2001', 'Fundamentos de Ingeniería Industrial', 3], ['2002', 'Química General', 3], ['2003', 'Dibujo Técnico', 2],
  ['2004', 'Contabilidad General', 3], ['2011', 'Procesos Industriales', 3], ['2012', 'Ergonomía', 2],
];
const snies = (code) => `90${code.padStart(6, '0')}`;

// [plan, versión, código asignatura, tipo de electiva, nivel]
const planSubjects = [];
const sistemasNuevo = [
  ['1001', 1], ['1002', 1], ['1003', 1], ['1004', 1], ['1005', 1], ['1006', 1],
  ['1011', 2], ['1012', 2], ['1013', 2], ['1014', 2], ['1015', 2], ['1016', 2],
  ['1021', 3], ['1022', 3], ['1023', 3], ['1024', 3], ['1025', 3],
  ['1031', 4], ['1032', 4], ['1033', 4], ['1034', 4], ['1035', 4],
  ['1041', 5], ['1042', 5], ['1043', 5], ['1044', 5],
  ['1051', 6], ['1052', 6], ['1053', 6],
];
for (const [code, level] of sistemasNuevo) planSubjects.push(['020', 'NUEVO', code, 'NINGUNA', level]);
planSubjects.push(['020', 'NUEVO', '1061', 'INTRINSECA', 7], ['020', 'NUEVO', '1062', 'INTRINSECA', 7],
  ['020', 'NUEVO', '1063', 'EXTRINSECA', null], ['020', 'NUEVO', '1064', 'EXTRINSECA', null],
  ['020', 'NUEVO', '1065', 'EXTRINSECA', null]);
for (const [code, level] of [['1001', 1], ['1002', 1], ['1003', 1], ['0913', 2], ['1012', 2], ['0921', 3],
  ['1025', 3], ['0931', 4], ['1031', 4]]) planSubjects.push(['020', 'ANTIGUO', code, 'NINGUNA', level]);
planSubjects.push(['020', 'ANTIGUO', '1061', 'INTRINSECA', 8]);
for (const [code, level] of [['1001', 1], ['2001', 1], ['2002', 1], ['2003', 1], ['1012', 2], ['2004', 2],
  ['2011', 3], ['1031', 3]]) planSubjects.push(['015', 'NUEVO', code, 'NINGUNA', level]);
planSubjects.push(['015', 'NUEVO', '2012', 'INTRINSECA', 5], ['015', 'NUEVO', '1065', 'INTRINSECA', 6],
  ['015', 'NUEVO', '1063', 'EXTRINSECA', null]);

// Patrones de sesiones [día, inicio, fin]; día 1 = lunes … 7 = domingo.
const patterns = [
  [[1, 7, 9], [3, 7, 9]], [[2, 9, 11], [4, 9, 11]], [[1, 11, 13], [3, 11, 13]], [[2, 14, 16], [4, 14, 16]],
  [[5, 7, 10]], [[1, 16, 18], [3, 16, 18]], [[2, 18, 20], [4, 18, 20]], [[6, 8, 11]],
  [[5, 14, 16], [6, 11, 13]], [[2, 7, 9], [4, 7, 9]], [[1, 9, 11], [3, 9, 11]], [[5, 11, 13], [5, 14, 15]],
];
const campusFor = (code, g) => code.startsWith('2') ? (g % 2 ? 'Sede Macarena A' : 'Sede Ingeniería (Calle 40)')
  : (g === 2 ? 'Ciudadela Universitaria Bosa Porvenir' : 'Sede Ingeniería (Calle 40)');
const offered = subjects.filter(([code]) => !code.startsWith('09'));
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
// Oferta histórica 2026-3 (RF-37).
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
const planRows = plans.map(([code, name, faculty]) => [code, name, faculty, 'NUEVO']);
planRows.push(['020', 'Ingeniería de Sistemas', 'Facultad de Ingeniería', 'ANTIGUO']);
lines.push(`INSERT INTO study_plans (code, name, faculty, version) VALUES\n${planRows.map((p) => `  (${p.map(q).join(', ')})`).join(',\n')}\nON CONFLICT (code, version) DO UPDATE SET name = EXCLUDED.name, faculty = EXCLUDED.faculty;\n`);
lines.push(`INSERT INTO subjects (internal_code, snies_code, name, credits) VALUES\n${subjects.map(([code, name, credits]) => `  (${q(code)}, ${q(snies(code))}, ${q(name)}, ${credits})`).join(',\n')}\nON CONFLICT (internal_code) DO UPDATE SET snies_code = EXCLUDED.snies_code, name = EXCLUDED.name, credits = EXCLUDED.credits;\n`);
lines.push(`INSERT INTO plan_subjects (study_plan_id, subject_id, elective_type, level)
SELECT p.id, s.id, v.elective_type, v.level FROM (VALUES
${planSubjects.map(([plan, version, code, type, level]) => `  (${q(plan)}, ${q(version)}, ${q(code)}, ${q(type)}, ${level === null ? 'NULL::smallint' : `${level}::smallint`})`).join(',\n')}
) AS v(plan_code, version, subject_code, elective_type, level)
JOIN study_plans p ON p.code = v.plan_code AND p.version = v.version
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
  ...lines.filter((line) => /^INSERT INTO (campuses|study_plans) /.test(line)), 'COMMIT;\n'].join('\n'), 'utf8');
console.log(`Seed escrito en ${target}: ${subjects.length} asignaturas, ${sessions.length} sesiones.`);
