// Vista pura de la pestaña Versiones: ordena, recorta el historial y filtra.
var Versiones = (function () {
  function norm(t) { return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function preparar(docs, buscar) {
    const q = norm(buscar).trim();
    return (docs || []).map(function (d) {
      const v = Array.isArray(d.versiones) ? d.versiones : [];
      return { id: d.id, software: String(d.software || ""), actual: v[0] || null, historial: v.slice(0, 5) };
    }).filter(function (f) {
      if (!q) return true;
      return norm(f.software).indexOf(q) >= 0 || f.historial.some(function (x) { return norm(x.version).indexOf(q) >= 0 || norm(x.nota).indexOf(q) >= 0; });
    }).sort(function (a, b) { return a.software.localeCompare(b.software, "es"); });
  }
  return { preparar };
})();
