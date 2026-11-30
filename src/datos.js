// Acceso a los datos del tablero: una sola suscripción; escrituras que no pisan a Claude.
var Datos = (function () {
  function crear(db, opciones) {
    opciones = opciones || {};
    const ahoraIso = opciones.ahora || function () { return new Date().toISOString(); };
    const MAX_INTENTOS = 25;

    function aLista(snap) {
      const lista = [];
      snap.docs.forEach(function (d) {
        const data = d.data();
        // Un documento vacío (lo deja una reserva a medias) no es una tarjeta.
        if (!data || (!data.titulo && !data.proyecto && !data.estado)) return;
        lista.push(Object.assign({ id: d.id }, data));
      });
      return lista;
    }

    function escuchar(alCambiar, alError) {
      return db.collection("tarjetas").onSnapshot(function (snap) {
        alCambiar(aLista(snap), { fromCache: !!(snap.metadata && snap.metadata.fromCache) });
      }, alError);
    }

    function escucharVersiones(alCambiar, alError) {
      return db.collection("versiones").onSnapshot(function (snap) {
        const lista = [];
        snap.docs.forEach(function (d) {
          const data = d.data();
          if (!data || !data.software) return;
          lista.push(Object.assign({ id: d.id }, data));
        });
        alCambiar(lista);
      }, alError);
    }

    // Lectura única: sirve para comprobar que la suscripción en vivo no se quedó dormida.
    function leer() {
      return db.collection("tarjetas").get().then(aLista);
    }

    // Solo los campos que cambian y las entradas nuevas de `eventos`; `update` las mezcla
    // con lo que Claude haya escrito entre la lectura y la escritura.
    function parche(vieja, nueva) {
      const p = {};
      Object.keys(nueva).forEach(function (k) {
        if (k === "historial" || k === "eventos") return;
        if (JSON.stringify(nueva[k]) !== JSON.stringify(vieja[k])) p[k] = nueva[k];
      });
      const antes = vieja.eventos || {};
      const nuevos = {};
      Object.keys(nueva.eventos || {}).forEach(function (k) { if (!(k in antes)) nuevos[k] = nueva.eventos[k]; });
      if (Object.keys(nuevos).length) p.eventos = nuevos;
      return p;
    }

    async function aplicar(id, accion, o) {
      o = o || {};
      const ref = db.doc("tarjetas/" + id);
      const snap = await ref.get();
      if (!snap.exists) throw new Error("No existe la tarjeta " + id);
      const vieja = snap.data();
      const nueva = QA.aplicar(vieja, accion, Object.assign({}, o, { ahora: o.ahora || ahoraIso() }));
      await ref.update(parche(vieja, nueva));
      return nueva;
    }

    function numeroDe(d) {
      const data = d.data() || {};
      if (typeof data.numero === "number") return data.numero;
      const m = /^QA-(\d+)$/.exec(d.id || "");
      return m ? Number(m[1]) : null;
    }

    // El contador es solo una pista que sube; el número real lo decide el documento
    // `tarjetas/QA-N`: se aparta con `acquire` y se mira si ya existe antes de crearlo.
    async function alta(campos) {
      const refContador = db.doc("meta/contador");
      const existentes = (await db.collection("tarjetas").get()).docs.map(numeroDe).filter(function (n) { return n !== null; });
      const cont = ((await refContador.get()).data() || {}).siguiente;
      let n = QA.siguienteNumero(existentes, typeof cont === "number" ? cont : 1);
      const yo = "tablero-" + Math.random().toString(36).slice(2, 10);
      for (let intento = 0; intento < MAX_INTENTOS; intento++, n++) {
        const ref = db.doc("tarjetas/" + QA.idDe(n));
        const r = await ref.acquire({ holder: yo, ttlMs: 5000 });
        if (!r.acquired) continue;                       // otro la está creando: probar el siguiente
        const actual = await ref.get();
        const d = actual.exists ? actual.data() : null;
        if (d && (d.titulo || d.proyecto)) continue;     // ya existe
        const t = QA.nuevaTarjeta(Object.assign({}, campos, { numero: n, ahora: campos.ahora || ahoraIso() }));
        await ref.set(t);
        try {
          const cur = ((await refContador.get()).data() || {}).siguiente;
          if (typeof cur !== "number" || n + 1 > cur) await refContador.set({ siguiente: n + 1 });
        } catch (e) { /* es solo una pista */ }
        return t.id;
      }
      throw new Error("Otra alta en curso, intenta de nuevo");
    }

    return { escuchar, escucharVersiones, leer, aplicar, alta };
  }
  return { crear };
})();
