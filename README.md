# Claude Code QA Tracker

**Tablero de pendientes, pruebas y evaluación para todo lo que desarrollas con Claude Code (y otros agentes de IA).**
*A free QA tracker for AI-assisted development: a Claude Artifact with a built-in database, plus a skill so your agent logs and updates cards for you.*

![Modo claro](docs/captura-claro.png)
![Modo oscuro](docs/captura-oscuro.png)

## ¿Qué problema resuelve?

Cuando programas con un agente de IA, el agente cambia cosas más rápido de lo que tú las pruebas. Pierdes la pista de qué te toca probar, qué falló, qué no entiendes todavía y qué pediste que se hizo distinto. Este tablero lo lleva por ti:

- **Probar:** cada cambio que verás en pantalla, con dónde mirar, pasos y resultado esperado.
- **Entender:** qué hace una función nueva y cómo se usa.
- **Evaluar:** lo que pediste, frente a lo que el agente hizo.
- **Desarrollo:** planes por partes, con progreso (por comenzar, en curso, terminado).
- Tú marcas «Funciona», «Falla» (con nota) o «Hay que cambiarlo»; el agente ve las fallas y las corrige en la misma tarjeta.
- Filtro por proyecto con el número de pendientes, modo claro y oscuro, instalable como app de escritorio.

## Cómo funciona

Dos piezas:

1. **La app** (`src/`): un solo HTML que se publica como **artefacto de Claude** con la capacidad `db`. Los datos viven en la cuenta de quien lo publica, no en este repositorio.
2. **La skill** (`skill/qa-tracker/SKILL.md`): enseña al agente a crear y actualizar tarjetas con la herramienta `ArtifactData`. Sin tocar la app a mano.

## Requisitos

- Cuenta de Claude con **artefactos con base de datos** (herramienta `Artifact` y `ArtifactData` disponibles en Claude Code o en la app de escritorio de Claude).
- Python 3 (solo para armar el HTML; sin dependencias).

## Instalación con tu agente (lo más fácil)

Abre Claude Code en una carpeta vacía y pégale esto:

> Clona https://github.com/DMansOS/claude-code-qa-tracker, lee su `CLAUDE.md` y haz la instalación: arma el tablero, publícalo como artefacto y dime qué debo subir yo a mi cuenta.

El agente clona el repo, arma el HTML, publica el artefacto con la base de datos y te da el enlace. Lo único que haces tú es subir el ZIP de la skill (paso 2 de abajo), porque eso no lo puede hacer el agente.

## Instalación a mano (3 pasos)

Primero clona el repo: `git clone https://github.com/DMansOS/claude-code-qa-tracker` y abre Claude Code dentro de esa carpeta.

1. **Arma y publica el tablero.** En esa sesión:

   > Arma el QA Tracker con `python armar.py` y publica `dist/publicar.html` como artefacto con las capacidades que indica `CLAUDE.md` (base de datos donde solo tú escribes).

   Copia el enlace del artefacto (`https://claude.ai/artifact/...`).
2. **Sube la skill.** Descarga [`release/qa-tracker-skill.zip`](release/qa-tracker-skill.zip) y súbelo en *Configuración → Capacidades → Skills* de tu cuenta de Claude.
3. **Pruébalo.** Dile al agente:

   > Registra en el QA Tracker: probar el botón «Exportar» del proyecto MiApp. Mi tablero es https://claude.ai/artifact/...

   El agente guarda el enlace y, desde entonces, registra por su cuenta.

## Frases que entiende el agente

- «Registra en el QA Tracker…» · «Qué tengo pendiente de probar» · «Qué tarjetas están para corregir en MiApp»
- «La QA-12 ya funciona» (pasa a lista) · «La QA-12 falló: no carga» (el agente la corrige y la devuelve a «Te toca a ti»)
- Al empezar una tarea de un proyecto, el agente nombra primero sus tarjetas «Para corregir».

## Desarrollo

```powershell
python armar.py                          # genera dist/sie7e-qa-tracker.html y dist/publicar.html
python -m unittest pruebas/test_armar.py # pruebas del armado
```

Las pruebas de la lógica y del tablero se abren en el navegador: `pruebas/pruebas.html`. La app se mira sin publicar con `dev/dev.html` (base simulada). Estructura de los datos y reglas de escritura: `skill/qa-tracker/SKILL.md`.

## Licencia

[MIT](LICENSE) · SIE7E Consultech. Úsalo, cámbialo y compártelo.

---

**English summary.** Claude Code QA Tracker is a free, single-file Claude Artifact (with the `db` capability) that tracks what your AI agent changed and what you still need to test, understand or evaluate, plus a Claude skill so the agent creates and updates cards for you. Install: build with `python armar.py`, publish `dist/publicar.html` as an artifact, upload `release/qa-tracker-skill.zip` as a skill. The UI and skill are in Spanish.
