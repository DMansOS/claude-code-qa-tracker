// Reglas de las tarjetas del QA Tracker. Sin DOM ni base de datos.
var QA = (function () {
  const ESTADOS = ["te_toca", "para_corregir", "en_curso", "por_comenzar", "lista"];
  const TIPOS = ["probar", "entender", "evaluar", "desarrollo"];
  const NOMBRES = { te_toca: "Te toca a ti", para_corregir: "Para corregir", en_curso: "En curso", por_comenzar: "Por comenzar", lista: "Lista" };
  const ETIQUETAS = {
    funciona: "✓ Funciona", falla: "✗ Falla", ya_lo_entiendo: "✓ Ya lo entiendo",
    sirve: "✓ Sirve", cambiar: "✎ Hay que cambiarlo"
  };
  const SOLO_TIPO = { funciona: ["probar"], ya_lo_entiendo: ["entender"], sirve: ["evaluar", "desarrollo"] };
  const ACCIONES = ["comenzar", "marcar_parte", "terminar", "funciona", "ya_lo_entiendo", "sirve", "falla", "cambiar", "corregido", "aprobada_en_chat", "bloquear", "desbloquear", "nota"];
  const NOTA_CHAT = "aprobada por el usuario en el chat";

  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  function idDe(n) { return "QA-" + n; }

  // Las entradas nuevas van en `eventos` (mapa, una clave por entrada) para que dos escritores
  // nunca se pisen; `historial` (arreglo) queda solo para leer lo antiguo.
  function claveEvento(e, existentes) {
    const base = "e_" + String(e.cuando).replace(/\D/g, "") + "_" + e.quien + "_" + e.accion;
    let k = base, i = 2;
    while (existentes && k in existentes) k = base + "_" + (i++);
    return k;
  }
  function entradas(t) {
    const viejas = Array.isArray(t.historial) ? t.historial : [];
    const nuevas = t.eventos && typeof t.eventos === "object" ? Object.keys(t.eventos).map(function (k) { return t.eventos[k]; }) : [];
    return viejas.concat(nuevas).map(function (x, i) { return { x: x, i: i }; })
      .sort(function (a, b) { return (Date.parse(a.x.cuando) || 0) - (Date.parse(b.x.cuando) || 0) || a.i - b.i; })
      .map(function (p) { return p.x; });
  }

  function nuevaTarjeta(c) {
    if (!c.proyecto || !String(c.proyecto).trim()) throw new Error("Falta el proyecto");
    if (!c.titulo || !String(c.titulo).trim()) throw new Error("Falta el título");
    if (TIPOS.indexOf(c.tipo) < 0) throw new Error("Tipo desconocido");
    const estado = c.estado || (c.tipo === "desarrollo" ? "por_comenzar" : "te_toca");
    const t = {
      id: idDe(c.numero), numero: c.numero, proyecto: String(c.proyecto).trim(), titulo: String(c.titulo).trim(),
      tipo: c.tipo, estado: estado, bloqueada: null, origen: c.origen || null,
      creada: c.ahora, actualizada: c.ahora, lista_en: null,
      detalle: copia(c.detalle || {}), correccion: null,
      historial: [], eventos: {}
    };
    const alta = { quien: c.quien, cuando: c.ahora, accion: "alta", nota: "" };
    t.eventos[claveEvento(alta)] = alta;
    return t;
  }

  function nopermitido() { return new Error("Acción no permitida en este estado"); }

  function aplicar(tarjeta, accion, o) {
    o = o || {};
    if (ACCIONES.indexOf(accion) < 0) throw new Error("Acción desconocida");
    const quien = o.quien;
    const t = copia(tarjeta);
    const nota = (o.nota || "").trim();
    let notaHist = nota;

    if ((accion in SOLO_TIPO || accion === "falla" || accion === "cambiar") && quien !== "usuario") {
      if (accion in SOLO_TIPO) throw new Error("Solo el usuario puede dar por lista una tarjeta");
      throw nopermitido();
    }
    switch (accion) {
      case "comenzar":
        if (t.estado !== "por_comenzar") throw nopermitido();
        t.estado = "en_curso"; break;
      case "marcar_parte": {
        const partes = t.detalle && t.detalle.partes;
        if (quien !== "claude" || t.estado !== "en_curso" || !partes || !partes[o.parte]) throw nopermitido();
        partes[o.parte].hecha = true; break;
      }
      case "terminar":
        if (quien !== "claude" || (t.estado !== "en_curso" && t.estado !== "por_comenzar")) throw nopermitido();
        t.estado = "te_toca"; break;
      case "funciona": case "ya_lo_entiendo": case "sirve":
        if (t.estado !== "te_toca" || SOLO_TIPO[accion].indexOf(t.tipo) < 0) throw nopermitido();
        t.estado = "lista"; t.lista_en = o.ahora; break;
      case "falla": case "cambiar":
        if (t.estado !== "te_toca") throw nopermitido();
        if (!nota) throw new Error("Escribe una nota");
        t.estado = "para_corregir";
        t.correccion = { motivo: accion === "falla" ? "falla" : "cambiar", nota: nota }; break;
      case "corregido":
        if (quien !== "claude" || t.estado !== "para_corregir") throw nopermitido();
        t.estado = "te_toca"; t.correccion = null; break;
      case "aprobada_en_chat":
        if (quien !== "claude" || (t.estado !== "te_toca" && t.estado !== "para_corregir")) throw nopermitido();
        t.estado = "lista"; t.lista_en = o.ahora; t.correccion = null; notaHist = NOTA_CHAT; break;
      case "bloquear": {
        const motivo = (o.motivo || "").trim();
        if (!motivo) throw new Error("Escribe una nota");
        t.bloqueada = { motivo: motivo, desde: o.ahora }; notaHist = motivo; break;
      }
      case "desbloquear":
        t.bloqueada = null; break;
    }
    t.actualizada = o.ahora;
    const ev = { quien: quien, cuando: o.ahora, accion: accion, nota: notaHist };
    t.eventos = t.eventos && typeof t.eventos === "object" ? t.eventos : {};
    t.eventos[claveEvento(ev, t.eventos)] = ev;
    return t;
  }

  function botones(t) {
    if (t.estado !== "te_toca") return [];
    const mk = (a, pide) => ({ accion: a, etiqueta: ETIQUETAS[a], pideNota: pide });
    if (t.tipo === "probar") return [mk("funciona", false), mk("falla", true)];
    if (t.tipo === "entender") return [mk("ya_lo_entiendo", false)];
    if (t.tipo === "evaluar" || t.tipo === "desarrollo") return [mk("sirve", false), mk("cambiar", true)];
    return [];
  }

  function avance(t) {
    const p = t.tipo === "desarrollo" && t.detalle && t.detalle.partes;
    if (!p || !p.length) return null;
    return { hechas: p.filter(x => x.hecha).length, total: p.length };
  }

  const ms = (iso) => Date.parse(iso);
  function agrupar(tarjetas, o) {
    const ahora = ms(o.ahora);
    const g = { te_toca: [], para_corregir: [], en_curso: [], por_comenzar: [], listas_semana: [] };
    const cuenta = {};
    tarjetas.forEach(function (t) {
      if (t.estado !== "lista") cuenta[t.proyecto] = (cuenta[t.proyecto] || 0) + 1;
      if (o.proyecto && t.proyecto !== o.proyecto) return;
      const valida = ESTADOS.indexOf(t.estado) >= 0 && TIPOS.indexOf(t.tipo) >= 0;
      if (!valida) { g.por_comenzar.push(Object.assign({}, t, { revisar: true })); return; }
      if (t.estado === "lista") {
        const fin = t.lista_en || t.actualizada;
        if (fin && ahora - ms(fin) <= 7 * 86400000) g.listas_semana.push(t);
      } else g[t.estado].push(t);
    });
    const asc = (k) => (a, b) => ms(a[k]) - ms(b[k]);
    g.te_toca.sort(asc("actualizada")); g.para_corregir.sort(asc("actualizada"));
    g.en_curso.sort((a, b) => ms(b.actualizada) - ms(a.actualizada));
    g.por_comenzar.sort(asc("creada"));
    g.listas_semana.sort((a, b) => ms(b.lista_en || b.actualizada) - ms(a.lista_en || a.actualizada));
    g.contadores = { te_toca: g.te_toca.length, para_corregir: g.para_corregir.length, en_curso: g.en_curso.length, por_comenzar: g.por_comenzar.length };
    g.proyectos = Object.keys(cuenta).sort().map(n => ({ nombre: n, total: cuenta[n] }));
    return g;
  }

  function frase(t) {
    const base = t.id + " (" + t.proyecto + ") — " + t.titulo + ". ";
    if (t.estado === "para_corregir" && t.correccion) {
      const m = t.correccion.motivo === "cambiar" ? "Hay que cambiarlo" : "Falla";
      return base + "El usuario marcó «" + m + "»: \"" + t.correccion.nota + "\". Lee la tarjeta en el QA Tracker y corrígela.";
    }
    return base + "Estado: " + (NOMBRES[t.estado] || t.estado) + ". Lee la tarjeta en el QA Tracker y continúa.";
  }

  function siguienteNumero(existentes, contador) {
    const max = existentes.length ? Math.max.apply(null, existentes) : 0;
    return Math.max(contador, max + 1);
  }

  function hace(iso, ahora) {
    const min = Math.floor((ms(ahora) - ms(iso)) / 60000);
    if (min < 1) return "hace un momento";
    if (min < 60) return "hace " + min + " min";
    const h = Math.floor(min / 60);
    if (h < 24) return "hace " + h + " h";
    const d = Math.floor(h / 24);
    return "hace " + d + (d === 1 ? " día" : " días");
  }

  return { ESTADOS, TIPOS, idDe, nuevaTarjeta, aplicar, botones, avance, agrupar, frase, siguienteNumero, hace, entradas, claveEvento };
})();
