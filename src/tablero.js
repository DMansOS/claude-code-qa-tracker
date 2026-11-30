// Interfaz del tablero. Todo texto entra con textContent: nada se interpreta como HTML.
var Tablero = (function () {
  const TIPO_ETIQ = { probar: "Probar", entender: "Entender", evaluar: "Evaluar", desarrollo: "Desarrollo" };
  const TIPO_CLASE = { probar: "prueba", entender: "explica", evaluar: "evalua", desarrollo: "desarrollo" };
  const SECCIONES = {
    te_toca: { n: 1, titulo: "Te toca a ti", sub: "lo más viejo primero", why: "Claude ya terminó y espera que pruebes, entiendas o evalúes. Si no lo haces, el trabajo queda a medias." },
    para_corregir: { n: 2, titulo: "Para corregir", sub: "", why: "Lo que probaste y falló, o que pediste cambiar. Es lo primero que le das a Claude en la próxima sesión." },
    en_curso: { n: 3, titulo: "En curso", sub: "", why: "Lo que Claude está desarrollando, con su avance." },
    por_comenzar: { n: 4, titulo: "Por comenzar", sub: "", why: "Ideas aprobadas, mejoras y desarrollos que todavía no empiezan." }
  };
  const KPIS = [["te_toca", "t", "① Te toca a ti"], ["para_corregir", "f", "② Para corregir"], ["en_curso", "c", "③ En curso"], ["por_comenzar", "p", "④ Por comenzar"]];
  const CAMPOS = {
    probar: [["donde", "Dónde se prueba", "input"], ["pasos", "Pasos (uno por línea)", "textarea"], ["esperado", "Resultado esperado", "textarea"], ["version", "Versión", "input"]],
    entender: [["que_hace", "Qué hace", "textarea"], ["como_se_usa", "Cómo se usa", "textarea"], ["ejemplo", "Ejemplo", "textarea"]],
    evaluar: [["pedido", "Lo que pediste", "textarea"], ["hecho", "Lo que se hizo", "textarea"]],
    desarrollo: [["descripcion", "Descripción", "textarea"], ["partes", "Partes (una por línea)", "textarea"], ["referencia", "Referencia (wiki o plan)", "input"]]
  };
  const LIMITE_POR_COMENZAR = 5;
  const VERSION = "v10";  // = número de versión publicada del artefacto; subirlo en cada publicación

  function h(tag, attrs, hijos) {
    const e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      const v = attrs[k];
      if (v === false || v === null || v === undefined) return;
      if (k === "class") e.className = v;
      else e.setAttribute(k, v === true ? "" : v);
    });
    [].concat(hijos === undefined ? [] : hijos).forEach(function (x) {
      if (x === null || x === undefined || x === false) return;
      e.appendChild(typeof x === "string" || typeof x === "number" ? document.createTextNode(String(x)) : x);
    });
    return e;
  }
  function on(e, ev, fn) { e.addEventListener(ev, fn); return e; }
  function lineas(s) { return String(s || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }

  function iniciar(raiz, datos, opciones) {
    opciones = opciones || {};
    const ahora = opciones.ahora || function () { return new Date().toISOString(); };
    const plazoMs = opciones.plazoCargaMs === undefined ? 10000 : opciones.plazoCargaMs;
    const refrescoMs = opciones.refrescoMs === undefined ? 30000 : opciones.refrescoMs;
    const copiarTexto = opciones.copiar || function (t) {
      return navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject(new Error("sin portapapeles"));
    };

    let pestana = "tarjetas", versiones = null, busquedaV = "", cancelarV = null;
    let tarjetas = null, ultima = null, desdeCache = false, hayError = false, tardio = false;
    let filtroSeccion = null, proyecto = null, masPorComenzar = false, listasAbierto = false, busqueda = "";
    function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
    function textoTarjeta(t) {
      const ev = t.eventos ? Object.keys(t.eventos).map(function (k) { return t.eventos[k] && t.eventos[k].nota; }) : [];
      const hist = Array.isArray(t.historial) ? t.historial.map(function (x) { return x && x.nota; }) : [];
      return norm([t.id, t.titulo, t.proyecto, t.tipo, t.estado, t.origen, JSON.stringify(t.detalle || {}), JSON.stringify(t.correccion || ""), ev.join(" "), hist.join(" ")].join(" "));
    }
    // Marca las palabras buscadas en el texto de las tarjetas ya pintadas (no toca encabezado, chips, buscador ni campos).
    function resaltar() {
      const palabras = norm(busqueda).trim().split(/\s+/).filter(Boolean);
      if (!palabras.length) return;
      const zonas = raiz.querySelectorAll(".cols, .formulario");
      const nodos = [];
      zonas.forEach(function (z) {
        const rec = document.createTreeWalker(z, NodeFilter.SHOW_TEXT, null);
        let n;
        while ((n = rec.nextNode())) {
          const p = n.parentNode;
          if (p && !/^(TEXTAREA|INPUT|SELECT|MARK|SCRIPT|STYLE)$/.test(p.nodeName) && n.nodeValue.trim()) nodos.push(n);
        }
      });
      nodos.forEach(function (n) {
        const txt = n.nodeValue, nt = norm(txt);
        if (nt.length !== txt.length) return;
        const marcas = [];
        palabras.forEach(function (w) {
          let i = nt.indexOf(w);
          while (i !== -1) { marcas.push([i, i + w.length]); i = nt.indexOf(w, i + w.length); }
        });
        if (!marcas.length) return;
        marcas.sort(function (a, b) { return a[0] - b[0]; });
        const uni = [marcas[0].slice()];
        for (let k = 1; k < marcas.length; k++) {
          const u = uni[uni.length - 1];
          if (marcas[k][0] <= u[1]) u[1] = Math.max(u[1], marcas[k][1]); else uni.push(marcas[k].slice());
        }
        const frag = document.createDocumentFragment();
        let pos = 0;
        uni.forEach(function (r) {
          if (r[0] > pos) frag.appendChild(document.createTextNode(txt.slice(pos, r[0])));
          const m = document.createElement("mark"); m.textContent = txt.slice(r[0], r[1]); frag.appendChild(m);
          pos = r[1];
        });
        if (pos < txt.length) frag.appendChild(document.createTextNode(txt.slice(pos)));
        n.parentNode.replaceChild(frag, n);
      });
    }
    function coincide(t) {
      const q = norm(busqueda).trim();
      if (!q) return true;
      const base = textoTarjeta(t);
      return q.split(/\s+/).every(function (w) { return base.indexOf(w) !== -1; });
    }
    const abiertas = new Set(), copiadas = new Set(), errores = {};
    let nota = null;                 // {id, accion, texto, error}
    let form = { abierto: false, tipo: "probar", valores: {}, error: "" };
    let oscuro = leerTema();
    const temporizadores = new Set();
    let cancelar = null, detenido = false;

    function leerTema() {
      let guardado = null;
      try { guardado = localStorage.getItem("qa-tema"); } catch (e) { /* sin almacenamiento */ }
      if (guardado === "oscuro") return true;
      if (guardado === "claro") return false;
      try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { return false; }
    }
    function guardarTema(v) { try { localStorage.setItem("qa-tema", v ? "oscuro" : "claro"); } catch (e) { /* sin almacenamiento */ } }
    function tras(ms, fn) {
      const id = setTimeout(function () { temporizadores.delete(id); if (!detenido) fn(); }, ms);
      temporizadores.add(id);
      return id;
    }

    raiz.classList.add("qa");

    // ---------- acciones ----------
    function ejecutar(t, accion, texto) {
      return datos.aplicar(t.id, accion, { quien: "usuario", nota: texto, motivo: texto, ahora: ahora() })
        .then(function () { delete errores[t.id]; })
        .catch(function (e) { errores[t.id] = e && e.message ? e.message : String(e); })
        .then(render);
    }
    function pulsarBoton(t, b) {
      if (b.pideNota) { nota = { id: t.id, accion: b.accion, texto: "", error: "" }; abiertas.add(t.id); render(); return; }
      ejecutar(t, b.accion, "");
    }
    function guardarNota(t, ta) {
      const texto = (ta.value || "").trim();
      if (!texto) { nota.texto = ""; nota.error = "Escribe una nota"; render(); return; }
      const accion = nota.accion;
      nota = null;
      ejecutar(t, accion, texto);
    }
    function copiar(t) {
      Promise.resolve().then(function () { return copiarTexto(QA.frase(t)); }).then(function () {
        copiadas.add(t.id); delete errores[t.id]; render();
        tras(2000, function () { copiadas.delete(t.id); render(); });
      }).catch(function () { errores[t.id] = "No se pudo copiar"; render(); });
    }
    function alternar(id) { if (abiertas.has(id)) abiertas.delete(id); else abiertas.add(id); render(); }

    // ---------- piezas ----------
    function etiquetaTipo(t) {
      if (t.revisar) return h("span", { class: "tag falla" }, "Revisar datos");
      if (t.estado === "para_corregir" && t.correccion) {
        return t.correccion.motivo === "cambiar" ? h("span", { class: "tag mod" }, "Cambiar") : h("span", { class: "tag falla" }, "Falló");
      }
      return h("span", { class: "tag " + (TIPO_CLASE[t.tipo] || "") }, TIPO_ETIQ[t.tipo] || String(t.tipo));
    }
    function lineaMeta(t) {
      const d = t.detalle || {};
      const partes = [t.proyecto];
      if (t.tipo === "probar" && d.version) partes.push("v" + d.version);
      if (t.origen) partes.push("de " + t.origen);
      partes.push(QA.hace(t.actualizada, ahora()));
      if (t.estado === "para_corregir" && t.correccion) partes.push("tu nota: “" + t.correccion.nota + "”");
      else if (t.tipo === "probar" && d.donde) partes.push(d.donde);
      return partes.filter(Boolean).join(" · ");
    }
    function campo(etiqueta, valor) {
      if (!valor) return null;
      return h("div", { class: "campo" }, [h("strong", {}, etiqueta + ": "), String(valor)]);
    }
    function lista(tag, items) {
      return h(tag, {}, items.map(function (x) { return h("li", {}, x); }));
    }
    function detalleDe(t) {
      const d = t.detalle || {};
      const cont = h("div", { class: "det" });
      if (t.tipo === "probar") {
        cont.appendChild(campo("Dónde", d.donde));
        if (d.pasos && d.pasos.length) cont.appendChild(h("div", { class: "campo" }, [h("strong", {}, "Pasos:"), lista("ol", d.pasos)]));
        cont.appendChild(campo("Resultado esperado", d.esperado));
        cont.appendChild(campo("Versión", d.version));
      } else if (t.tipo === "entender") {
        cont.appendChild(campo("Qué hace", d.que_hace));
        cont.appendChild(campo("Cómo se usa", d.como_se_usa));
        cont.appendChild(campo("Ejemplo", d.ejemplo));
      } else if (t.tipo === "evaluar") {
        cont.appendChild(campo("Lo que pediste", d.pedido));
        cont.appendChild(campo("Lo que se hizo", d.hecho));
      } else if (t.tipo === "desarrollo") {
        cont.appendChild(campo("Descripción", d.descripcion));
        if (d.partes && d.partes.length) {
          cont.appendChild(h("div", { class: "campo" }, [h("strong", {}, "Partes:"),
            lista("ul", d.partes.map(function (p) { return (p.hecha ? "✓ " : "○ ") + p.nombre; }))]));
        }
        cont.appendChild(campo("Referencia", d.referencia));
      }
      const hist = QA.entradas(t);
      cont.appendChild(h("div", { class: "campo" }, [h("strong", {}, "Historial:"),
        lista("ul", hist.map(function (x) {
          return (x.quien || "?") + " · " + QA.hace(x.cuando, ahora()) + " · " + (x.accion || "") + (x.nota ? ": " + x.nota : "");
        }))]));
      return cont;
    }
    function textoVer(t) {
      if (abiertas.has(t.id)) return "Ocultar detalle";
      if (t.estado === "para_corregir") return "Ver historial";
      if (t.tipo === "probar") { const n = ((t.detalle || {}).pasos || []).length; return "Ver pasos (" + n + ")"; }
      if (t.tipo === "entender") return "Ver guía";
      if (t.tipo === "evaluar" || t.tipo === "desarrollo") return "Ver lo que se pidió";
      return "Ver historial";
    }
    function bloque(t, extra) {
      const cuerpo = [h("div", {}, [h("span", { class: "idq" }, t.id), h("span", { class: "t" }, t.titulo)]),
        h("div", { class: "m" }, lineaMeta(t))];
      if (t.bloqueada) cuerpo.push(h("div", { class: "bloq" }, "Bloqueada: " + t.bloqueada.motivo));
      return h("div", { class: "top" }, [h("div", {}, cuerpo), etiquetaTipo(t)].concat(extra || []));
    }
    function areaNota(t) {
      if (!nota || nota.id !== t.id) return null;
      const ta = h("textarea", { "data-foco": "nota-" + t.id, placeholder: nota.accion === "bloquear" ? "¿Qué la bloquea?" : "¿Qué pasó o qué hay que cambiar?", rows: "3" });
      ta.value = nota.texto;
      on(ta, "input", function () { nota.texto = ta.value; });
      return h("div", { class: "notaarea" }, [
        ta,
        nota.error ? h("div", { class: "err", role: "alert" }, nota.error) : null,
        h("div", { class: "acts" }, [
          on(h("button", { type: "button", class: "cp" }, "Guardar"), "click", function () { guardarNota(t, ta); }),
          on(h("button", { type: "button" }, "Cancelar"), "click", function () { nota = null; render(); })
        ])
      ]);
    }
    function botonCopiar(t) {
      return on(h("button", { type: "button", class: "cp" }, copiadas.has(t.id) ? "Copiada ✓" : "Copiar frase para Claude"), "click", function () { copiar(t); });
    }
    function tarjetaCompleta(t) {
      const acts = [on(h("button", { type: "button" }, textoVer(t)), "click", function () { alternar(t.id); })];
      QA.botones(t).forEach(function (b) {
        acts.push(on(h("button", { type: "button", class: b.accion === "falla" || b.accion === "cambiar" ? "no" : "ok" }, b.etiqueta), "click", function () { pulsarBoton(t, b); }));
      });
      acts.push(botonCopiar(t));
      return h("div", { class: "card", "data-tarjeta": t.id }, [
        bloque(t),
        h("div", { class: "acts" }, acts),
        areaNota(t),
        errores[t.id] ? h("div", { class: "err", role: "alert" }, errores[t.id]) : null,
        abiertas.has(t.id) ? detalleDe(t) : null
      ]);
    }
    function filaCompacta(t, derecha, barra) {
      const acts = [on(h("button", { type: "button" }, abiertas.has(t.id) ? "Ocultar detalle" : "Ver detalle"), "click", function () { alternar(t.id); })];
      if (!t.revisar && t.estado === "por_comenzar") {
        acts.push(on(h("button", { type: "button", class: "ok" }, "▶ Comenzar"), "click", function () { ejecutar(t, "comenzar", ""); }));
      }
      if (!t.revisar && (t.estado === "por_comenzar" || t.estado === "en_curso")) {
        if (t.bloqueada) acts.push(on(h("button", { type: "button" }, "Desbloquear"), "click", function () { ejecutar(t, "desbloquear", ""); }));
        else acts.push(on(h("button", { type: "button" }, "Bloquear"), "click", function () { pulsarBoton(t, { accion: "bloquear", pideNota: true }); }));
      }
      return h("div", { class: "fila", "data-tarjeta": t.id }, [
        bloque(t, [derecha ? h("span", { class: "der" }, derecha) : null]),
        barra || null,
        h("div", { class: "acts" }, acts),
        areaNota(t),
        errores[t.id] ? h("div", { class: "err", role: "alert" }, errores[t.id]) : null,
        abiertas.has(t.id) ? detalleDe(t) : null
      ]);
    }
    function seccion(clave, g, hijos, cuenta) {
      const s = SECCIONES[clave];
      return h("section", { "data-seccion": clave }, [
        h("h2", {}, [h("span", {}, [h("span", { class: "num" }, String(s.n)), s.titulo]), h("small", {}, cuenta + (s.sub ? " · " + s.sub : ""))]),
        h("div", { class: "why" }, s.why)
      ].concat(hijos.length ? hijos : [h("div", { class: "vacio" }, "Nada por aquí.")]));
    }

    // ---------- formulario de alta ----------
    function guardarForm(formEl) {
      Array.prototype.forEach.call(formEl.querySelectorAll("[name]"), function (e) { form.valores[e.name] = e.value; });
    }
    function crearTarjeta(formEl) {
      guardarForm(formEl);
      const v = form.valores;
      const d = {};
      (CAMPOS[v.tipo] || []).forEach(function (c) {
        if (c[0] === "pasos") d.pasos = lineas(v.pasos);
        else if (c[0] === "partes") d.partes = lineas(v.partes).map(function (n) { return { nombre: n, hecha: false }; });
        else d[c[0]] = (v[c[0]] || "").trim();
      });
      datos.alta({ proyecto: v.proyecto, titulo: v.titulo, tipo: v.tipo, detalle: d, quien: "usuario", ahora: ahora() })
        .then(function () { form = { abierto: false, tipo: "probar", valores: {}, error: "" }; render(); })
        .catch(function (e) { form.error = e && e.message ? e.message : String(e); render(); });
    }
    function formulario(proyectos) {
      const f = h("div", { class: "formulario" });
      const tipo = form.tipo;
      const dl = h("datalist", { id: "qa-proyectos" }, proyectos.map(function (p) { return h("option", { value: p.nombre }); }));
      function entrada(nombre, etiqueta, clase) {
        const el = clase === "textarea" ? h("textarea", { name: nombre, rows: "2", "data-foco": nombre }) : h("input", { name: nombre, type: "text", "data-foco": nombre });
        if (nombre === "proyecto") el.setAttribute("list", "qa-proyectos");
        el.value = form.valores[nombre] || "";
        return h("label", {}, [h("span", {}, etiqueta), el]);
      }
      const sel = h("select", { name: "tipo", "data-foco": "tipo" }, Object.keys(TIPO_ETIQ).map(function (k) {
        return h("option", { value: k, selected: k === tipo }, TIPO_ETIQ[k]);
      }));
      sel.value = tipo;
      on(sel, "change", function () { guardarForm(f); form.tipo = sel.value; form.valores.tipo = sel.value; render(); });
      f.appendChild(h("h3", {}, "Nueva tarjeta"));
      f.appendChild(dl);
      f.appendChild(entrada("proyecto", "Proyecto", "input"));
      f.appendChild(entrada("titulo", "Título", "input"));
      f.appendChild(h("label", {}, [h("span", {}, "Tipo"), sel]));
      (CAMPOS[tipo] || []).forEach(function (c) { f.appendChild(entrada(c[0], c[1], c[2])); });
      if (form.error) f.appendChild(h("div", { class: "err", role: "alert" }, form.error));
      f.appendChild(h("div", { class: "acts" }, [
        on(h("button", { type: "button", class: "cp" }, "Crear tarjeta"), "click", function () { crearTarjeta(f); }),
        on(h("button", { type: "button" }, "Cancelar"), "click", function () { form = { abierto: false, tipo: "probar", valores: {}, error: "" }; render(); })
      ]));
      on(f, "input", function (ev) { if (ev.target && ev.target.name) form.valores[ev.target.name] = ev.target.value; });
      return f;
    }

    // ---------- pantalla ----------
    function textoGuardado() {
      if (hayError || tardio) return "Sin conexión · datos posiblemente desactualizados";
      if (!ultima) return "Conectando…";
      return "Guardado en tu cuenta de Claude · actualizado " + QA.hace(ultima, ahora()) + (desdeCache ? " · sin conexión" : "") + " · " + VERSION;
    }
    function encabezado() {
      const modo = on(h("button", { type: "button", class: "modo" }, oscuro ? "☀️ Modo claro" : "🌙 Modo oscuro"), "click", function () {
        oscuro = !oscuro; guardarTema(oscuro); render();
      });
      return h("header", {}, [
        h("div", { class: "marca" }, [
          h("h1", {}, ["SIE7E ", h("span", {}, "QA Tracker")]),
          h("div", { class: "sync" }, textoGuardado())
        ]),
        h("div", { class: "botones" }, [
          on(h("button", { type: "button", class: "nueva" }, "+ Nueva tarjeta"), "click", function () { form.abierto = !form.abierto; render(); }),
          modo
        ])
      ]);
    }

    function barraPestanas() {
      return h("div", { class: "tabs" }, [["tarjetas", "Tarjetas"], ["versiones", "Versiones"]].map(function (p) {
        return on(h("button", { type: "button", class: "tab" + (pestana === p[0] ? " on" : ""), "data-pestana": p[0] }, p[1]), "click", function () { pestana = p[0]; render(); });
      }));
    }
    function fechaCorta(iso) {
      const d = new Date(iso);
      return isNaN(d) ? "—" : d.toLocaleDateString("es");
    }
    function vistaVersiones() {
      const caja = h("div", { class: "vlista" });
      const campo = h("input", { type: "search", class: "buscar", "data-foco": "buscarV", placeholder: "Buscar software, versión o nota…", "aria-label": "Buscar versiones", autocomplete: "off" });
      campo.value = busquedaV;
      on(campo, "input", function () { busquedaV = campo.value; render(); });
      on(campo, "keydown", function (ev) { if (ev.key === "Escape" && busquedaV) { busquedaV = ""; render(); } });
      const barra = [campo];
      if (busquedaV.trim()) barra.push(on(h("button", { type: "button", class: "limpiar" }, "Limpiar"), "click", function () { busquedaV = ""; render(); }));
      const buscador = h("div", { class: "buscador", style: "padding-left:0;padding-right:0;padding-top:0;padding-bottom:12px" }, barra);
      caja.appendChild(buscador);
      if (versiones === null) { caja.appendChild(h("div", { class: "vacio" }, "Cargando versiones…")); return caja; }
      if (!versiones.length) { caja.appendChild(h("div", { class: "vacio grande", style: "margin-left:0;margin-right:0" }, "Aún no hay versiones registradas.")); return caja; }
      const filas = Versiones.preparar(versiones, busquedaV);
      if (!filas.length) { caja.appendChild(h("div", { class: "vacio grande", style: "margin-left:0;margin-right:0" }, "Sin resultados")); return caja; }
      filas.forEach(function (f) {
        const a = f.actual;
        const det = h("details", { "data-software": f.id }, [
          h("summary", {}, h("span", { class: "vrow" }, [
            h("span", {}, [f.software, h("b", {}, a ? String(a.version) : "sin versión")]),
            h("span", { class: "rm" }, a ? fechaCorta(a.fecha) : "")
          ]))
        ]);
        const hist = h("div", { class: "vhist" }, f.historial.map(function (x) {
          return h("div", { class: "row" }, [h("span", { class: "rt" }, [h("strong", {}, String(x.version)), x.nota ? " · " + x.nota : ""]), h("span", { class: "rm" }, fechaCorta(x.fecha))]);
        }));
        if (!f.historial.length) hist.appendChild(h("div", { class: "vacio" }, "Sin historial."));
        det.appendChild(hist);
        caja.appendChild(det);
      });
      return caja;
    }

    function render() {
      if (detenido) return;
      const act = document.activeElement;
      const clave = act && raiz.contains(act) && act.getAttribute ? act.getAttribute("data-foco") : null;
      const ini = clave && act.selectionStart !== undefined ? act.selectionStart : null;

      raiz.classList.toggle("oscuro", oscuro);
      const hijos = [encabezado()];
      let proyectos = [];
      hijos.push(barraPestanas());

      if (pestana === "versiones") {
        hijos.push(vistaVersiones());
      } else if (tarjetas === null) {
        hijos.push(tardio || hayError
          ? h("div", { class: "aviso", role: "alert" }, "No se pudo conectar; lo que ves puede estar desactualizado.")
          : h("div", { class: "aviso" }, "Cargando tarjetas…"));
        if (form.abierto) hijos.push(formulario(proyectos));
      } else {
        if (hayError) hijos.push(h("div", { class: "aviso", role: "alert" }, "No se pudo conectar; lo que ves puede estar desactualizado."));
        const todo = QA.agrupar(tarjetas, { ahora: ahora() });
        proyectos = todo.proyectos;
        if (proyecto && !proyectos.some(function (p) { return p.nombre === proyecto; })) proyecto = null;
        const vistas = busqueda.trim() ? tarjetas.filter(coincide) : tarjetas;
        const g = (proyecto || busqueda.trim()) ? QA.agrupar(vistas, proyecto ? { ahora: ahora(), proyecto: proyecto } : { ahora: ahora() }) : todo;

        if (form.abierto) hijos.push(formulario(proyectos));

        if (!tarjetas.length) {
          hijos.push(h("div", { class: "vacio grande" }, "Aún no hay tarjetas. Pídele a Claude que registre una o usa «+ Nueva tarjeta»."));
        } else {
          const total = proyectos.reduce(function (a, p) { return a + p.total; }, 0);
          const chips = [on(h("button", { type: "button", class: "chip" + (proyecto ? "" : " on"), "data-proyecto": "" }, ["Todos", h("i", {}, String(total))]), "click", function () { proyecto = null; render(); })];
          proyectos.forEach(function (p) {
            chips.push(on(h("button", { type: "button", class: "chip" + (proyecto === p.nombre ? " on" : ""), "data-proyecto": p.nombre }, [p.nombre, h("i", {}, String(p.total))]), "click", function () { proyecto = p.nombre; render(); }));
          });
          hijos.push(h("div", { class: "chips" }, chips));
          const campo = h("input", { type: "search", class: "buscar", "data-foco": "buscar", placeholder: "Buscar: QA-12, título, proyecto, pasos, notas…", "aria-label": "Buscar tarjetas", autocomplete: "off" });
          campo.value = busqueda;
          on(campo, "input", function () { busqueda = campo.value; render(); });
          on(campo, "keydown", function (ev) { if (ev.key === "Escape" && busqueda) { busqueda = ""; render(); } });
          const barra = [campo];
          if (busqueda.trim()) {
            const n = vistas.filter(function (t) { return !proyecto || t.proyecto === proyecto; }).length;
            barra.push(h("span", { class: "nres" }, n + (n === 1 ? " resultado" : " resultados")));
            barra.push(on(h("button", { type: "button", class: "limpiar" }, "Limpiar"), "click", function () { busqueda = ""; render(); }));
          }
          hijos.push(h("div", { class: "buscador" }, barra));
          hijos.push(h("div", { class: "kpis" }, KPIS.map(function (k) {
            return on(h("button", { type: "button", class: "kpi " + k[1] + (filtroSeccion === k[0] ? " on" : ""), "data-kpi": k[0], "aria-pressed": filtroSeccion === k[0] ? "true" : "false" },
              [h("div", { class: "n" }, String(g.contadores[k[0]])), h("div", { class: "l" }, k[2])]), "click", function () {
              filtroSeccion = filtroSeccion === k[0] ? null : k[0]; render();
            });
          })));

          const izq = h("div", {}, [
            seccion("te_toca", g, g.te_toca.map(tarjetaCompleta), g.te_toca.length),
            seccion("para_corregir", g, g.para_corregir.map(tarjetaCompleta), g.para_corregir.length)
          ]);
          const enCurso = g.en_curso.map(function (t) {
            const a = QA.avance(t);
            const barra = a ? h("div", { class: "bar2" }, [h("div", { style: "width:" + Math.round(a.hechas * 100 / a.total) + "%" })]) : null;
            return filaCompacta(t, a ? a.hechas + " de " + a.total : "", barra);
          });
          const visibles = masPorComenzar ? g.por_comenzar : g.por_comenzar.slice(0, LIMITE_POR_COMENZAR);
          const porComenzar = visibles.map(function (t) { return filaCompacta(t, ""); });
          const secPorComenzar = seccion("por_comenzar", g, porComenzar, g.por_comenzar.length);
          if (g.por_comenzar.length > LIMITE_POR_COMENZAR) {
            secPorComenzar.appendChild(on(h("button", { type: "button", class: "enlace" }, masPorComenzar ? "Ver menos" : "Ver las " + g.por_comenzar.length + " →"), "click", function () { masPorComenzar = !masPorComenzar; render(); }));
          }
          const listas = h("details", {}, [h("summary", {}, "✓ Listas esta semana (" + g.listas_semana.length + ")")].concat(
            g.listas_semana.map(function (t) {
              return h("div", { class: "row", "data-tarjeta": t.id }, [h("span", { class: "rt" }, t.id + " · " + t.titulo), h("span", { class: "rm" }, t.proyecto + " · " + QA.hace(t.lista_en, ahora()))]);
            })));
          if (listasAbierto) listas.setAttribute("open", "");
          on(listas, "toggle", function () { listasAbierto = listas.open; });
          const der = h("div", {}, [seccion("en_curso", g, enCurso, g.en_curso.length), secPorComenzar, h("section", { "data-seccion": "listas" }, [listas])]);
          if (filtroSeccion) {
            const unica = { te_toca: izq.children[0], para_corregir: izq.children[1], en_curso: der.children[0] }[filtroSeccion];
            if (filtroSeccion === "por_comenzar") {
              const todas = seccion("por_comenzar", g, g.por_comenzar.map(function (t) { return filaCompacta(t, ""); }), g.por_comenzar.length);
              hijos.push(h("div", { class: "cols una" }, [todas]));
            } else hijos.push(h("div", { class: "cols una" }, [unica]));
          } else hijos.push(h("div", { class: "cols" }, [izq, der]));
        }
      }

      raiz.textContent = "";
      hijos.forEach(function (x) { raiz.appendChild(x); });
      resaltar();

      if (clave) {
        const el = raiz.querySelector('[data-foco="' + clave + '"]');
        if (el) { el.focus(); if (ini !== null && el.setSelectionRange && el.type !== "select-one") { try { el.setSelectionRange(ini, ini); } catch (e) { /* no aplica */ } } }
      }
    }

    // ---------- arranque ----------
    function suscribirV() {
      if (typeof datos.escucharVersiones !== "function") return;
      cancelarV = datos.escucharVersiones(function (lista) { versiones = lista; render(); }, function () {
        tras(8000, function () { if (typeof cancelarV === "function") cancelarV(); suscribirV(); });
      });
    }
    function suscribir() {
      cancelar = datos.escuchar(function (lista, meta) {
        tarjetas = lista; ultima = ahora(); hayError = false; tardio = false;
        desdeCache = !!(meta && meta.fromCache);
        render();
      }, function () {
        // La suscripción muere con el error: se abre otra tras una pausa.
        hayError = true; render();
        tras(8000, function () { if (typeof cancelar === "function") cancelar(); suscribir(); });
      });
    }
    // Red de seguridad: si la suscripción en vivo se durmió (equipo suspendido, segundo plano, red caída
    // sin aviso), una lectura directa lo detecta, refresca la pantalla y abre otra suscripción.
    let leyendo = false;
    function refrescar() {
      if (detenido || leyendo || tarjetas === null || typeof datos.leer !== "function") return;
      leyendo = true;
      datos.leer().then(function (lista) {
        leyendo = false;
        if (detenido) return;
        if (JSON.stringify(lista) !== JSON.stringify(tarjetas)) {
          if (typeof cancelar === "function") cancelar();
          tarjetas = lista; ultima = ahora(); hayError = false; desdeCache = false;
          render();
          suscribir();
        }
      }, function () { leyendo = false; /* sin red: se reintenta en el próximo aviso */ });
    }
    function alVolver() { if (typeof document === "undefined" || !document.hidden) refrescar(); }
    function latido() {
      if (detenido) return;
      alVolver();
      tras(refrescoMs, latido);
    }
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    window.addEventListener("online", alVolver);
    if (refrescoMs > 0) tras(refrescoMs, latido);

    suscribir();
    suscribirV();
    if (plazoMs > 0) tras(plazoMs, function () { if (tarjetas === null) { tardio = true; render(); } });
    render();

    return {
      detener: function () {
        detenido = true;
        document.removeEventListener("visibilitychange", alVolver);
        window.removeEventListener("focus", alVolver);
        window.removeEventListener("online", alVolver);
        if (typeof cancelar === "function") cancelar();
        if (typeof cancelarV === "function") cancelarV();
        temporizadores.forEach(clearTimeout);
        temporizadores.clear();
        raiz.textContent = "";
      }
    };
  }

  return { iniciar };
})();
