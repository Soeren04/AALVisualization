// Das Netz als Bild: Eingabe, verdeckte Schichten, Ausgabe. Je stärker ein Neuron anspricht, desto heller leuchtet sein Kreis.
const mische = (a, b, t) => a + (b - a) * t, eng = (x) => Math.min(1, Math.max(0, x));
const farbe = (t) => { const [a, b, u] = t < 0.7 ? [[31, 66, 74], [45, 205, 190], t / 0.7] : [[45, 205, 190], [240, 255, 250], (t - 0.7) / 0.3]; return `rgb(${a.map((x, i) => Math.round(mische(x, b[i], u))).join()})`; };
const prozent = (x) => `${x > 0.99 && x < 1 ? 99 : Math.round(x * 100)} %`;

export function neuesNetzbild(c, ruhig) {
  const g = c.getContext('2d');
  let jetzt = null, alt = null, start = 0, bild = 0;
  // Die Aktivierung läuft einmal von links nach rechts durch.
  const DAUER = 1300, reife = (spalte, spalten, t) => { const u = eng((t * (1 + 0.35) - (spalte / spalten)) / 0.35); return u * u * (3 - 2 * u); };
  function male(zeit) {
    bild = 0;
    const b = c.clientWidth, h = c.clientHeight, dichte = Math.min(3, devicePixelRatio || 1);
    if (!b || !h) return;
    if (c.width !== Math.round(b * dichte) || c.height !== Math.round(h * dichte)) { c.width = Math.round(b * dichte); c.height = Math.round(h * dichte); }
    g.setTransform(dichte, 0, 0, dichte, 0, 0); g.clearRect(0, 0, b, h);
    if (!jetzt) return;
    const t = ruhig.matches ? 1 : eng((zeit - start) / DAUER), schrift = b < 440 ? 13 : 16, rechts = b < 440 ? 84 : 118, unten = schrift * 2.2;
    const n = jetzt.spalten.length + 2, r = Math.min(b / 58, (h - unten) / 24, 12) + 1;
    const x = (i) => r * 1.6 + (i / (n - 1)) * (b - rechts - r * 2.6), y = (k, m) => (h - unten) / 2 + (k - (m - 1) / 2) * Math.min((h - unten - 2 * r) / 7.6, 62);
    const werte = [Array(8).fill(1), ...jetzt.spalten, jetzt.ausgaben.map((a) => a.wert)];
    const w = werte.map((z, i) => z.map((v, k) => mische((i === n - 1 ? 0 : alt?.[i]?.[k] ?? 0) * 0.3, v, reife(i, n, t))));
    w[0].fill(1);
    g.lineCap = 'round';
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < w[i].length; k++) for (let m = 0; m < w[i + 1].length; m++) {
      // Zur Ausgabe zählen die echten Gewichte, sonst die Stärke beider Neuronen.
      const kraft = i === n - 2 ? Math.max(0, jetzt.ausgaben[m].beitrag[k]) * reife(i + 1, n, t) : i ? w[i][k] * w[i + 1][m] : w[1][m] * 0.35;
      g.strokeStyle = kraft > 0.04 ? `rgba(63,224,207,${0.1 + 0.75 * kraft ** 1.5})` : 'rgba(255,255,255,.1)';
      g.lineWidth = 0.7 + 2 * kraft * kraft;
      g.beginPath(); g.moveTo(x(i), y(k, w[i].length)); g.lineTo(x(i + 1), y(m, w[i + 1].length)); g.stroke();
    }
    w.forEach((z, i) => z.forEach((v, k) => {
      const X = x(i), Y = y(k, z.length);
      if (i && v > 0.45) { g.fillStyle = `rgba(63,224,207,${(v - 0.45) * 0.4})`; g.beginPath(); g.arc(X, Y, r * 1.8, 0, 7); g.fill(); }
      g.fillStyle = i ? farbe(v) : `rgb(${jetzt.farben[k].join()})`;
      g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
    }));
    g.textBaseline = 'middle'; g.textAlign = 'left';
    jetzt.ausgaben.forEach((a, k) => {
      const Y = y(k, jetzt.ausgaben.length), da = a.vorn ? reife(n - 1, n, t) : 0;
      g.font = `${a.vorn ? 600 : 400} ${schrift}px Hanken, sans-serif`; g.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * da})`;
      g.fillText(a.name, x(n - 1) + r * 1.7, Y - (a.vorn ? schrift * 0.55 : 0));
      if (a.vorn) { g.globalAlpha = da; g.fillText(prozent(a.wert), x(n - 1) + r * 1.7, Y + schrift * 0.7); g.globalAlpha = 1; }
    });
    g.font = `400 ${schrift}px Hanken, sans-serif`; g.fillStyle = 'rgba(255,255,255,.7)'; g.textBaseline = 'alphabetic';
    g.fillText('Eingabe', 0, h - 4);
    g.textAlign = 'center'; g.fillText('Verdeckte Schichten', x((n - 1) / 2), h - 4);
    g.textAlign = 'right'; g.fillText('Ausgabe', b, h - 4);
    if (t < 1) weiter();
  }
  const weiter = () => { bild ||= requestAnimationFrame(male); };
  new ResizeObserver(weiter).observe(c);
  return {
    zeige(neu) {
      alt = jetzt && [null, ...jetzt.spalten]; jetzt = neu; start = performance.now();
      c.setAttribute('aria-label', `Netz für ${neu.eingabe}: ${neu.ausgaben.map((a) => `${a.name} ${prozent(a.wert)}`).join(', ')}`);
      weiter();
    },
    leere() { jetzt = alt = null; weiter(); },
    get daten() { return jetzt; },
  };
}
