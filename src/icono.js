// Icono de la app: cubo SIE7E con tilde, turquesa sobre azul. Sin imágenes externas.
var Icono = (function () {
  function dibujar(lado) {
    const L = lado || 256;
    const c = document.createElement("canvas");
    c.width = L; c.height = L;
    const g = c.getContext("2d");
    const s = L / 256;
    g.scale(s, s);

    // Fondo: cuadrado redondeado azul SIE7E.
    const r = 52;
    g.fillStyle = "#0A2540";
    g.beginPath();
    g.moveTo(r, 0); g.lineTo(256 - r, 0); g.quadraticCurveTo(256, 0, 256, r);
    g.lineTo(256, 256 - r); g.quadraticCurveTo(256, 256, 256 - r, 256);
    g.lineTo(r, 256); g.quadraticCurveTo(0, 256, 0, 256 - r);
    g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0);
    g.closePath(); g.fill();

    // Cubo isométrico: tapa clara, caras laterales en dos tonos.
    const cx = 128, top = 40, w = 84, h = 48, alto = 96;
    function cara(puntos, color) {
      g.fillStyle = color; g.beginPath();
      g.moveTo(puntos[0][0], puntos[0][1]);
      for (let i = 1; i < puntos.length; i++) g.lineTo(puntos[i][0], puntos[i][1]);
      g.closePath(); g.fill();
    }
    const A = [cx, top], B = [cx + w, top + h], C = [cx, top + 2 * h], D = [cx - w, top + h];
    cara([A, B, C, D], "#5fe3d6");
    cara([D, C, [C[0], C[1] + alto], [D[0], D[1] + alto]], "#00BFAE");
    cara([C, B, [B[0], B[1] + alto], [C[0], C[1] + alto]], "#008f83");

    // Tilde blanca sobre el frente.
    g.strokeStyle = "#fff"; g.lineWidth = 16; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath();
    g.moveTo(cx - 52, top + h + 58);
    g.lineTo(cx - 14, top + h + 92);
    g.lineTo(cx + 62, top + h + 22);
    g.stroke();

    return c.toDataURL("image/png");
  }
  return { dibujar };
})();
