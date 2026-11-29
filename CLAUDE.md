# QA Tracker — instrucciones para el agente

Proyecto: tablero de QA para desarrollo con agentes (artefacto de Claude con `db` + skill). Idioma de la interfaz y de la skill: español.

## Instalar el tablero para el usuario

1. `python armar.py` (desde esta carpeta). Genera `dist/publicar.html` (para la herramienta `Artifact`) y `dist/sie7e-qa-tracker.html` (HTML completo).
2. Carga la skill `artifact-capabilities` y publica `dist/publicar.html` con la herramienta `Artifact` pasando `capabilities` explícitas (la plantilla no las declara): `{"db": {"rules": [{"path": "", "read": "view", "write": "owner"}]}, "user": {}, "desktop": {}}`. Así solo el dueño escribe y quien reciba el enlace solo lee; el ícono sugerido es `kanban`.
3. Dale al usuario el enlace del artefacto y pídele que suba `release/qa-tracker-skill.zip` como skill en su cuenta (no se puede subir desde aquí).
4. Guarda el enlace en tu memoria o en el `CLAUDE.md` del proyecto del usuario como `QA Tracker: <enlace>`.

## Usar el tablero

Lee `skill/qa-tracker/SKILL.md`: define los datos, cuándo registrar, cómo escribir con `ArtifactData` (`if_version`, claves de `eventos`) y las reglas que no se rompen (nunca pasar una tarjeta a `lista` sin que el usuario lo diga).

## Reglas de este repositorio

- Edita solo `src/`; `dist/` se genera y no se versiona.
- Antes de publicar una versión nueva: `python -m unittest pruebas/test_armar.py` y abrir `pruebas/pruebas.html`.
- Nunca guardes contraseñas, tokens ni datos personales en el repositorio ni en las tarjetas.
- Si cambias el formato de los datos, actualiza la skill y regenera `release/qa-tracker-skill.zip`.
