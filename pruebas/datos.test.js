// Pruebas del acceso a datos con la base simulada.
const AHORA_D = "2026-11-29T15:00:00Z";
function camposAlta(titulo) {
  return { proyecto: "MiApp", titulo: titulo || "Probar algo", tipo: "probar", detalle: { donde: "Menú", pasos: ["a"], esperado: "b", version: "1" }, quien: "claude", ahora: AHORA_D };
}

prueba("alta dos veces en base vacía → QA-1, QA-2 y contador 3", async () => {
  const db = MockDB.crear();
  const d = Datos.crear(db);
  igual(await d.alta(camposAlta()), "QA-1");
  igual(await d.alta(camposAlta()), "QA-2");
  igual((await db.doc("meta/contador").get()).data().siguiente, 3);
});

prueba("alta con QA-5 existente y contador en 2 → QA-6", async () => {
  const db = MockDB.crear({
    "tarjetas/QA-5": QA.nuevaTarjeta({ numero: 5, proyecto: "X", titulo: "t", tipo: "probar", detalle: {}, quien: "claude", ahora: AHORA_D }),
    "meta/contador": { siguiente: 2 }
  });
  igual(await Datos.crear(db).alta(camposAlta()), "QA-6");
});

prueba("alta con QA-1 apartada por otro → toma QA-2", async () => {
  const db = MockDB.crear();
  await db.doc("tarjetas/QA-1").acquire({ holder: "otro", ttlMs: 5000 });
  igual(await Datos.crear(db).alta(camposAlta()), "QA-2");
});

prueba("alta con el contador atrasado y QA-1 ya creada por Claude → no la pisa", async () => {
  const db = MockDB.crear({ "meta/contador": { siguiente: 1 } });
  const claude = QA.nuevaTarjeta({ numero: 1, proyecto: "X", titulo: "de Claude", tipo: "probar", detalle: {}, quien: "claude", ahora: AHORA_D });
  // Claude la crea después de que el tablero lee la lista: se simula con una tarjeta ya presente y el contador viejo.
  await db.doc("tarjetas/QA-1").set(claude);
  igual(await Datos.crear(db).alta(camposAlta()), "QA-2");
  igual((await db.doc("tarjetas/QA-1").get()).data().titulo, "de Claude");
  igual((await db.doc("meta/contador").get()).data().siguiente, 3);
});

prueba("dos altas a la vez no repiten número", async () => {
  const db = MockDB.crear();
  const ids = await Promise.all([Datos.crear(db).alta(camposAlta("a")), Datos.crear(db).alta(camposAlta("b"))]);
  igual(ids[0] !== ids[1], true);
  igual((await db.collection("tarjetas").get()).size, 2);
});

prueba("sin contador, parte del número más alto existente", async () => {
  const db = MockDB.crear({ "tarjetas/QA-8": QA.nuevaTarjeta({ numero: 8, proyecto: "X", titulo: "t", tipo: "probar", detalle: {}, quien: "claude", ahora: AHORA_D }) });
  igual(await Datos.crear(db).alta(camposAlta()), "QA-9");
});

prueba("el contador nunca baja", async () => {
  const db = MockDB.crear({ "meta/contador": { siguiente: 50 } });
  const d = Datos.crear(db);
  igual(await d.alta(camposAlta()), "QA-50");
  await db.doc("meta/contador").set({ siguiente: 99 });
  igual(await d.alta(camposAlta()), "QA-99");
  igual((await db.doc("meta/contador").get()).data().siguiente, 100);
});

prueba("foco 1: aplicar conserva una entrada que Claude escribió en eventos", async () => {
  const db = MockDB.crear();
  const d = Datos.crear(db);
  const id = await d.alta(camposAlta());
  await db.doc("tarjetas/" + id).update({ eventos: { e_claude_nota: { quien: "claude", cuando: AHORA_D, accion: "nota", nota: "entrada de Claude" } } });
  const r = await d.aplicar(id, "falla", { quien: "usuario", nota: "no carga", ahora: "2026-11-29T16:00:00Z" });
  igual(r.estado, "para_corregir");
  const t = (await db.doc("tarjetas/" + id).get()).data();
  igual(QA.entradas(t).map(function (x) { return x.accion; }), ["alta", "nota", "falla"]);
});

prueba("aplicar no pisa lo que Claude cambió entre la lectura y la escritura", async () => {
  const db = MockDB.crear();
  const d = Datos.crear(db);
  const id = await d.alta(camposAlta());
  const ref = db.doc("tarjetas/" + id);
  const get = ref.get.bind(ref);
  ref.get = function () { return get().then(function (s) { // Claude escribe justo después de esta lectura
    db.doc("tarjetas/" + id).update({ eventos: { e_x: { quien: "claude", cuando: AHORA_D, accion: "nota", nota: "n" } } });
    return s; }); };
  const orig = db.doc;
  db.doc = function (r) { return r === "tarjetas/" + id ? ref : orig(r); };
  await d.aplicar(id, "funciona", { quien: "usuario", ahora: "2026-11-29T16:00:00Z" });
  const t = (await orig("tarjetas/" + id).get()).data();
  igual(QA.entradas(t).map(function (x) { return x.accion; }), ["alta", "nota", "funciona"]);
});

prueba("aplicar sobre una tarjeta antigua (historial) no lo reescribe", async () => {
  const vieja = { id: "QA-3", numero: 3, proyecto: "X", titulo: "t", tipo: "probar", estado: "te_toca", detalle: {}, correccion: null, bloqueada: null,
    creada: AHORA_D, actualizada: AHORA_D, lista_en: null, historial: [{ quien: "claude", cuando: AHORA_D, accion: "alta", nota: "" }] };
  const db = MockDB.crear({ "tarjetas/QA-3": vieja });
  await Datos.crear(db).aplicar("QA-3", "funciona", { quien: "usuario", ahora: "2026-11-29T16:00:00Z" });
  const t = (await db.doc("tarjetas/QA-3").get()).data();
  igual(t.historial, vieja.historial); igual(QA.entradas(t).length, 2); igual(t.estado, "lista");
});

prueba("escuchar ignora documentos vacíos y completa el id", async () => {
  const db = MockDB.crear({ "tarjetas/QA-4": { numero: 4, proyecto: "X", titulo: "t", tipo: "probar", estado: "te_toca" }, "tarjetas/QA-5": {} });
  let lista = null;
  const parar = Datos.crear(db).escuchar(function (ts) { lista = ts; }, function () {});
  await new Promise(function (r) { setTimeout(r, 20); });
  parar();
  igual(lista.length, 1); igual(lista[0].id, "QA-4");
});

prueba("aplicar sobre tarjeta inexistente rechaza", async () => {
  let msg = null;
  try { await Datos.crear(MockDB.crear()).aplicar("QA-9", "funciona", { quien: "usuario" }); } catch (e) { msg = e.message; }
  igual(msg, "No existe la tarjeta QA-9");
});

prueba("escuchar entrega las tarjetas y vuelve a entregar tras un set", async () => {
  const db = MockDB.crear();
  const d = Datos.crear(db);
  const entregas = [];
  const parar = d.escuchar(function (ts) { entregas.push(ts.length); }, function () {});
  await new Promise(function (r) { setTimeout(r, 20); });
  await d.alta(camposAlta());
  await new Promise(function (r) { setTimeout(r, 20); });
  parar();
  igual(entregas[0], 0);
  igual(entregas[entregas.length - 1], 1);
});

prueba("MockDB: update sobre documento inexistente rechaza invalid_argument", async () => {
  let code = null;
  try { await MockDB.crear().doc("a/b").update({ x: 1 }); } catch (e) { code = e.code; }
  igual(code, "invalid_argument");
});

prueba("MockDB sinRespuesta: nunca llama next", async () => {
  const db = MockDB.crear({ "tarjetas/QA-1": { numero: 1 } }, { sinRespuesta: true });
  let llamado = false;
  db.collection("tarjetas").onSnapshot(function () { llamado = true; });
  await new Promise(function (r) { setTimeout(r, 30); });
  igual(llamado, false);
});
