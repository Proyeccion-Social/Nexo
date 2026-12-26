"""Lee las páginas guardadas del reporte «Planes de Estudio» del SGA (R167, D173).

    python extractor_planes.py <carpeta> --out datos.json

La carpeta es la que llenan los scripts de scripts/sga/. Solo salen los datos de `leer_carpeta`: ningún enlace, nombre
de persona ni otro texto de las páginas, que traen la sesión de quien las guardó. No interpreta nada: las reglas están en
src/study-plans/plan-normalize.ts. Usa solo la biblioteca estándar, para que corra también en la CI.

Si falta una página o algo no tiene la forma esperada, termina con código 1, lo dice y no escribe el archivo.
"""
import argparse
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

LISTA = "000-lista.html"
ELECTIVOS = "000-electivos-extrinsecos.html"
RESUMEN = "000-resumen.csv"
PLAN = re.compile(r"(\d{3,4})-plan(-\d+)?\.html")
# La fecha de una página es la de Bogotá, para que no dependa del equipo que arma los CSV.
BOGOTA = timezone(timedelta(hours=-5))


class PaginaInvalida(Exception):
    """La carpeta no sirve para armar los planes. El mensaje es para quien corre el comando y solo nombra archivos."""


class Filas(HTMLParser):
    """Filas de todas las tablas, con el texto de cada celda. Una tabla dentro de otra entrega las suyas primero."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.filas = []
        self._abiertas = []
        self._ocultas = 0

    def handle_starttag(self, etiqueta, atributos):
        if etiqueta in ("script", "style"):
            self._ocultas += 1
        elif etiqueta == "tr":
            self._abiertas.append({"celdas": [], "opcion": False})
        elif not self._abiertas:
            return
        elif etiqueta in ("td", "th"):
            self._abiertas[-1]["celdas"].append("")
        # Así marca el SGA las materias que se pueden escoger para un cupo de electiva.
        elif etiqueta == "a" and "agrupado" in (dict(atributos).get("class") or ""):
            self._abiertas[-1]["opcion"] = True
        elif etiqueta == "br":
            self.handle_data(" ")

    def handle_endtag(self, etiqueta):
        if etiqueta in ("script", "style"):
            self._ocultas = max(0, self._ocultas - 1)
        elif etiqueta == "tr" and self._abiertas:
            fila = self._abiertas.pop()
            self.filas.append(([re.sub(r"\s+", " ", celda).strip() for celda in fila["celdas"]], fila["opcion"]))

    def handle_data(self, texto):
        if not self._ocultas and self._abiertas and self._abiertas[-1]["celdas"]:
            self._abiertas[-1]["celdas"][-1] += texto


def leer_filas(ruta):
    """Filas de una página, como pares (celdas, si es una opción de un cupo)."""
    if not ruta.is_file():
        raise PaginaInvalida(f"Falta la página {ruta.name}.")
    try:
        contenido = ruta.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        raise PaginaInvalida(f"La página {ruta.name} no está en UTF-8.") from None
    lector = Filas()
    lector.feed(contenido)
    return lector.filas


def materia(celdas):
    """La materia de una fila de siete celdas, o None si no lo es."""
    if len(celdas) != 7 or not celdas[0].isdigit() or not celdas[2].isdigit():
        return None
    return {"code": celdas[0], "name": celdas[1], "credits": int(celdas[2]), "kind": celdas[6]}


def leer_lista(ruta):
    """Carreras en el orden del SGA. Cada facultad es una fila de una celda, antes de las suyas."""
    carreras, facultad = [], ""
    for celdas, _ in leer_filas(ruta):
        if len(celdas) == 1 and re.match(r"(FACULTAD|VICERRECTOR[IÍ]A)\b", celdas[0]):
            facultad = celdas[0]
        elif len(celdas) == 3 and celdas[0].isdigit():
            if not facultad:
                raise PaginaInvalida(f"En {ruta.name}, la carrera {celdas[0]} no tiene facultad.")
            carreras.append({"code": celdas[0].zfill(3), "name": celdas[1], "faculty": facultad})
    if not carreras:
        raise PaginaInvalida(f"La página {ruta.name} no trae carreras.")
    return carreras


def leer_plan(ruta, carrera):
    """Un plan con sus secciones, y si el SGA enlaza una página con sus requisitos.

    Cada sección es un semestre; el componente propedéutico va con `level` None.
    """
    plan = {"career": carrera, "number": None, "name": "", "declared": None, "sections": []}
    seccion, termino, requisitos = None, False, False
    for celdas, opcion in leer_filas(ruta):
        texto = " ".join(celdas).strip()
        if titulo := re.match(r"PLAN DE ESTUDIOS EN CR.DITOS N.MERO (\d+)(?: - (.+))?$", texto):
            plan["number"], plan["name"] = int(titulo[1]), titulo[2] or ""
        elif texto.startswith("RANGOS DE CR"):
            termino, seccion = True, None
        elif termino:
            # Lo que registró el coordinador del plan. En las oficinas dice 0, o que no se ha definido.
            if total := re.match(r"Total de cr.ditos: (\d+)$", texto):
                plan["declared"] = int(total[1]) or None
        elif len(celdas) == 4 and celdas[0] == "Mi Plan de Estudio":
            requisitos = celdas[3].startswith("Requisitos")
        elif semestre := re.match(r"PERIODO DE FORMACI.N (\d+)$", texto):
            seccion = {"level": int(semestre[1]), "total": None, "subjects": [], "slots": []}
            plan["sections"].append(seccion)
        elif re.match(r"COMPONENTE PROPED.UTICO$", texto):
            seccion = {"level": None, "total": None, "subjects": [], "slots": []}
            plan["sections"].append(seccion)
        elif seccion is None or not texto or celdas[0] == "Cod." or texto.startswith("H.T.D"):
            continue
        elif total := re.match(r"TOTAL DE CR.DITOS: (\d+)$", texto):
            seccion["total"] = int(total[1])
        elif encontrada := materia(celdas):
            seccion["subjects"].append({**encontrada, "option": opcion})
        elif len(celdas) == 4 and celdas[1].isdigit():
            # Un cupo de electiva: suma créditos, pero no es una materia.
            seccion["slots"].append(int(celdas[1]))
        else:
            raise PaginaInvalida(f"La página {ruta.name} trae una fila que no se reconoce.")
    # Una página que se guardó a medias no tiene el final, o deja un semestre sin su total.
    if plan["number"] is None or not termino or any(cada["total"] is None for cada in plan["sections"]):
        raise PaginaInvalida(f"La página {ruta.name} no es un plan de estudios completo.")
    plan["savedOn"] = datetime.fromtimestamp(ruta.stat().st_mtime, BOGOTA).date().isoformat()
    return plan, requisitos


def leer_requisitos(ruta, numero):
    """Requisitos de un plan. Falla si la página es de otro."""
    leidos, propio = [], False
    for celdas, _ in leer_filas(ruta):
        if titulo := re.match(r"REQUISITOS DEL PLAN DE ESTUDIOS (\d+)$", " ".join(celdas).strip()):
            propio = int(titulo[1]) == numero
        elif len(celdas) == 6 and celdas[0].isdigit() and celdas[3].isdigit():
            leidos.append({"code": celdas[0], "prerequisite": celdas[3], "mustPass": celdas[5].upper() != "NO"})
    if not propio:
        raise PaginaInvalida(f"La página {ruta.name} no tiene los requisitos del plan {numero}.")
    return leidos


def revisar_resumen(ruta):
    """El script del navegador anota aquí lo que no pudo guardar. La carpeta también sirve sin este archivo."""
    if ruta.is_file() and re.search(r'"(ERROR|SE DETUVO)', ruta.read_text(encoding="utf-8-sig")):
        raise PaginaInvalida(f"{ruta.name} dice que quedaron páginas sin guardar. Vuelve a correr el script del navegador.")


def leer_carpeta(carpeta):
    """Todo lo que se usa de las páginas. Es una lista cerrada: un dato que no esté aquí no sale de ellas."""
    if not carpeta.is_dir():
        raise PaginaInvalida("La carpeta de páginas no existe.")
    revisar_resumen(carpeta / RESUMEN)
    carreras = leer_lista(carpeta / LISTA)
    codigos = {carrera["code"] for carrera in carreras}
    planes = []
    for ruta in sorted(carpeta.glob("*-plan*.html")):
        nombre = PLAN.fullmatch(ruta.name)
        if not nombre or nombre[1] not in codigos:
            raise PaginaInvalida(f"La página {ruta.name} no es de una carrera de {LISTA}.")
        plan, requisitos = leer_plan(ruta, nombre[1])
        plan["requirements"] = (
            leer_requisitos(ruta.with_name(f"{nombre[1]}-requisitos{nombre[2] or ''}.html"), plan["number"]) if requisitos else [])
        if any((otro["career"], otro["number"]) == (plan["career"], plan["number"]) for otro in planes):
            raise PaginaInvalida(f"Hay dos páginas del plan {plan['number']} de la carrera {plan['career']}.")
        planes.append(plan)
    faltan = sorted(codigos - {plan["career"] for plan in planes})
    if faltan:
        raise PaginaInvalida(f"Faltan los planes de {', '.join(faltan)}.")

    electivos = []
    for ruta in [carpeta / ELECTIVOS, *sorted(carpeta.glob("000-electivos-extrinsecos-*.html"))]:
        electivos += [encontrada for celdas, _ in leer_filas(ruta) if (encontrada := materia(celdas))]
    if not electivos:
        raise PaginaInvalida(f"La página {ELECTIVOS} no trae materias.")
    return {"careers": carreras, "plans": planes, "electives": electivos}


def main():
    argumentos = argparse.ArgumentParser(description="Lee las páginas guardadas de los planes de estudio.")
    argumentos.add_argument("carpeta", type=Path)
    argumentos.add_argument("--out", type=Path, required=True)
    opciones = argumentos.parse_args()
    try:
        datos = leer_carpeta(opciones.carpeta)
    except PaginaInvalida as error:
        print(error, file=sys.stderr)
        return 1
    opciones.out.write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
