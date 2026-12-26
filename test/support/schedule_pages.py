"""Corre extractor_horarios.py con páginas escritas en un JSON en lugar de un PDF, para no necesitar pdfplumber en la CI.

Recibe los mismos argumentos. Cada JSON es la lista de páginas, y cada página la lista de sus palabras.
"""
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace


class PaginasDePrueba:
    """Lo único que el extractor usa de un PDF abierto."""

    def __init__(self, ruta):
        paginas = json.loads(Path(ruta).read_text(encoding="utf-8"))
        self.pages = [SimpleNamespace(extract_words=lambda palabras=palabras: palabras) for palabras in paginas]

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None


sys.modules["pdfplumber"] = ModuleType("pdfplumber")
sys.modules["pdfplumber"].open = PaginasDePrueba
sys.path.insert(0, str(Path(__file__).parents[2] / "scripts" / "pdf-extractor"))

import extractor_horarios  # noqa: E402

sys.exit(extractor_horarios.main())
