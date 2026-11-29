// Base simulada con el mismo subconjunto de la API real `db` (contrato 0.2.99). Solo para pruebas y dev.html.
var MockDB = (function () {
  function copia(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function diferir(fn) { setTimeout(fn, 0); }

  function crear(semilla, opciones) {
    opciones = opciones || {};
    const docs = new Map();      // ruta -> objeto
    const leases = new Map();    // ruta -> {holder, hasta}
    const oyentes = new Set();   // {ruta, esColeccion, consulta, next}
    Object.keys(semilla || {}).forEach(function (r) { docs.set(r, copia(semilla[r])); });

    // Como la API real: los objetos se mezclan a fondo; todo lo demás (arreglos, null) reemplaza.
    function mezclar(base, nuevo) {
      const r = Object.assign({}, base);
      Object.keys(nuevo).forEach(function (k) {
        const a = r[k], b = nuevo[k];
        const plano = function (x) { return x !== null && typeof x === "object" && !Array.isArray(x); };
        r[k] = plano(a) && plano(b) ? mezclar(a, b) : b;
      });
      return r;
    }
    function coleccionDe(ruta) { const i = ruta.lastIndexOf("/"); return i < 0 ? "" : ruta.slice(0, i); }
    function idDe(ruta) { return ruta.slice(ruta.lastIndexOf("/") + 1); }
    function instantanea(ruta) {
      const d = docs.get(ruta);
      return {
        id: idDe(ruta), exists: d !== undefined,
        data: function () { return copia(d); },
        metadata: { fromCache: false, hasPendingWrites: false }
      };
    }
    function coincide(d, filtros) {
      return filtros.every(function (f) {
        const v = d[f.campo];
        switch (f.op) {
          case "==": return v === f.valor;
          case "!=": return v !== f.valor;
          case "<": return v < f.valor;
          case "<=": return v <= f.valor;
          case ">": return v > f.valor;
          case ">=": return v >= f.valor;
          case "in": return f.valor.indexOf(v) >= 0;
          case "not-in": return f.valor.indexOf(v) < 0;
          case "array-contains": return Array.isArray(v) && v.indexOf(f.valor) >= 0;
        }
        return false;
      });
    }
    function resolver(col, q) {
      let rutas = [];
      docs.forEach(function (_, r) { if (coleccionDe(r) === col) rutas.push(r); });
      rutas = rutas.filter(function (r) { return coincide(docs.get(r), q.filtros); });
      rutas.sort(function (a, b) {
        if (q.orden) {
          const va = docs.get(a)[q.orden.campo], vb = docs.get(b)[q.orden.campo];
          if (va === undefined && vb !== undefined) return 1;
          if (vb === undefined && va !== undefined) return -1;
          if (va < vb) return q.orden.dir === "desc" ? 1 : -1;
          if (va > vb) return q.orden.dir === "desc" ? -1 : 1;
        }
        return idDe(a) < idDe(b) ? -1 : 1;
      });
      if (q.limite) rutas = rutas.slice(0, q.limite);
      const lista = rutas.map(instantanea);
      return { docs: lista, size: lista.length, empty: lista.length === 0, docChanges: function () { return []; }, metadata: { fromCache: false, hasPendingWrites: false } };
    }
    function avisar() {
      oyentes.forEach(function (o) {
        diferir(function () {
          if (!oyentes.has(o)) return;
          o.next(o.esColeccion ? resolver(o.ruta, o.consulta) : instantanea(o.ruta));
        });
      });
    }
    function suscribir(o) {
      if (opciones.sinRespuesta) return function () {};
      oyentes.add(o);
      diferir(function () {
        if (!oyentes.has(o)) return;
        o.next(o.esColeccion ? resolver(o.ruta, o.consulta) : instantanea(o.ruta));
      });
      return function () { oyentes.delete(o); };
    }
    function revisarCuerpo(data) {
      if (data === null || typeof data !== "object" || Array.isArray(data)) {
        return Promise.reject({ code: "invalid_argument", message: "El cuerpo debe ser un objeto" });
      }
      return null;
    }

    function consulta(col, q) {
      return {
        where: function (campo, op, valor) { return consulta(col, { filtros: q.filtros.concat([{ campo, op, valor }]), orden: q.orden, limite: q.limite }); },
        orderBy: function (campo, dir) { return consulta(col, { filtros: q.filtros, orden: { campo, dir: dir || "asc" }, limite: q.limite }); },
        limit: function (n) { return consulta(col, { filtros: q.filtros, orden: q.orden, limite: n }); },
        get: function () { return Promise.resolve(resolver(col, q)); },
        onSnapshot: function (next) { return suscribir({ ruta: col, esColeccion: true, consulta: q, next }); }
      };
    }

    function doc(ruta) {
      return {
        id: idDe(ruta), path: ruta,
        get: function () { return Promise.resolve(instantanea(ruta)); },
        set: function (data) {
          const e = revisarCuerpo(data); if (e) return e;
          docs.set(ruta, copia(data)); avisar(); return Promise.resolve();
        },
        update: function (data) {
          const e = revisarCuerpo(data); if (e) return e;
          if (!docs.has(ruta)) return Promise.reject({ code: "invalid_argument", message: "El documento no existe" });
          docs.set(ruta, mezclar(docs.get(ruta), copia(data))); avisar(); return Promise.resolve();
        },
        delete: function () { docs.delete(ruta); avisar(); return Promise.resolve(); },
        acquire: function (o) {
          const ahora = Date.now();
          const l = leases.get(ruta);
          if (l && l.hasta > ahora && l.holder !== o.holder) {
            return Promise.resolve({ acquired: false, expiresAt: new Date(l.hasta).toISOString() });
          }
          const hasta = ahora + Math.min(600000, Math.max(1000, o.ttlMs || 30000));
          leases.set(ruta, { holder: o.holder, hasta });
          return Promise.resolve({ acquired: true, version: 1, expiresAt: new Date(hasta).toISOString(), holder: o.holder });
        },
        onSnapshot: function (next) { return suscribir({ ruta, esColeccion: false, next }); },
        collection: function (sub) { return coleccion(ruta + "/" + sub); }
      };
    }

    function coleccion(ruta) {
      const base = consulta(ruta, { filtros: [], orden: null, limite: null });
      return Object.assign({}, base, {
        path: ruta,
        doc: function (id) { return doc(ruta + "/" + (id || "auto" + Math.random().toString(36).slice(2, 10))); },
        add: function (data) { const d = this.doc(); return d.set(data).then(function () { return d; }); }
      });
    }

    return { doc: doc, collection: coleccion };
  }

  return { crear };
})();
