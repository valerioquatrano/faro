// Motore del Faro: l'unico posto dove si decide se il faro regge. Usato dal gioco e da prova-motore.js (node).
(function (radice) {
  const G = 70, SUOLO = 620, CX = 640;
  const xy = (k, r) => ({ x: CX + k * G, y: SUOLO - r * G });
  const MAXL = G * 3.2; // asta più lunga permessa
  // alt = riga gialla (piani), aste e pietre a disposizione, pericolo e forza
  const LIVELLI = [
    { alt: 3, aste: 16, pietre: 0, tipo: 'onde', f: 500 },
    { alt: 4, aste: 20, pietre: 0, tipo: 'onde', f: 600 },
    { alt: 4, aste: 17, pietre: 0, tipo: 'onde', f: 800 },
    { alt: 4, aste: 20, pietre: 0, tipo: 'vento', f: 1200 },
    { alt: 5, aste: 24, pietre: 0, tipo: 'vento', f: 1200 },
    { alt: 5, aste: 21, pietre: 0, tipo: 'vento', f: 1300 },
    { alt: 4, aste: 20, pietre: 2, tipo: 'terremoto', f: 600 },
    { alt: 5, aste: 24, pietre: 2, tipo: 'terremoto', f: 600 },
    { alt: 5, aste: 21, pietre: 2, tipo: 'terremoto', f: 600 },
    { alt: 5, aste: 24, pietre: 2, tipo: 'kraken', f: 1400 }
  ];
  const DT = 1 / 360, ITER = 14, GRAV = 1000, DURATA = 10;

  // nodi: {k,r}; aste: [[i,j]]; pietre: [indice nodo]
  function crea(nodi, aste, pietre, liv) {
    const L = LIVELLI[liv];
    const N = nodi.map(n => { const p = xy(n.k, n.r); return { x: p.x, y: p.y, px: p.x, py: p.y, x0: p.x, y0: p.y, m: 0.4 }; });
    const A = aste.map(([i, j]) => {
      const d = Math.hypot(N[i].x - N[j].x, N[i].y - N[j].y);
      N[i].m += d / G * 0.5; N[j].m += d / G * 0.5;
      return { i, j, d, sforzo: 0 };
    });
    const usati = new Set(); A.forEach(a => { usati.add(a.i); usati.add(a.j); });
    const cima = Math.max(0, ...[...usati].map(i => nodi[i].r));
    const lampade = [...usati].filter(i => nodi[i].r === cima);
    lampade.forEach(i => { N[i].m += 1.5 / lampade.length; });
    pietre.forEach(i => { N[i].m += 7; N[i].pietra = (N[i].pietra || 0) + 1; });
    return { N, A, L, liv, t: 0, usati: [...usati], lampade, cima, suolo: 0, nodi };
  }

  // spinta del pericolo su un nodo (accelerazione x = forza / massa)
  function spinta(S, n) {
    const { tipo, f } = S.L, t = S.t, h = (SUOLO - n.y) / G;
    const su = Math.min(1, t / 1.2);
    if (tipo === 'onde') return h < 2.6 ? su * f * Math.max(0, Math.sin(t * 2.6)) * 1.2 / n.m : 0;
    if (tipo === 'vento') return su * f * (0.7 + 0.3 * Math.sin(t * 2.1)) * 0.55 / n.m;
    if (tipo === 'kraken') {
      const presa = Math.abs(h - 2) < 1.1 ? f * Math.sin(t * 2.2) * 1.3 / n.m : 0;
      return su * (presa + f * Math.sin(t * 1.3) * 0.2 / n.m);
    }
    return 0;
  }

  function passo(S) {
    const { N, A, L } = S; S.t += DT;
    let suoloNuovo = 0;
    if (L.tipo === 'terremoto') suoloNuovo = Math.min(1, S.t / 1.2) * (L.f / 20) * Math.sin(S.t * 4.5);
    const scossa = suoloNuovo - S.suolo; S.suolo = suoloNuovo;
    for (const n of N) {
      const vx = (n.x - n.px) * 0.999, vy = (n.y - n.py) * 0.999;
      n.px = n.x; n.py = n.y;
      n.x += vx + spinta(S, n) * DT * DT; n.y += vy + GRAV * DT * DT;
    }
    for (let it = 0; it < ITER; it++) {
      for (let s = 0; s < A.length; s++) {
        const a = A[it % 2 ? A.length - 1 - s : s], p = N[a.i], q = N[a.j];
        let dx = q.x - p.x, dy = q.y - p.y; const d = Math.hypot(dx, dy) || 1e-6;
        const c = (d - a.d) / d, wp = 1 / p.m, wq = 1 / q.m, w = wp + wq;
        dx *= c; dy *= c;
        p.x += dx * wp / w; p.y += dy * wp / w; q.x -= dx * wq / w; q.y -= dy * wq / w;
      }
      for (const n of N) if (n.y > SUOLO) n.y = SUOLO;
    }
    // lo scoglio trattiene i piedi che lo toccano (attrito) e li porta con sé nel terremoto
    for (const n of N) if (n.y >= SUOLO - 0.05) { n.x = n.px + scossa; n.py = n.y; }
  }

  // il faro regge finché la lampada non scende più di mezzo piano
  function caduto(S) { return S.lampade.some(i => S.N[i].y - S.N[i].y0 > G * 0.55); }

  function prova(nodi, aste, pietre, liv) {
    const S = crea(nodi, aste, pietre, liv);
    let quando = null;
    while (S.t < DURATA) { passo(S); if (caduto(S)) { quando = S.t; break; } }
    const alto = S.cima >= S.L.alt;
    return { regge: quando === null && alto, caduto: quando !== null, quando, alto, S };
  }

  radice.Faro = { G, SUOLO, CX, MAXL, LIVELLI, DT, DURATA, xy, crea, passo, caduto, prova };
  if (typeof module !== 'undefined') module.exports = radice.Faro;
})(typeof window !== 'undefined' ? window : globalThis);
