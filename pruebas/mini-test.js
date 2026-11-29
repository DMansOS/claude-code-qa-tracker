// Mini corredor de pruebas para el navegador. Sin librerías.
// Uso: prueba("nombre", () => igual(a, b)); al final, correr().
(function (global) {
  const registro = [];

  function prueba(nombre, fn) {
    registro.push({ nombre, fn });
  }

  function texto(v) {
    const s = JSON.stringify(v);
    return s === undefined ? String(v) : s;
  }

  function igual(a, b, mensaje) {
    const sa = texto(a);
    const sb = texto(b);
    if (sa !== sb) {
      throw new Error((mensaje ? mensaje + ": " : "") + "esperado " + sb + " pero llegó " + sa);
    }
  }

  function lanza(fn, textoEsperado) {
    let error = null;
    try {
      fn();
    } catch (e) {
      error = e;
    }
    if (!error) throw new Error("esperaba un error «" + textoEsperado + "» pero no lanzó nada");
    const msg = error && error.message !== undefined ? error.message : String(error);
    if (msg !== textoEsperado) {
      throw new Error("esperaba el error «" + textoEsperado + "» pero fue «" + msg + "»");
    }
  }

  async function correr() {
    const fallos = [];
    for (const p of registro) {
      try {
        await p.fn();
      } catch (e) {
        fallos.push({ nombre: p.nombre, error: e && e.message ? e.message : String(e) });
      }
    }
    const total = registro.length;
    const res = document.querySelector("#resultado");
    const det = document.querySelector("#detalle");
    if (res) {
      res.textContent = fallos.length === 0
        ? "TODAS OK (" + total + ")"
        : "FALLAN " + fallos.length + " de " + total;
      res.className = fallos.length === 0 ? "ok" : "mal";
    }
    if (det) {
      det.textContent = "";
      for (const f of fallos) {
        const li = document.createElement("li");
        li.textContent = f.nombre + " — " + f.error;
        det.appendChild(li);
      }
    }
  }

  global.prueba = prueba;
  global.igual = igual;
  global.lanza = lanza;
  global.correr = correr;
})(window);

// Prueba de humo del propio corredor.
prueba("humo", () => igual(1, 1));
