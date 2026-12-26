#!/usr/bin/env python3
"""
Lee los PDF de horarios de la Universidad Distrital (D012, D193).

    python extractor_horarios.py <pdf> [<pdf> ...] --out data.json

Escribe una lista de materias con sus grupos y sus horas. Cada dato sale de su columna: la fila de títulos de la tabla dice
dónde empieza cada una. No interpreta nada: las reglas están en src/offer/offer-normalize.ts.

Si a un PDF le faltan los títulos de la tabla, termina con código 3, lo dice y no escribe el archivo.

Necesita pdfplumber (ver requirements.txt). Origen: NEXO-UD (nexo-backend/scripts/pdf-extractor).
"""

import argparse
import json
import os
import re
import sys
import unicodedata

# ============================================================
# CONFIGURACIÓN
# ============================================================

# Títulos de la tabla, sin tildes ni puntuación, y el dato que trae cada columna.
COLUMNS = {
    'COD': 'codigo',
    'ESPACIO': 'nombre',
    'DIA': 'dia',
    'HORA': 'hora',
    'SEDE': 'sede',
    'EDIFICIO': 'edificio',
    'SALON': 'salon',
    'DOCENTE': 'docente',
}

# Código de salida de un PDF sin esos títulos. src/offer/extractor.ts lo convierte en un mensaje para la persona.
MISSING_COLUMNS_EXIT = 3

# Las palabras de un mismo renglón pueden diferir en décimas de punto. Entre dos renglones hay unos 9.
SAME_LINE = 3

HEADINGS = re.compile(
    r'PROYECTO\s+CURRICULAR\b|ESPACIO\s+ACAD|GRP\.|INSCRITOS\s+\d|FACULTAD\s|ANIO\s+\d|PERIODO\s+\d', re.IGNORECASE)

HOURS = re.compile(r'(\d{1,2})-(\d{1,2})')

# Para un PDF que no diga su facultad.
FACULTY_NAMES = {
    'horarios_20261_Facultad_Ingenieria.pdf': 'Ingeniería',
    'horarios_20261_Facultad_Artes.pdf': 'Artes',
    'horarios_20261_Facultad_Ciencias_Mat_y_Nat.pdf': 'Ciencias Matemáticas y Naturales',
    'horarios_20261_Facultad_Ciencias_Salud.pdf': 'Ciencias de la Salud',
    'horarios_20261_Facultad_Ciencias_y_Ed.pdf': 'Ciencias y Educación',
    'horarios_20261_Facultad_Medio_Ambiente.pdf': 'Medio Ambiente',
    'horarios_20261_Facultad_Tecnologica.pdf': 'Tecnológica',
    'horarios_20261_Segunda_Lengua_IPAZUD.pdf': 'Segunda Lengua / IPAZUD',
}

DIA_NORMALIZE = {
    'LUNES': 'LUNES',
    'MARTES': 'MARTES',
    'MIERCOLES': 'MIERCOLES',
    'MIÉRCOLES': 'MIERCOLES',
    'JUEVES': 'JUEVES',
    'VIERNES': 'VIERNES',
    'SABADO': 'SABADO',
    'SÁBADO': 'SABADO',
    'DOMINGO': 'DOMINGO',
}

# ============================================================
# UTILIDADES
# ============================================================

class MissingColumns(Exception):
    """El PDF no trae la fila de títulos de la tabla. El mensaje es para quien corre el comando."""


def fix_encoding(text):
    """El PDF escribe «?» donde va una «Ñ»."""
    return text.replace('?', 'Ñ')


def clean_docente(raw):
    """Nombre de quien dicta la clase, o POR ASIGNAR si la celda está vacía o trae menos de tres letras."""
    return raw if len(raw) >= 3 else 'POR ASIGNAR'


# ============================================================
# LECTURA DE LA TABLA
# ============================================================

def words_of(pdf_path):
    """Las palabras de cada página, con su posición en puntos: `text`, `x0` y `top`."""
    # Aquí y no arriba, para que lo demás se pueda probar sin instalarla.
    import pdfplumber
    with pdfplumber.open(pdf_path) as pdf:
        return [page.extract_words() for page in pdf.pages]


def lines_of(words):
    """Renglones de una página, de arriba abajo, cada uno con sus palabras de izquierda a derecha."""
    lines = []
    for word in sorted(words, key=lambda word: word['top']):
        if not lines or word['top'] - lines[-1][0]['top'] > SAME_LINE:
            lines.append([])
        lines[-1].append(word)
    return [sorted(line, key=lambda word: word['x0']) for line in lines]


def columns_from(line):
    """Dónde empieza cada columna, si el renglón es la fila de títulos; None si no lo es."""
    starts = {}
    for word in line:
        plain = unicodedata.normalize('NFD', word['text'].upper())
        name = COLUMNS.get(''.join(letter for letter in plain if letter.isalpha()))
        if name:
            starts.setdefault(name, word['x0'])
    # Una clase también puede decir EDIFICIO o SALON, pero nunca todos los títulos a la vez.
    return sorted((x0, name) for name, x0 in starts.items()) if len(starts) == len(COLUMNS) else None


def read_rows(pages):
    """
    Contenido del PDF en orden: un texto por cada encabezado y un diccionario, con las claves de COLUMNS, por cada fila de
    la tabla. Recibe lo que devuelve `words_of`.

    Una celda de varios renglones queda completa, también si la fila sigue en la página siguiente: un renglón sin código
    continúa la fila anterior. Lanza MissingColumns si el PDF no trae los títulos, o si trae clases antes de ellos.
    """
    rows = []
    columns = None
    for line in (line for words in pages for line in lines_of(words)):
        found = columns_from(line)
        if found:
            columns = found
            continue
        text = ' '.join(word['text'] for word in line)
        # Un edificio también puede llamarse FACULTAD: un encabezado empieza siempre a la izquierda de los nombres.
        if HEADINGS.match(text) and (not columns or line[0]['x0'] < columns[1][0]):
            rows.append(text)
            continue
        if not columns and any(HOURS.fullmatch(word['text']) for word in line):
            raise MissingColumns
        cells = {}
        for word in line if columns else []:
            # Los títulos quedan unas décimas a la derecha del texto de su columna.
            name = next((name for x0, name in reversed(columns) if word['x0'] >= x0 - 2), columns[0][1])
            cells.setdefault(name, []).append(word['text'])
        if cells.get('codigo', [''])[0].isdigit():
            rows.append({name: [] for name in COLUMNS.values()})
        if rows and isinstance(rows[-1], dict):
            for name, texts in cells.items():
                rows[-1][name] += texts
        # El nombre de una materia también puede ocupar varios renglones.
        elif rows and rows[-1].upper().startswith('ESPACIO'):
            rows[-1] += ' ' + text
    if not columns:
        raise MissingColumns
    return [row if isinstance(row, str) else {name: fix_encoding(' '.join(texts)) for name, texts in row.items()} for row in rows]


def class_from(row):
    """Una hora de clase, o None si la fila no trae un día y unas horas válidas."""
    dia = DIA_NORMALIZE.get(row['dia'].upper())
    hours = HOURS.fullmatch(row['hora'])
    if not dia or not hours:
        return None
    start, end = int(hours[1]), int(hours[2])
    if start < 5 or start > 22 or end > 23 or end <= start:
        return None
    return {
        'codigo': row['codigo'],
        'nombre_materia': row['nombre'],
        'dia': dia,
        'horaInicio': start,
        'horaFin': end,
        **{name: row[name] or 'POR ASIGNAR' for name in ('sede', 'edificio', 'salon')},
        'docente': clean_docente(row['docente']),
    }


# ============================================================
# MATERIAS Y GRUPOS
# ============================================================

def faculty_of(rows, pdf_path):
    """Lo que dice el encabezado del PDF, sin «Facultad de»; si no está, sale del nombre del archivo."""
    for row in rows:
        match = isinstance(row, str) and re.match(r'FACULTAD\s+(.+)', row, re.IGNORECASE)
        if match:
            name = re.sub(r'^FACULTAD\s+(DE\s+|DEL\s+)?', '', match[1].strip(), flags=re.IGNORECASE)
            return fix_encoding(name).title()
    return FACULTY_NAMES.get(os.path.basename(pdf_path), 'Desconocida')


def parse_pdf(pdf_path):
    """Materias de un PDF, por facultad, carrera y código. Lanza MissingColumns si no trae los títulos de la tabla."""
    print(f"\nProcesando: {pdf_path}")
    rows = read_rows(words_of(pdf_path))
    faculty_name = faculty_of(rows, pdf_path)
    lines = [row for row in rows if isinstance(row, str)]

    # Paso 1: mapear código de carrera -> nombre
    career_map = {}
    current_career_name = None

    for line in lines:
        pc_match = re.match(r'PROYECTO\s+CURRICULAR\s+(.+)', line, re.IGNORECASE)
        if pc_match:
            current_career_name = pc_match.group(1).strip()
            continue
        grp_match = re.match(r'GRP\.\s*(\d{1,4})\s*-\s*(\d{1,4})', line, re.IGNORECASE)
        if grp_match and current_career_name:
            code = grp_match.group(1)
            if code not in career_map:
                career_map[code] = current_career_name

    print(f"  Carreras detectadas: {len(career_map)}")
    for code, name in sorted(career_map.items()):
        print(f"    {code}: {name}")

    # Paso 2: parsear materias y grupos
    materias = {}
    current_career = None
    current_materia_name = None
    current_materia_code = None
    current_grupo = None
    current_career_code = None
    current_inscritos = 0
    current_horarios = []
    last_known_career_code = None
    implicit_group_counter = 0

    def save_group():
        nonlocal current_horarios, current_grupo, current_inscritos
        if not current_horarios or not current_materia_code:
            return
        cc = current_career_code or last_known_career_code or "000"
        carrera_name = career_map.get(cc, current_career or f"Carrera {cc}")
        key = f"{faculty_name}|{cc}|{current_materia_code}"
        if key not in materias:
            materias[key] = {
                'codigo': current_materia_code,
                'nombre': fix_encoding(current_materia_name or "SIN NOMBRE"),
                'facultad': faculty_name,
                'carrera': fix_encoding(carrera_name),
                'carrera_codigo': cc,
                'grupos': [],
            }
        docentes = [h['docente'] for h in current_horarios if h['docente'] != 'POR ASIGNAR']
        docente_principal = docentes[0] if docentes else "POR ASIGNAR"
        grupo_code = current_grupo or f"IMPL-{implicit_group_counter}"
        horarios_clean = [
            {name: h[name] for name in ('dia', 'horaInicio', 'horaFin', 'sede', 'edificio', 'salon')}
            for h in current_horarios
        ]
        materias[key]['grupos'].append({
            'grupo': grupo_code,
            'inscritos': current_inscritos,
            'docente': docente_principal,
            'horarios': horarios_clean,
        })

    for row in rows:
        if isinstance(row, str):
            pc_match = re.match(r'PROYECTO\s+CURRICULAR\s+(.+)', row, re.IGNORECASE)
            if pc_match:
                current_career = pc_match.group(1).strip()

            ea_match = re.match(r'ESPACIO\s+ACAD[EÉ]MICO\s+(.+)', row, re.IGNORECASE)
            if ea_match:
                save_group()
                current_materia_name = ea_match.group(1).strip()
                current_materia_code = None
                current_grupo = None
                current_career_code = None
                current_inscritos = 0
                current_horarios = []
                implicit_group_counter = 0

            grp_match = re.match(r'GRP\.\s*(\d{1,4})\s*-\s*(\d{1,4})', row, re.IGNORECASE)
            if grp_match:
                save_group()
                current_career_code = grp_match.group(1)
                last_known_career_code = current_career_code
                current_grupo = f"{grp_match.group(1)}-{grp_match.group(2)}"
                current_inscritos = 0
                current_horarios = []

            ins_match = re.match(r'INSCRITOS\s+(\d+)', row, re.IGNORECASE)
            if ins_match:
                current_inscritos = int(ins_match.group(1))
            continue

        parsed = class_from(row)
        if parsed:
            if not current_materia_code:
                current_materia_code = parsed['codigo']
            if parsed['nombre_materia'] and len(parsed['nombre_materia']) > 3:
                if not current_materia_name or current_materia_name == "SIN NOMBRE":
                    current_materia_name = parsed['nombre_materia']
            if not current_grupo and not current_horarios:
                implicit_group_counter += 1
                current_grupo = None
                if not current_career_code and last_known_career_code:
                    current_career_code = last_known_career_code
            conflict = any(
                h['dia'] == parsed['dia'] and h['horaInicio'] == parsed['horaInicio']
                for h in current_horarios
            )
            if conflict:
                save_group()
                implicit_group_counter += 1
                current_grupo = None
                current_horarios = []
                current_inscritos = 0
            current_horarios.append(parsed)

    save_group()

    total_grupos = sum(len(m['grupos']) for m in materias.values())
    total_horarios = sum(
        sum(len(g['horarios']) for g in m['grupos'])
        for m in materias.values()
    )
    print(f"  Materias: {len(materias)}")
    print(f"  Grupos: {total_grupos}")
    print(f"  Horarios individuales: {total_horarios}")

    return materias


# ============================================================
# VALIDACIÓN
# ============================================================

def validate_materias(materias):
    warnings = []
    for key, mat in materias.items():
        for grupo in mat['grupos']:
            horarios = grupo['horarios']
            total_horas = sum(h['horaFin'] - h['horaInicio'] for h in horarios)
            if total_horas > 8:
                warnings.append(
                    f"[WARN] {mat['nombre']} (GRP {grupo['grupo']}): "
                    f"{total_horas} horas semanales (posible error)"
                )
            seen = set()
            for h in horarios:
                sig = (h['dia'], h['horaInicio'], h['horaFin'])
                if sig in seen:
                    warnings.append(
                        f"[WARN] {mat['nombre']} (GRP {grupo['grupo']}): "
                        f"Horario duplicado {h['dia']} {h['horaInicio']}-{h['horaFin']}"
                    )
                seen.add(sig)
    return warnings


# ============================================================
# SALIDA
# ============================================================

def generate_json(materias, output_path):
    output = []
    for key, mat in sorted(materias.items(), key=lambda x: (x[1]['facultad'], x[1]['carrera'], x[1]['nombre'])):
        output.append({
            'codigo': mat['codigo'],
            'nombre': mat['nombre'],
            'facultad': mat['facultad'],
            'carrera': mat['carrera'],
            'carrera_codigo': mat['carrera_codigo'],
            'grupos': mat['grupos'],
        })
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    print(f"\nJSON generado: {output_path}")
    return output


# ============================================================
# MAIN
# ============================================================

def extract(pdf_paths):
    all_materias = {}
    for pdf_path in pdf_paths:
        for key, mat in parse_pdf(pdf_path).items():
            if key in all_materias:
                all_materias[key]['grupos'].extend(mat['grupos'])
            else:
                all_materias[key] = mat
    return all_materias


def main():
    cli = argparse.ArgumentParser(description="Convierte PDFs de horarios en data.json")
    cli.add_argument('pdfs', nargs='+', help='archivos PDF de horarios')
    cli.add_argument('--out', required=True, help='ruta del data.json de salida')
    args = cli.parse_args()
    try:
        materias = extract(args.pdfs)
    except MissingColumns:
        print('Un PDF no trae los títulos de la tabla de horarios.', file=sys.stderr)
        return MISSING_COLUMNS_EXIT
    for warning in validate_materias(materias)[:30]:
        print(warning)
    generate_json(materias, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
