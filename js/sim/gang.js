// Wie Margarete von einem Ort zum anderen kommt: runde Wege statt Knicke, erst drehen, dann losgehen, sanft anfahren und bremsen.
// Nur Rechnung in der Ebene (x, z wie in der Szene), ohne Figur. Richtung ist der Winkel um die Hochachse, 0 zeigt nach +z.
export const TEMPO = 0.9, EILIG = 1.15; // Meter je Sekunde
const KRAFT = 0.85, WENDE = 1.5, SCHRITT = 0.02; // m/s², höchstens rad/s in der Kurve, Abstand der Stützstellen
export const DREHT = (72 * Math.PI) / 180, DREHKRAFT = 3.2; // auf der Stelle: rad/s und rad/s²
export const vomBlick = (grad) => Math.PI - (grad * Math.PI) / 180; // Blick im Grundriss, 0 zum Balkon, 90 nach rechts
export const winkel = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const richtung = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const weit = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Eine Kurve ohne scharfe Ecke, Ecken sind Bögen. Ergebnis: Stützstellen { x, z, r, v } alle zwei Zentimeter, v ist das erlaubte Tempo.
function kurve(p) {
  const s = [];
  const strecke = (a, b) => { const l = weit(a, b), n = Math.max(1, Math.round(l / SCHRITT)), r = richtung(a, b); for (let i = 0; i <= n; i++) s.push({ x: a[0] + ((b[0] - a[0]) * i) / n, z: a[1] + ((b[1] - a[1]) * i) / n, r, k: 0 }); };
  let von = p[0];
  for (let i = 1; i < p.length; i++) {
    if (i === p.length - 1) { strecke(von, p[i]); break; }
    const a = richtung(p[i - 1], p[i]), b = richtung(p[i], p[i + 1]), w = winkel(b - a);
    if (Math.abs(w) < 0.02) continue;
    const t = Math.tan(Math.abs(w) / 2), d = Math.min(0.75 * t, 0.48 * weit(p[i - 1], p[i]), 0.48 * weit(p[i], p[i + 1])), R = d / t;
    const an = [p[i][0] - Math.sin(a) * d, p[i][1] - Math.cos(a) * d], q = Math.sign(w), n = Math.max(2, Math.round((R * Math.abs(w)) / SCHRITT));
    strecke(von, an);
    const mx = an[0] + Math.cos(a) * R * q, mz = an[1] - Math.sin(a) * R * q; // Mittelpunkt des Bogens
    for (let j = 1; j <= n; j++) { const r = a + (w * j) / n; s.push({ x: mx - Math.cos(r) * R * q, z: mz + Math.sin(r) * R * q, r, k: 1 / R }); }
    von = [s.at(-1).x, s.at(-1).z];
  }
  let l = 0;
  s.forEach((q, i) => { if (i) l += Math.hypot(q.x - s[i - 1].x, q.z - s[i - 1].z); q.s = l; q.v = q.k ? Math.max(0.3, WENDE / q.k) : 9; });
  return s;
}

// punkte: [[x, z], ...] ab dem eigenen Platz. Ecken über 100 Grad werden zum Halt. Ergebnis: Liste von Kurven
export function plane(punkte) {
  const p = punkte.filter((q, i) => !i || weit(punkte[i - 1], q) > 0.03), teile = [];
  if (p.length < 2) return teile;
  let stueck = [p[0]];
  for (let i = 1; i < p.length; i++) {
    stueck.push(p[i]);
    if (i === p.length - 1 || Math.abs(winkel(richtung(p[i], p[i + 1]) - richtung(p[i - 1], p[i]))) > 1.75) { teile.push(kurve(stueck)); stueck = [p[i]]; }
  }
  for (const s of teile) { s.at(-1).v = 0; for (let i = s.length - 2; i >= 0; i--) s[i].v = Math.min(s[i].v, Math.sqrt(s[i + 1].v ** 2 + 2 * KRAFT * (s[i + 1].s - s[i].s))); }
  return teile;
}

// Der Läufer: ort x, z, blick r. Er arbeitet eine Liste ab: { weg } oder { blick }.
export function neuerLaeufer() {
  const l = {
    x: 0, z: 0, r: 0, v: 0, w: 0, liste: [], weg: 0, dreh: 0, // dreh: Drehung in diesem Bild
    get frei() { return !l.liste.length && l.v === 0 && l.w === 0; },
    // Wohin er als Nächstes schaut, für den Kopf
    get voraus() {
      const e = l.liste[0];
      if (!e) return null;
      if (e.blick !== undefined) return e.blick;
      const q = e.weg[Math.min(e.weg.length - 1, (e.i ?? 0) + 28)];
      return q.r;
    },
    stelle(x, z, r = l.r) { Object.assign(l, { x, z, r, v: 0, w: 0, liste: [], weg: 0, dreh: 0, ab: 0 }); },
    // punkte: Ziele [[x, z], ...]. blick: Richtung am Ende oder null. Läuft er schon, geht der neue Weg weich aus dem alten hervor.
    geh(punkte, blick = null) {
      const p = [[l.x, l.z]], voll = [];
      if (l.v > 0.05) { const b = Math.max(0.06, (l.v * l.v) / (2 * KRAFT)); p.push([l.x + Math.sin(l.gang) * b, l.z + Math.cos(l.gang) * b]); }
      for (const s of plane([...p, ...punkte])) voll.push({ weg: s, i: 0, s: 0 });
      l.liste = voll; l.aus = false;
      if (blick !== null) l.liste.push({ blick });
    },
    halt() { l.liste = l.v > 0.05 && l.liste[0]?.weg ? [l.liste[0]] : []; l.aus = true; },
    // hoechstens: Tempo in m/s, 0 heißt stehen bleiben. Ergebnis: bewegt er sich?
    schritt(dt, hoechstens = TEMPO) {
      const r = l.r, geht = l.tu(dt, hoechstens);
      l.dreh = winkel(l.r - r);
      return geht;
    },
    tu(dt, hoechstens) {
      l.weg = 0;
      const e = l.liste[0];
      if (!e) { l.v = Math.max(0, l.v - 3 * KRAFT * dt); l.w *= Math.exp(-dt * 14); if (Math.abs(l.w) < 0.02) l.w = 0; l.r += l.w * dt; l.aus = false; return l.v > 0 || l.w !== 0; }
      if (e.blick !== undefined) {
        const rest = winkel(e.blick - l.r);
        if (hoechstens === 0 && !l.w) return false;
        // Trapez: anfahren, drehen, auslaufen
        const soll = Math.sign(rest) * Math.min(DREHT, Math.sqrt(2 * DREHKRAFT * Math.abs(rest)));
        l.w += Math.max(-DREHKRAFT * 1.4 * dt, Math.min(DREHKRAFT * 1.4 * dt, soll - l.w));
        if (Math.abs(rest) < 0.012 && Math.abs(l.w) < 0.25) { l.r = e.blick; l.w = 0; l.liste.shift(); return true; }
        l.r += l.w * dt;
        return true;
      }
      const s = e.weg, an = s[e.i];
      if (!e.los) {
        // Schaut er weit daneben, dreht er sich zuerst um.
        const w = winkel(s[0].r - l.r);
        if (l.v < 0.05 && Math.abs(w) > 0.6) { l.liste.unshift({ blick: s[0].r }); return true; }
        e.los = true; l.ab = w; l.w = 0;
      }
      const nach = s[Math.min(s.length - 1, e.i + 1)], frei = l.aus ? 0 : Math.min(hoechstens, Math.min(an.v, Math.sqrt(nach.v ** 2 + 2 * KRAFT * Math.max(0, nach.s - e.s))) + 0.02);
      l.v = l.v < frei ? Math.min(frei, l.v + KRAFT * dt) : Math.max(frei, l.v - KRAFT * (l.aus || hoechstens === 0 ? 1.4 : 1.15) * dt);
      if (l.aus && l.v <= 0.001) { l.liste = []; l.aus = false; l.v = 0; return false; }
      const war = e.s;
      e.s += l.v * dt;
      while (e.i < s.length - 1 && s[e.i + 1].s <= e.s) e.i++;
      const a = s[e.i], b = s[Math.min(s.length - 1, e.i + 1)], f = b.s > a.s ? Math.min(1, (e.s - a.s) / (b.s - a.s)) : 0, vorher = l.r;
      l.x = a.x + (b.x - a.x) * f; l.z = a.z + (b.z - a.z) * f;
      l.gang = a.r + winkel(b.r - a.r) * f;
      l.ab *= Math.exp(-3.2 * l.v * dt - 0.6 * dt); // ein kleiner Unterschied zwischen Blick und Weg verliert sich auf den ersten Schritten
      l.r = l.gang - l.ab; l.weg = e.s - war;
      l.w = 0; l.kurve = dt > 0 ? winkel(l.r - vorher) / dt : 0;
      if (e.s >= s.at(-1).s - 0.003) { const z = s.at(-1); Object.assign(l, { x: z.x, z: z.z, v: 0 }); l.liste.shift(); }
      return true;
    },
  };
  return l;
}
