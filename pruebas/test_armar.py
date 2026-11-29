"""Pruebas del armado del HTML único. Correr desde la carpeta del proyecto:
    python -m unittest pruebas/test_armar.py
"""
import os
import sys
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)

import armar  # noqa: E402

MARCADORES = ["ESTILOS", "LOGICA", "DATOS", "TABLERO", "ICONO"]


class PruebaArmar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ruta = armar.armar()
        with open(cls.ruta, encoding="utf-8") as f:
            cls.html = f.read()

    def test_titulo(self):
        self.assertIn("<title>SIE7E QA Tracker</title>", self.html)

    def test_sin_marcadores(self):
        for m in MARCADORES:
            self.assertNotIn("/*" + m + "*/", self.html, m)
        self.assertNotIn("{{", self.html)

    def test_sin_dev_ni_scripts_externos(self):
        self.assertNotIn("MockDB", self.html)
        self.assertNotIn("<script src", self.html)
        self.assertNotIn('<link rel="stylesheet"', self.html)

    def test_incluye_las_piezas(self):
        for nombre in ["var QA", "var Datos", "var Tablero", "var Icono", "claude.use"]:
            self.assertIn(nombre, self.html, nombre)
        self.assertEqual(self.html.count("data:image/png;base64,"), 2)

    def test_tamano(self):
        self.assertLess(os.path.getsize(self.ruta), 400 * 1024)

    def test_contenido_que_cerraria_el_script(self):
        with self.assertRaises(ValueError):
            armar.incrustar_js("x = '</script>';")


if __name__ == "__main__":
    unittest.main()
