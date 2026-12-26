// Was die Schrankkamera sieht und wie daraus eine Antwort wird: Die Kamera löst aus, eine Lichtlinie sucht das Bild ab, um jede Stelle schnappt ein Rahmen ein.
// Von der veränderten Stelle läuft Licht durch das Netz bis zur Antwort. Bild, Antworten und die Helligkeit der Neuronen sind echt, nur der Ablauf ist gestreckt.
const eng = (x) => Math.min(1, Math.max(0, x)), weich = (x) => { const t = eng(x); return t * t * (3 - 2 * t); }, mische = (a, b, t) => a + (b - a) * t;
// Rahmen und Schilder im Bild sind hell, das Netz steht auf hellem Grund und leuchtet deshalb satt.
const TUERKIS = [63, 224, 207], GELB = [255, 200, 87], GRAU = [205, 220, 225], TINTE = [14, 42, 48], LICHT = [0, 150, 137], ORANGE = [196, 88, 0];
const rgb = (f, a = 1) => `rgba(${f.join()},${a})`;
// Zeiten in Sekunden: ab dem Auslösen, und ab dem Moment, in dem Licht ins Netz läuft
const SUCHT = [0.12, 0.75], FLIESST = 0.3, SCHICHT = 0.2, ANTWORT = FLIESST + 3 * SCHICHT, ENDE = ANTWORT + 0.3;

// Der Wert des Netzes mit einer Nachkommastelle. Ganz sicher ist es nie, deshalb steht statt 100,0 „über 99,9“ und statt 0,0 „unter 0,1“.
export function prozent(p) {
  const x = (p * 100).toFixed(1);
  return `${x === '100.0' ? 'über 99,9' : x === '0.0' ? 'unter 0,1' : x.replace('.', ',')}\u00a0%`;
}

export function neueSchau(c, ruhig) {
  const g = c.getContext('2d'), foto = document.createElement('canvas');
  let ecken = null, daten = null, los = 0, netzAb = null, vorher = null, bild = 0, melde = null, aus = false;
  const jetztZeit = () => performance.now() / 1000;

  function male() {
    bild = 0;
    const b = c.clientWidth, h = c.clientHeight, dichte = Math.min(3, devicePixelRatio || 1);
    if (!b || !h) return;
    if (c.width !== Math.round(b * dichte) || c.height !== Math.round(h * dichte)) { c.width = Math.round(b * dichte); c.height = Math.round(h * dichte); }
    g.setTransform(dichte, 0, 0, dichte, 0, 0); g.clearRect(0, 0, b, h);
    if (!ecken) return;
    const zeit = jetztZeit(), t = ruhig.matches ? 9 : zeit - los;
    // Sobald die Linie durch ist und das Ergebnis vorliegt, beginnt das Netz.
    if (daten && netzAb === null && t >= SUCHT[1]) netzAb = zeit;
    const n = netzAb === null ? -1 : ruhig.matches ? 9 : zeit - netzAb;
    const klein = b < 440, fh = Math.min(b * (foto.height / foto.width), h * 0.56), fb = fh * (foto.width / foto.height), fx = (b - fb) / 2;

    // ---------- Bild der Kamera ----------
    g.save();
    g.beginPath(); g.roundRect(fx, 0, fb, fh, 14); g.clip();
    g.drawImage(foto, fx, 0, fb, fh);
    const sucht = eng((t - SUCHT[0]) / (SUCHT[1] - SUCHT[0])), wartet = !daten && !aus && t > SUCHT[1];
    // Rechnet das Netz noch, sucht die Linie weiter.
    const linie = wartet ? 0.5 - 0.5 * Math.cos((t - SUCHT[1]) * 3 + Math.PI) : sucht;
    if (sucht < 1 || wartet) {
      const y = linie * fh, v = g.createLinearGradient(0, y - 46, 0, y);
      v.addColorStop(0, rgb(TUERKIS, 0)); v.addColorStop(1, rgb(TUERKIS, 0.42));
      g.fillStyle = v; g.fillRect(fx, y - 46, fb, 46);
      g.fillStyle = '#d8fffa'; g.fillRect(fx, y - 1.5, fb, 3);
    }
    let start = null;
    for (const [p, e] of Object.entries(ecken)) {
      const xs = e.map(([x]) => fx + x * fb), ys = e.map(([, y]) => y * fh), l = Math.max(fx + 3, Math.min(...xs)), r = Math.min(fx + fb - 3, Math.max(...xs)), o = Math.max(3, Math.min(...ys)), u = Math.min(fh - 3, Math.max(...ys)), mx = (l + r) / 2, my = (o + u) / 2;
      const gewaehlt = daten?.wahl === p;
      if (gewaehlt) start = { x: mx, y: u };
      if (!daten) continue;
      const auf = ruhig.matches ? 1 : weich((Math.min(sucht * (SUCHT[1] - SUCHT[0]), 9) + Math.max(0, t - SUCHT[1]) - (my / fh) * (SUCHT[1] - SUCHT[0])) / 0.16);
      if (!auf) continue;
      const { wort, art } = daten.stellen[p], f = art === 'da' ? TUERKIS : art === 'weg' ? GELB : GRAU, k = mische(1.5, 1, auf), hb = ((r - l) / 2) * k, hh = ((u - o) / 2) * k, w = Math.min(hb, hh) * 0.55;
      const blass = n > 0 && !gewaehlt ? mische(1, 0.55, weich(n / 0.3)) : 1;
      g.globalAlpha = auf * blass;
      if (gewaehlt) { g.fillStyle = rgb(f, 0.16); g.fillRect(mx - hb, my - hh, 2 * hb, 2 * hh); }
      g.strokeStyle = rgb(f); g.lineWidth = gewaehlt ? 3.5 : 2; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = mx + sx * hb, y = my + sy * hh; g.moveTo(x - sx * w, y); g.lineTo(x, y); g.lineTo(x, y - sy * w); }
      g.stroke();
      const s = Math.max(8, Math.min(16, fb / 32, (r - l) / 2.25));
      g.font = `600 ${s}px Hanken, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const wb = g.measureText(wort).width + s * 0.7, wy = Math.min(fh - s, my + hh - s * 0.2);
      g.fillStyle = rgb(f); g.beginPath(); g.roundRect(mx - wb / 2, wy - s * 0.68, wb, s * 1.36, s * 0.4); g.fill();
      g.fillStyle = '#0e2a30'; g.fillText(wort, mx, wy + s * 0.05);
      g.globalAlpha = 1;
    }
    if (t < 0.3) { g.fillStyle = `rgba(255,255,255,${0.95 * (1 - t / 0.3) ** 2})`; g.fillRect(fx, 0, fb, fh); }
    g.restore();

    // ---------- Netz ----------
    const wort = Math.min(klein ? 27 : 44, (h - fh) * 0.2), zs = klein ? 16 : 20, yz = h - zs * 0.7, yw = yz - zs * 0.55 - wort * 0.5, zeilen = 3, oben = fh + (h - fh) * 0.14, unten = yw - wort * 0.95, r = Math.min((unten - oben) / 9, klein ? 8 : 12) + 1;
    const y = (i) => mische(oben, unten, i / zeilen), x = (k) => b / 2 + (k - 2) * Math.min(b / 5.4, 104), xw = (k) => b / 2 + (k ? 1 : -1) * Math.min(b / 4.4, 130);
    const an = (i) => weich((n - FLIESST - i * SCHICHT) / 0.22), alt = 1 - weich(n < 0 ? t / 0.4 : 1);
    const wert = (i, k) => (daten && n > 0 ? daten.schichten[i][k] * an(i) : 0) || (vorher?.[i][k] ?? 0) * alt;
    const strich = (x0, y0, x1, y1, kraft, f, lauf) => {
      g.strokeStyle = kraft > 0.03 ? rgb(f, 0.18 + 0.75 * kraft) : rgb(TINTE, 0.13); g.lineWidth = 1 + 3 * kraft;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      if (lauf > 0 && lauf < 1 && kraft > 0.08) punkt(mische(x0, x1, lauf), mische(y0, y1, lauf), 2.2 + 2 * kraft);
    };
    const punkt = (X, Y, R) => { g.fillStyle = rgb(LICHT, 0.35); g.beginPath(); g.arc(X, Y, R * 2.3, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); };
    const sieger = daten?.antwort.vorn ?? -1, leuchtet = weich((n - ANTWORT) / 0.25), fw = daten?.antwort.art === 'weg' ? ORANGE : LICHT;
    if (start) for (let k = 0; k < 5; k++) {
      const da = weich(n / 0.2);
      g.strokeStyle = rgb(LICHT, 0.55 * da); g.lineWidth = 1.75;
      const m = (start.y + y(0)) / 2;
      g.beginPath(); g.moveTo(start.x, start.y); g.bezierCurveTo(start.x, m, x(k), m, x(k), y(0)); g.stroke();
      for (let j = 0; j < 3; j++) {
        const s = n / FLIESST - j * 0.2; if (s <= 0 || s >= 1) continue;
        const q = 1 - s, bz = (a, b1, c1, d) => q * q * q * a + 3 * q * q * s * b1 + 3 * q * s * s * c1 + s * s * s * d;
        punkt(bz(start.x, start.x, x(k), x(k)), bz(start.y, m, m, y(0)), 3);
      }
    }
    for (let i = 0; i < zeilen - 1; i++) for (let k = 0; k < 5; k++) for (let m = 0; m < 5; m++) strich(x(k), y(i), x(m), y(i + 1), wert(i, k) * wert(i + 1, m), LICHT, (n - FLIESST - i * SCHICHT) / SCHICHT);
    for (let k = 0; k < 5; k++) for (let a = 0; a < 2; a++) strich(x(k), y(2), xw(a), yw - wort * 0.75, a === sieger ? Math.max(0, daten.antwort.beitrag[k]) * leuchtet : 0, fw, a === sieger ? (n - FLIESST - 2 * SCHICHT) / SCHICHT : 0);
    for (let i = 0; i < zeilen; i++) for (let k = 0; k < 5; k++) {
      const v = wert(i, k), X = x(k), Y = y(i);
      if (v > 0.2) { const R = r * (1.6 + v * 1.3), s = g.createRadialGradient(X, Y, r * 0.8, X, Y, R); s.addColorStop(0, rgb(LICHT, 0.55 * v)); s.addColorStop(1, rgb(LICHT, 0)); g.fillStyle = s; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); }
      // Aus: blass wie der Grund. An: satt, die stärksten mit hellem Kern
      g.fillStyle = rgb([226, 238, 242].map((q, j) => Math.round(mische(q, LICHT[j], eng(v / 0.75))))); g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
      g.strokeStyle = v > 0.2 ? rgb(LICHT) : rgb(TINTE, 0.25); g.lineWidth = 1.5; g.stroke();
      if (v > 0.6) { g.fillStyle = `rgba(255,255,255,${(v - 0.6) * 2.2})`; g.beginPath(); g.arc(X, Y, r * 0.45, 0, 7); g.fill(); }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    (daten?.antwort.worte ?? []).forEach((w, a) => {
      const da = a === sieger ? leuchtet : 0, s = wort * (0.72 + 0.28 * da);
      g.font = `600 ${s}px Hanken, sans-serif`;
      g.shadowColor = `rgba(255,255,255,${da})`; g.shadowBlur = 22 * da * dichte;
      g.fillStyle = da ? rgb(fw, 0.3 + 0.7 * da) : rgb(TINTE, 0.32);
      g.fillText(w, xw(a), yw); g.shadowBlur = 0;
      // Jede Antwort bekommt ihre Zahl, auch wenn keine davon reicht. Der Rest auf 100 gehört den Klassen, die hier nicht stehen.
      if (leuchtet) { g.font = `${da ? 600 : 400} ${zs}px Hanken, sans-serif`; g.fillStyle = rgb(TINTE, 0.85 * leuchtet); g.fillText(prozent(daten.antwort.sicherheiten[a]), xw(a), yz); }
    });
    if (n >= ANTWORT && melde) { const m = melde; melde = null; m(); }
    if (t < SUCHT[1] || (!daten && !aus) || (daten && n < ENDE)) weiter();
  }
  const weiter = () => { if (ecken) bild ||= requestAnimationFrame(male); };
  new ResizeObserver(weiter).observe(c);
  return {
    // Die Kamera löst aus.
    nimm(px, neu) {
      foto.width = px.width; foto.height = px.height; foto.getContext('2d').putImageData(px, 0, 0);
      vorher = daten?.schichten ?? null; ecken = neu; daten = null; netzAb = null; melde = null; aus = false; los = jetztZeit();
      weiter();
    },
    // Das Ergebnis zu diesem Bild. fertig: sobald die Antwort leuchtet
    zeige(neu, fertig) {
      daten = neu; melde = fertig;
      c.setAttribute('aria-label', `Bild der Schrankkamera. ${Object.values(neu.stellen).map((s) => `${s.name}: ${s.wort}`).join(', ')}. ${neu.stellen[neu.wahl].name}: ${neu.antwort.worte.map((w, i) => `${w} ${prozent(neu.antwort.sicherheiten[i])}`).join(', ')}`);
      if (document.hidden && melde) { melde(); melde = null; }
      weiter();
    },
    // Es kommt kein Ergebnis mehr.
    ende() { aus = true; weiter(); },
    leere() { ecken = daten = vorher = melde = null; g.clearRect(0, 0, c.width, c.height); },
    get daten() { return daten; }, get ecken() { return ecken; },
  };
}
