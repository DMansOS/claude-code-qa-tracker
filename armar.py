"""Junta src/ en un solo HTML: dist/sie7e-qa-tracker.html.

Uso (desde la carpeta del proyecto):  python armar.py
No incluye nada de dev/ ni pruebas/. Solo la librería estándar.
"""
import base64
import os
import re

RAIZ = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(RAIZ, "src")
IMAGENES_DIR = os.path.join(RAIZ, "assets")
SALIDA = os.path.join(RAIZ, "dist", "sie7e-qa-tracker.html")
PUBLICAR = os.path.join(RAIZ, "dist", "publicar.html")

PIEZAS_JS = {"LOGICA": "logica.js", "DATOS": "datos.js", "VERSIONES": "versiones.js", "TABLERO": "tablero.js", "ICONO": "icono.js"}
IMAGENES = {"POWERED": "powered.png", "POWERED_B": "powered-b.png"}


def leer(ruta):
    with open(ruta, encoding="utf-8") as f:
        return f.read()


def incrustar_js(texto):
    """Devuelve el JS listo para ir dentro de <script>; falla si lo cerraría antes de tiempo."""
    if re.search(r"</script|<!--", texto, re.IGNORECASE):
        raise ValueError("El JS contiene '</script' o '<!--' y rompería el HTML")
    return texto


def incrustar_css(texto):
    if re.search(r"</style", texto, re.IGNORECASE):
        raise ValueError("El CSS contiene '</style' y rompería el HTML")
    return texto


def png_base64(nombre):
    with open(os.path.join(IMAGENES_DIR, nombre), "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("ascii")


def reemplazar(html, marcador, contenido):
    if html.count(marcador) != 1:
        raise ValueError("La plantilla debe tener una sola vez " + marcador)
    return html.replace(marcador, contenido)


def armar(salida=SALIDA):
    html = leer(os.path.join(SRC, "plantilla.html"))
    # Primero las imágenes y el CSS, al final el JS: así nada de lo insertado
    # se confunde con un marcador pendiente.
    for marcador, nombre in IMAGENES.items():
        html = reemplazar(html, "{{" + marcador + "}}", png_base64(nombre))
    html = reemplazar(html, "/*ESTILOS*/", incrustar_css(leer(os.path.join(SRC, "estilos.css"))))
    for marcador, nombre in PIEZAS_JS.items():
        html = reemplazar(html, "/*" + marcador + "*/", incrustar_js(leer(os.path.join(SRC, nombre))))

    os.makedirs(os.path.dirname(salida), exist_ok=True)
    with open(salida, "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    # Versión para la herramienta Artifact: ella agrega doctype, html, head y body.
    pub = re.sub(r"<!DOCTYPE html>\s*<html[^>]*>\s*<head>\s*(<meta[^>]*>\s*)*", "", html, count=1, flags=re.IGNORECASE)
    pub = re.sub(r"</head>\s*<body>\s*", "", pub, count=1, flags=re.IGNORECASE)
    pub = re.sub(r"\s*</body>\s*</html>\s*$", "\n", pub, flags=re.IGNORECASE)
    with open(PUBLICAR, "w", encoding="utf-8", newline="\n") as f:
        f.write(pub)
    return salida


if __name__ == "__main__":
    ruta = armar()
    print("Listo:", os.path.relpath(ruta, RAIZ), "·", round(os.path.getsize(ruta) / 1024, 1), "KB")
