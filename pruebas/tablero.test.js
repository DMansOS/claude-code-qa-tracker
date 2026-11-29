// Pruebas de la interfaz del tablero con la base simulada.
const AHORA_T = "2026-11-29T15:00:00Z";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function tarjetaT(numero, proyecto, tipo, estado, extra) {
  const detalles = {
    probar: { donde: "Menú › Vehículos", pasos: ["Abre uno", "Mira Costos"], esperado: "Se ve el precio", version: "1.0" },
    entender: { que_hace: "Hace algo", como_se_usa: "Así", ejemplo: "Ej" },
    evaluar: { pedido: "Lo pedido", hecho: "Lo hecho" },
    desarrollo: { descripcion: "Desc", partes: [{ nombre: "A", hecha: true }, { nombre: "B", hecha: false }], referencia: "wiki" }
  };
  const t = QA.nuevaTarjeta({ numero, proyecto, titulo: "Título " + numero, tipo, detalle: detalles[tipo], quien: "claude", ahora: AHORA_T, estado });
  return Object.assign(t, extra || {});
}
function semillaDe(lista) {
  const s = {};
  lista.forEach((t) => { s["tarjetas/" + t.id] = t; });
  return s;
}
function botonT(raiz, texto) {
  return Array.from(raiz.querySelectorAll("button")).find((b) => b.textContent.trim() === texto);
}

async function conTablero(semilla, opciones, fn, dbOpc) {
  const db = MockDB.crear(semilla, dbOpc);
  const raiz = document.createElement("div");
  raiz.style.display = "none";
  document.body.appendChild(raiz);
  const copiados = [];
  const t = Tablero.iniciar(
    raiz,
    Datos.crear(db, { ahora: () => AHORA_T, esperaMs: 5 }),
    Object.assign({ ahora: () => AHORA_T, copiar: (x) => { copiados.push(x); return Promise.resolve(); } }, opciones)
  );
  try {
    await espera(30);
    await fn({ db, raiz, copiados });
  } finally {
    t.detener();
    raiz.remove();
  }
}

prueba("tablero: una tarjeta por estado → cada sección con su título y contador 1", async () => {
  const lista = tarjetaT(5, "MiApp", "probar", "lista", { lista_en: "2026-11-28T10:00:00Z" });
  const corr = tarjetaT(2, "MiApp", "probar", "para_corregir", { correccion: { motivo: "falla", nota: "x" } });
  const s = semillaDe([tarjetaT(1, "MiApp", "probar", "te_toca"), corr, tarjetaT(3, "MiApp", "desarrollo", "en_curso"), tarjetaT(4, "MiApp", "desarrollo", "por_comenzar"), lista]);
  await conTablero(s, {}, async ({ raiz }) => {
    const nombres = { te_toca: "Te toca a ti", para_corregir: "Para corregir", en_curso: "En curso", por_comenzar: "Por comenzar" };
    Object.keys(nombres).forEach((k) => {
      const sec = raiz.querySelector('[data-seccion="' + k + '"]');
      igual(!!sec && sec.querySelector("h2").textContent.indexOf(nombres[k]) >= 0, true, "título " + k);
      igual(raiz.querySelector('[data-kpi="' + k + '"] .n').textContent, "1", "contador " + k);
    });
    igual(!!raiz.querySelector('[data-seccion="listas"] [data-tarjeta="QA-5"]'), true, "lista en Listas esta semana");
    igual(raiz.textContent.indexOf("SIE7E") >= 0, true, "encabezado");
  });
});

prueba("foco 2: título con HTML se ve como texto y no crea elementos", async () => {
  const t = tarjetaT(1, "X", "probar", "te_toca");
  t.titulo = "<img src=x onerror=alert(1)>";
  await conTablero(semillaDe([t]), {}, async ({ raiz }) => {
    const c = raiz.querySelector('[data-tarjeta="QA-1"]');
    igual(!!c, true, "existe la tarjeta");
    igual(c.textContent.indexOf("<img src=x onerror=alert(1)>") >= 0, true, "texto literal");
    igual(c.querySelectorAll("img").length, 0, "sin img");
  });
});

prueba("foco 3: base vacía → mensaje de vacío", async () => {
  await conTablero({}, {}, async ({ raiz }) => {
    igual(raiz.textContent.indexOf("Aún no hay tarjetas. Pídele a Claude que registre una o usa «+ Nueva tarjeta».") >= 0, true);
  });
});

prueba("foco 3: base sin respuesta → aviso de conexión tras el plazo", async () => {
  await conTablero({}, { plazoCargaMs: 50 }, async ({ raiz }) => {
    igual(raiz.textContent.indexOf("No se pudo conectar") < 0, true, "antes del plazo no avisa");
    await espera(80);
    igual(raiz.textContent.indexOf("No se pudo conectar; lo que ves puede estar desactualizado.") >= 0, true);
  }, { sinRespuesta: true });
});

prueba("foco 4: Falla sin nota no guarda; con nota pasa a Para corregir", async () => {
  await conTablero(semillaDe([tarjetaT(1, "X", "probar", "te_toca")]), {}, async ({ raiz, db }) => {
    botonT(raiz, "✗ Falla").click();
    let c = raiz.querySelector('[data-tarjeta="QA-1"]');
    igual(!!c.querySelector("textarea"), true, "abre el campo de nota");
    botonT(raiz, "Guardar").click();
    await espera(30);
    c = raiz.querySelector('[data-tarjeta="QA-1"]');
    igual(c.textContent.indexOf("Escribe una nota") >= 0, true, "aviso");
    igual(!!raiz.querySelector('[data-seccion="te_toca"] [data-tarjeta="QA-1"]'), true, "sigue en Te toca a ti");
    igual((await db.doc("tarjetas/QA-1").get()).data().estado, "te_toca", "la base no cambió");
    c.querySelector("textarea").value = "no carga el precio";
    botonT(raiz, "Guardar").click();
    await espera(60);
    igual(!!raiz.querySelector('[data-seccion="para_corregir"] [data-tarjeta="QA-1"]'), true, "pasó a Para corregir");
  });
});

prueba("Funciona (sin nota) pasa la tarjeta a Listas esta semana", async () => {
  await conTablero(semillaDe([tarjetaT(1, "X", "probar", "te_toca")]), {}, async ({ raiz }) => {
    botonT(raiz, "✓ Funciona").click();
    await espera(60);
    igual(!!raiz.querySelector('[data-seccion="listas"] [data-tarjeta="QA-1"]'), true);
  });
});

prueba("Copiar frase para Claude llama a copiar con QA.frase y luego dice Copiada", async () => {
  const t = tarjetaT(1, "X", "probar", "te_toca");
  await conTablero(semillaDe([t]), {}, async ({ raiz, copiados }) => {
    botonT(raiz, "Copiar frase para Claude").click();
    await espera(20);
    igual(copiados, [QA.frase(t)]);
    igual(!!botonT(raiz, "Copiada ✓"), true);
  });
});

prueba("filtro por proyecto oculta las tarjetas de otros", async () => {
  const s = semillaDe([tarjetaT(1, "MiApp", "probar", "te_toca"), tarjetaT(2, "Web SIE7E", "probar", "te_toca")]);
  await conTablero(s, {}, async ({ raiz }) => {
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), true, "ambas al inicio");
    const chip = Array.from(raiz.querySelectorAll("[data-proyecto]")).find((e) => e.getAttribute("data-proyecto") === "MiApp");
    chip.click();
    await espera(20);
    igual(!!raiz.querySelector('[data-tarjeta="QA-1"]'), true, "queda la de MiApp");
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), false, "se oculta la otra");
  });
});

prueba("alta manual desde el formulario crea QA-1 en Te toca a ti (probar)", async () => {
  await conTablero({}, {}, async ({ raiz }) => {
    botonT(raiz, "+ Nueva tarjeta").click();
    raiz.querySelector("[name=proyecto]").value = "MiApp";
    raiz.querySelector("[name=titulo]").value = "Probar el filtro";
    raiz.querySelector("[name=pasos]").value = "Abre el menú\nPulsa filtrar";
    botonT(raiz, "Crear tarjeta").click();
    await espera(80);
    const c = raiz.querySelector('[data-seccion="te_toca"] [data-tarjeta="QA-1"]');
    igual(!!c, true, "QA-1 en Te toca a ti");
    igual(c.textContent.indexOf("Probar el filtro") >= 0, true, "título");
  });
});

prueba("modo oscuro: el botón alterna la clase oscuro", async () => {
  await conTablero(semillaDe([tarjetaT(1, "X", "probar", "te_toca")]), {}, async ({ raiz }) => {
    const antes = raiz.classList.contains("oscuro");
    Array.from(raiz.querySelectorAll("button")).find((b) => /Modo (oscuro|claro)/.test(b.textContent)).click();
    igual(raiz.classList.contains("oscuro"), !antes);
    Array.from(raiz.querySelectorAll("button")).find((b) => /Modo (oscuro|claro)/.test(b.textContent)).click();
    igual(raiz.classList.contains("oscuro"), antes);
  });
});

prueba("Comenzar pasa una tarjeta de Por comenzar a En curso", async () => {
  await conTablero(semillaDe([tarjetaT(1, "X", "desarrollo", "por_comenzar")]), {}, async ({ raiz }) => {
    botonT(raiz, "▶ Comenzar").click();
    await espera(60);
    igual(!!raiz.querySelector('[data-seccion="en_curso"] [data-tarjeta="QA-1"]'), true);
  });
});

prueba("Bloquear pide motivo; con motivo muestra la marca y Desbloquear la quita", async () => {
  await conTablero(semillaDe([tarjetaT(1, "X", "desarrollo", "por_comenzar")]), {}, async ({ raiz, db }) => {
    botonT(raiz, "Bloquear").click();
    botonT(raiz, "Guardar").click();
    await espera(30);
    igual(raiz.textContent.indexOf("Escribe una nota") >= 0, true, "pide motivo");
    igual((await db.doc("tarjetas/QA-1").get()).data().bloqueada, null, "sin cambios");
    raiz.querySelector("textarea").value = "espera acceso";
    botonT(raiz, "Guardar").click();
    await espera(60);
    igual(raiz.textContent.indexOf("Bloqueada: espera acceso") >= 0, true, "marca visible");
    botonT(raiz, "Desbloquear").click();
    await espera(60);
    igual(raiz.textContent.indexOf("Bloqueada:") < 0, true, "marca quitada");
    igual((await db.doc("tarjetas/QA-1").get()).data().estado, "por_comenzar", "sigue en su estado");
  });
});

prueba("una tarjeta con origen muestra de qué tarjeta viene", async () => {
  await conTablero(semillaDe([tarjetaT(2, "X", "probar", "te_toca", { origen: "QA-1" })]), {}, async ({ raiz }) => {
    igual(raiz.querySelector('[data-tarjeta="QA-2"]').textContent.indexOf("de QA-1") >= 0, true);
  });
});

// Suscripción que entrega los datos iniciales y luego se queda sorda (equipo suspendido, red caída sin aviso).
function dbSordo(real) {
  return {
    doc: real.doc,
    collection: function (r) {
      const c = real.collection(r);
      return Object.assign({}, c, {
        onSnapshot: function (next, err) {
          let n = 0;
          return c.onSnapshot(function (s) { if (n++ === 0) next(s); }, err);
        }
      });
    }
  };
}
async function conTableroSordo(opciones, fn) {
  const real = MockDB.crear(semillaDe([tarjetaT(1, "MiApp", "probar", "te_toca")]));
  const raiz = document.createElement("div");
  raiz.style.display = "none";
  document.body.appendChild(raiz);
  const t = Tablero.iniciar(raiz, Datos.crear(dbSordo(real), { ahora: () => AHORA_T, esperaMs: 5 }), Object.assign({ ahora: () => AHORA_T }, opciones));
  try {
    await espera(30);
    igual(!!raiz.querySelector('[data-tarjeta="QA-1"]'), true, "carga inicial");
    await real.doc("tarjetas/QA-2").set(tarjetaT(2, "MiApp", "probar", "te_toca"));
    await fn({ raiz });
  } finally { t.detener(); raiz.remove(); }
}

prueba("foco 6: suscripción sorda → la relectura periódica muestra la tarjeta nueva", async () => {
  await conTableroSordo({ refrescoMs: 20 }, async ({ raiz }) => {
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), false, "sin refrescar aún no se ve (suscripción sorda)");
    await espera(80);
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), true, "tras la relectura aparece");
  });
});

prueba("foco 6: suscripción sorda → al volver a la ventana (focus) se actualiza", async () => {
  await conTableroSordo({ refrescoMs: 0 }, async ({ raiz }) => {
    await espera(40);
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), false, "sin avisos no se ve");
    window.dispatchEvent(new Event("focus"));
    await espera(40);
    igual(!!raiz.querySelector('[data-tarjeta="QA-2"]'), true, "tras el foco aparece");
  });
});
