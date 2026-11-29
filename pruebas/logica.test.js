// Pruebas de src/logica.js
const AHORA = "2026-11-29T15:00:00Z";
function nueva(tipo, extra) {
  return QA.nuevaTarjeta(Object.assign({ numero: 7, proyecto: "MiApp", titulo: "Prueba", tipo: tipo || "probar", detalle: {}, quien: "claude", ahora: AHORA }, extra || {}));
}

prueba("nuevaTarjeta probar: te_toca, id e historial", () => {
  const t = nueva("probar");
  igual(t.estado, "te_toca"); igual(t.id, "QA-7"); igual(t.historial.length, 0); igual(QA.entradas(t).length, 1);
  igual(QA.entradas(t)[0].accion, "alta"); igual(t.creada, AHORA); igual(t.actualizada, AHORA);
});
prueba("nuevaTarjeta desarrollo: por_comenzar", () => igual(nueva("desarrollo").estado, "por_comenzar"));
prueba("nuevaTarjeta valida campos", () => {
  lanza(() => nueva("probar", { proyecto: "" }), "Falta el proyecto");
  lanza(() => nueva("probar", { titulo: " " }), "Falta el título");
  lanza(() => nueva("otro"), "Tipo desconocido");
});
prueba("falla sin nota lanza; con nota pasa a para_corregir", () => {
  const t = nueva("probar");
  lanza(() => QA.aplicar(t, "falla", { quien: "usuario", nota: "", ahora: AHORA }), "Escribe una nota");
  const r = QA.aplicar(t, "falla", { quien: "usuario", nota: "no abre", ahora: AHORA });
  igual(r.estado, "para_corregir"); igual(r.correccion.motivo, "falla"); igual(r.correccion.nota, "no abre");
});
prueba("claude no puede dar por lista", () => {
  lanza(() => QA.aplicar(nueva("probar"), "funciona", { quien: "claude", ahora: AHORA }), "Solo el usuario puede dar por lista una tarjeta");
});
prueba("ciclo falla → corregido → funciona", () => {
  let t = nueva("probar");
  const id = t.id;
  t = QA.aplicar(t, "falla", { quien: "usuario", nota: "x", ahora: "2026-11-29T16:00:00Z" });
  t = QA.aplicar(t, "corregido", { quien: "claude", ahora: "2026-11-29T17:00:00Z" });
  igual(t.estado, "te_toca"); igual(t.correccion, null);
  t = QA.aplicar(t, "funciona", { quien: "usuario", ahora: "2026-11-29T18:00:00Z" });
  igual(t.id, id); igual(t.estado, "lista"); igual(t.lista_en, "2026-11-29T18:00:00Z");
  igual(QA.entradas(t).map(h => h.accion), ["alta", "falla", "corregido", "funciona"]);
});
prueba("aprobada_en_chat: nota fija", () => {
  const t = QA.aplicar(nueva("probar"), "aprobada_en_chat", { quien: "claude", ahora: AHORA });
  igual(t.estado, "lista"); igual(QA.entradas(t)[1].nota, "aprobada por el usuario en el chat");
});
prueba("aplicar no muta", () => {
  const t = nueva("probar"); const antes = JSON.stringify(t);
  QA.aplicar(t, "falla", { quien: "usuario", nota: "x", ahora: AHORA });
  igual(JSON.stringify(t), antes);
});
prueba("acciones por tipo y estado", () => {
  lanza(() => QA.aplicar(nueva("evaluar"), "funciona", { quien: "usuario", ahora: AHORA }), "Acción no permitida en este estado");
  lanza(() => QA.aplicar(nueva("probar"), "comenzar", { quien: "claude", ahora: AHORA }), "Acción no permitida en este estado");
  lanza(() => QA.aplicar(nueva("probar"), "inventada", { quien: "claude", ahora: AHORA }), "Acción desconocida");
  igual(QA.aplicar(nueva("evaluar"), "sirve", { quien: "usuario", ahora: AHORA }).estado, "lista");
  igual(QA.aplicar(nueva("entender"), "ya_lo_entiendo", { quien: "usuario", ahora: AHORA }).estado, "lista");
});
prueba("desarrollo: comenzar, marcar_parte, terminar, sirve", () => {
  let t = nueva("desarrollo", { detalle: { partes: [{ nombre: "a", hecha: false }, { nombre: "b", hecha: false }] } });
  igual(QA.avance(t), { hechas: 0, total: 2 });
  t = QA.aplicar(t, "comenzar", { quien: "usuario", ahora: AHORA });
  t = QA.aplicar(t, "marcar_parte", { quien: "claude", parte: 1, ahora: AHORA });
  igual(QA.avance(t), { hechas: 1, total: 2 });
  t = QA.aplicar(t, "terminar", { quien: "claude", ahora: AHORA });
  igual(t.estado, "te_toca");
  igual(QA.aplicar(t, "sirve", { quien: "usuario", ahora: AHORA }).estado, "lista");
  igual(QA.avance(nueva("probar")), null);
});
prueba("cambiar pide nota; bloquear pide motivo y no cambia estado", () => {
  const t = nueva("evaluar");
  lanza(() => QA.aplicar(t, "cambiar", { quien: "usuario", ahora: AHORA }), "Escribe una nota");
  igual(QA.aplicar(t, "cambiar", { quien: "usuario", nota: "n", ahora: AHORA }).correccion.motivo, "cambiar");
  lanza(() => QA.aplicar(t, "bloquear", { quien: "claude", ahora: AHORA }), "Escribe una nota");
  const b = QA.aplicar(t, "bloquear", { quien: "claude", motivo: "falta licencia", ahora: AHORA });
  igual(b.estado, "te_toca"); igual(b.bloqueada.motivo, "falta licencia");
  igual(QA.aplicar(b, "desbloquear", { quien: "claude", ahora: AHORA }).bloqueada, null);
});
prueba("botones", () => {
  const t = nueva("evaluar");
  igual(QA.botones(t).map(b => b.accion), ["sirve", "cambiar"]);
  igual(QA.botones(t).map(b => b.etiqueta), ["✓ Sirve", "✎ Hay que cambiarlo"]);
  igual(QA.botones(nueva("probar")).map(b => [b.accion, b.pideNota]), [["funciona", false], ["falla", true]]);
  igual(QA.botones(nueva("entender"))[0].etiqueta, "✓ Ya lo entiendo");
  igual(QA.botones(QA.aplicar(t, "sirve", { quien: "usuario", ahora: AHORA })), []);
});
prueba("agrupar: orden, revisar, semana, filtro", () => {
  const ahora = "2026-11-29T15:00:00Z";
  const a = nueva("probar", { numero: 1, proyecto: "A", ahora: "2026-11-28T10:00:00Z" });
  const b = nueva("probar", { numero: 2, proyecto: "B", ahora: "2026-11-27T10:00:00Z" });
  const mala = Object.assign({}, nueva("probar", { numero: 3, proyecto: "A" }), { estado: "pendiente" });
  const vieja = QA.aplicar(nueva("probar", { numero: 4, proyecto: "A" }), "funciona", { quien: "usuario", ahora: "2026-11-21T10:00:00Z" });
  const reciente = QA.aplicar(nueva("probar", { numero: 5, proyecto: "A" }), "funciona", { quien: "usuario", ahora: "2026-11-28T10:00:00Z" });
  const g = QA.agrupar([a, b, mala, vieja, reciente], { proyecto: null, ahora });
  igual(g.te_toca.map(t => t.id), ["QA-2", "QA-1"]);
  igual(g.por_comenzar.map(t => [t.id, t.revisar]), [["QA-3", true]]);
  igual(g.listas_semana.map(t => t.id), ["QA-5"]);
  igual(g.contadores, { te_toca: 2, para_corregir: 0, en_curso: 0, por_comenzar: 1 });
  igual(g.proyectos, [{ nombre: "A", total: 2 }, { nombre: "B", total: 1 }]);
  const f = QA.agrupar([a, b, mala, vieja, reciente], { proyecto: "B", ahora });
  igual(f.te_toca.map(t => t.id), ["QA-2"]);
  igual(f.proyectos, [{ nombre: "A", total: 2 }, { nombre: "B", total: 1 }]);
});
prueba("agrupar: tipo desconocido va a por_comenzar", () => {
  const x = Object.assign({}, nueva("probar"), { tipo: "raro" });
  const g = QA.agrupar([x], { proyecto: null, ahora: AHORA });
  igual(g.por_comenzar[0].revisar, true);
});
prueba("frase", () => {
  const t = QA.aplicar(nueva("probar", { numero: 12, titulo: "Botón" }), "falla", { quien: "usuario", nota: "Solo cambia la lista", ahora: AHORA });
  igual(QA.frase(t), 'QA-12 (MiApp) — Botón. El usuario marcó «Falla»: "Solo cambia la lista". Lee la tarjeta en el QA Tracker y corrígela.');
  const c = QA.aplicar(nueva("evaluar", { numero: 3, titulo: "T" }), "cambiar", { quien: "usuario", nota: "n", ahora: AHORA });
  igual(QA.frase(c).includes("«Hay que cambiarlo»"), true);
  igual(QA.frase(nueva("probar", { numero: 12, titulo: "Botón" })), "QA-12 (MiApp) — Botón. Estado: Te toca a ti. Lee la tarjeta en el QA Tracker y continúa.");
});
prueba("siguienteNumero", () => {
  igual(QA.siguienteNumero([3, 9], 5), 10);
  igual(QA.siguienteNumero([], 1), 1);
  igual(QA.siguienteNumero([2], 8), 8);
});
prueba("hace", () => {
  const n = "2026-11-29T15:00:00Z";
  igual(QA.hace("2026-11-29T14:59:30Z", n), "hace un momento");
  igual(QA.hace("2026-11-29T14:55:00Z", n), "hace 5 min");
  igual(QA.hace("2026-11-29T12:00:00Z", n), "hace 3 h");
  igual(QA.hace("2026-11-27T15:00:00Z", n), "hace 2 días");
});

prueba("entradas junta historial viejo y eventos nuevos por fecha; tolera historial ausente", () => {
  const t = { historial: [{ quien: "claude", cuando: "2026-11-29T10:00:00Z", accion: "alta", nota: "" }],
    eventos: { b: { quien: "usuario", cuando: "2026-11-29T12:00:00Z", accion: "falla", nota: "x" }, a: { quien: "claude", cuando: "2026-11-29T11:00:00Z", accion: "nota", nota: "y" } } };
  igual(QA.entradas(t).map(e => e.accion), ["alta", "nota", "falla"]);
  igual(QA.entradas({ eventos: {} }), []);
  igual(QA.entradas({}), []);
});
prueba("aplicar sobre una tarjeta antigua (solo historial) agrega a eventos y no toca historial", () => {
  const vieja = { id: "QA-3", estado: "te_toca", tipo: "probar", historial: [{ quien: "claude", cuando: AHORA, accion: "alta", nota: "" }], detalle: {}, correccion: null };
  const r = QA.aplicar(vieja, "falla", { quien: "usuario", nota: "no abre", ahora: "2026-11-29T16:00:00Z" });
  igual(r.historial.length, 1); igual(Object.keys(r.eventos).length, 1); igual(QA.entradas(r).length, 2);
});
prueba("dos acciones en el mismo instante no comparten clave", () => {
  const ev = { quien: "claude", cuando: AHORA, accion: "nota", nota: "" };
  const k1 = QA.claveEvento(ev, {}); const k2 = QA.claveEvento(ev, { [k1]: ev });
  igual(k1 === k2, false);
});
prueba("lista sin lista_en cuenta por su fecha de actualización", () => {
  const t = Object.assign(nueva("probar"), { estado: "lista", lista_en: undefined, actualizada: AHORA });
  igual(QA.agrupar([t], { ahora: AHORA }).listas_semana.length, 1);
});
