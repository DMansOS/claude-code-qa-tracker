---
name: qa-tracker
description: Registra, consulta y actualiza las tarjetas del QA Tracker (tablero de pendientes, pruebas, explicaciones y evaluaciones del trabajo con Claude Code). Úsala cuando el usuario diga «registra en el QA Tracker», «qué tengo pendiente de probar», «la QA-12 falló / ya funciona / pasó»; al terminar un cambio que el usuario verá en pantalla; al aprobarse un plan de desarrollo; y al empezar una tarea de un proyecto (para nombrar primero sus tarjetas «Para corregir»).
---

# QA Tracker — registrar y leer tarjetas

Tablero publicado como artefacto de Claude. Los datos viven en su base (`db`); tú los lees y escribes con la herramienta `ArtifactData` (diferida: cárgala con `ToolSearch select:ArtifactData`).

**Enlace del artefacto (`url`):** es el artefacto que el usuario publicó con este tablero. La primera vez, pídeselo («pégame el enlace de tu QA Tracker») y guárdalo en tu memoria o en el `CLAUDE.md` del proyecto como `QA Tracker: <enlace>`; no lo vuelvas a preguntar. Solo el dueño del artefacto puede escribir en su base.

**Entradas:** lo que el usuario dice en el chat o el cambio que acabas de terminar.
**Salidas:** tarjetas creadas o actualizadas y una línea de aviso.

## Datos

- `tarjetas/QA-<n>`: una tarjeta por documento (`doc_id` = `QA-12`).
- `meta/contador`: `{"siguiente": 13}`. Es solo una pista que sube; el número real lo decide qué `tarjetas/QA-N` ya existen.

Tarjeta (todos los campos siempre presentes):
```json
{"id":"QA-12","numero":12,"proyecto":"MiApp","titulo":"…","tipo":"probar",
 "estado":"te_toca","bloqueada":null,"origen":null,
 "creada":"2026-11-29T15:04:00Z","actualizada":"2026-11-29T15:04:00Z","lista_en":null,
 "detalle":{"donde":"…","pasos":["…"],"esperado":"…","version":"1.4.0"},
 "correccion":null,
 "historial":[],
 "eventos":{"e_20261129150400_claude_alta":{"quien":"claude","cuando":"2026-11-29T15:04:00Z","accion":"alta","nota":""}}}
```
- `eventos` es un mapa: **una clave por entrada** (`e_<AAAAMMDDhhmmss>_<quien>_<accion>`). `historial` (arreglo) es de las tarjetas antiguas: solo se lee, no se escribe. El tablero muestra los dos juntos por fecha.
- Estados válidos: `por_comenzar`, `en_curso`, `te_toca`, `para_corregir`, `lista`. Tipos: `probar`, `entender`, `evaluar`, `desarrollo`. Cualquier otro valor aparece en el tablero como «Revisar datos»: no lo escribas.
- `detalle` por tipo: `probar {donde, pasos[], esperado, version}` · `entender {que_hace, como_se_usa, ejemplo}` · `evaluar {pedido, hecho}` (`pedido` en palabras del usuario) · `desarrollo {descripcion, partes:[{nombre, hecha}], referencia}` (`referencia` = enlace o ruta del plan o de la documentación).
- Fechas: ISO UTC (`2026-11-29T15:04:00Z`). Proyecto: por nombre, siempre igual; antes de escribir uno nuevo, revisa los existentes para no crear variantes («MiApp» vs «miapp»).
- Escribe el texto tal cual; el tablero lo muestra literal (nada de HTML).

## Cuándo registrar

Registra en el momento, sin pedir permiso.
- **Probar:** todo cambio que el usuario vería en pantalla (lo que cambia lo que el usuario ve o hace). Estado inicial `te_toca`.
- **Entender:** además, si la función es nueva o su lógica no es obvia. `te_toca`.
- **Evaluar:** si interpretaste lo pedido o decidiste algo por tu cuenta. `te_toca`.
- **Desarrollo:** al aprobarse un plan, con `partes`. `por_comenzar` (o `en_curso` si empiezas ya). Las ideas sueltas van a `por_comenzar`.
- **Nunca:** cambios internos, reorganizaciones, pruebas automáticas.
- Un desarrollo terminado pasa a `te_toca` (el usuario responde Sirve / Hay que cambiarlo); las tarjetas de Probar, Entender o Evaluar que genere llevan `origen: "QA-<n del desarrollo>"`.
- **Sin duplicados:** antes de crear, consulta el proyecto y busca un título parecido; si existe, actualízala.

Al terminar, avisa en **una línea**: «Registré QA-14 (Probar) en el QA Tracker.».

## Cómo escribir

Reglas de `ArtifactData` que importan aquí: toda escritura sobre un documento existente lleva `if_version` (el `version` que acabas de leer). Si falla por versión, relee y repite; nunca fuerces.

**Leer una tarjeta**
`ArtifactData {action:"get", url, collection:"tarjetas", doc_id:"QA-12"}`

**Pendientes de un proyecto en «Para corregir»**
`ArtifactData {action:"query", url, collection:"tarjetas", query:{where:[["estado","eq","para_corregir"],["proyecto","eq","MiApp"]]}}`

**Todo lo de un proyecto (para buscar duplicados)**
`ArtifactData {action:"query", url, collection:"tarjetas", query:{where:[["proyecto","eq","MiApp"]], limit:200}}`

**Crear una tarjeta**
1. Lee `meta/contador` (`get`) y busca el `numero` más alto (`query` con `order_by: numero desc, limit: 1`). `N = max(siguiente, mayor + 1)`; si falta el contador, `N = mayor + 1` (o 1 si no hay tarjetas).
2. Crea `tarjetas/QA-N` con `set` **sin** `if_version`: la base rechaza crear un documento que ya existe. Si lo rechaza, otro escritor (el tablero u otra sesión) tomó ese número: usa `N+1` y repite. Nunca fuerces ni sobrescribas.
3. Con la tarjeta creada, sube la pista: `meta/contador` a `N+1` con `update` e `if_version` (si no existe, `set`). Solo si `N+1` es mayor que lo que hay. Si falla, no importa: es una pista.
4. La tarjeta lleva `estado` según el tipo, `creada = actualizada = ahora`, `historial: []` y en `eventos` la entrada de alta.

Varias tarjetas seguidas: una por una con este mismo procedimiento (o un `batch` con números que acabas de comprobar libres).

**Actualizar una tarjeta**
1. `get` justo antes (el usuario puede haberla cambiado desde el tablero).
2. Aplica la acción sobre esa copia y cambia solo los campos de la tabla; pon `actualizada = ahora`.
3. `update` con `if_version` mandando **solo los campos que cambian** y la entrada nueva dentro de `eventos`, con clave nueva: `{"eventos": {"e_20261129220500_claude_corregido": {"quien":"claude","cuando":"…","accion":"corregido","nota":""}}}`. `update` mezcla `eventos` con lo que ya había, así que no se pisa nada. **No mandes `historial` ni el mapa `eventos` completo.**

## Acciones de Claude

| acción | de → a | campos |
|---|---|---|
| `comenzar` | por_comenzar → en_curso | — |
| `marcar_parte` | en_curso → en_curso | `detalle.partes[i].hecha = true` |
| `terminar` | en_curso o por_comenzar → te_toca | — |
| `corregido` | para_corregir → te_toca | `correccion = null` (el historial conserva la falla) |
| `aprobada_en_chat` | te_toca o para_corregir → lista | `lista_en = ahora`, `correccion = null`, nota exacta «aprobada por el usuario en el chat» |
| `bloquear` | sin cambio de estado | `bloqueada = {motivo, desde: ahora}` (motivo obligatorio; va como nota) |
| `desbloquear` | sin cambio de estado | `bloqueada = null` |

Las acciones `funciona`, `ya_lo_entiendo`, `sirve`, `falla` y `cambiar` son **solo del usuario** (botones del tablero); tú no las escribes.

## Reglas que no se rompen

- **Nunca pases una tarjeta a `lista` por tu cuenta.** Solo con `aprobada_en_chat` y solo si el usuario dijo en el chat que pasó («la QA-12 ya funciona»). Que una prueba automática pase no cuenta.
- Si algo falló y lo corriges, la **misma tarjeta** vuelve a `te_toca` con `corregido`; no crees otra.
- Si el usuario dice que algo falló en el chat («la QA-12 falló: no carga»): no la muevas tú; explica qué harás, corrígelo, y al terminar aplica `corregido`. (Si prefiere dejarlo registrado, la nota de la falla va en `eventos` como `quien:"claude"`, `accion:"nota"`.)
- Nunca guardes contraseñas, tokens ni llaves en una tarjeta.

## Al empezar una tarea de un proyecto

Consulta las tarjetas `para_corregir` de ese proyecto y nómbralas primero (número, título, nota del usuario), antes de lo que se pidió. Si no hay, no digas nada.

## Si no se puede escribir

Si `ArtifactData` rechaza la escritura (por ejemplo, la sesión no es la dueña del artefacto), dilo en una línea y deja la tarjeta propuesta en el chat para registrarla después. No intentes republicar el artefacto.
