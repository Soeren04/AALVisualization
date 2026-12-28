// Wo Flammen stehen: Was in einem Würfel von etwa 30 cm gerade brennt, trägt zusammen eine Flamme. Ihre Höhe folgt der Kraft des Feuers ringsum.
// Nachbarn stehen so dicht, dass sie sich überlappen, und der Shader formt alle aus demselben Rauschen. So wird aus ihnen eine Feuerfront.
import { X0, Y0, H0, Z, NX, NH, NY } from './feld.js?v=a04224343d';

const BX = Math.ceil(NX / 3), BH = Math.ceil(NH / 4), BY = Math.ceil(NY / 3), EB = BX * BH, NB = EB * BY, EBENE = NX * NH, TAKT = 0.1;
const wurf = () => Math.random();

// zone: was frei bleibt (zone.js). An ihrem Rand werden Flammen schmaler, damit keine hineinragt.
export function neueFlammen({ feld, zone, decke }) {
  const kraft = new Float32Array(NB), sx = new Float32Array(NB), sy = new Float32Array(NB), sh = new Float32Array(NB), hoch = new Float32Array(NB), flammen = new Map();
  const um = [[1, 0.6], [-1, 0.6], [EB, 0.6], [-EB, 0.6], [1 + EB, 0.35], [1 - EB, 0.35], [-1 + EB, 0.35], [-1 - EB, 0.35], [-BX, 0.5], [-BX + 1, 0.2], [-BX - 1, 0.2], [-BX + EB, 0.2], [-BX - EB, 0.2]];
  let uebrig = 0;
  function takt(meiste, innen) {
    kraft.fill(0); sx.fill(0); sy.fill(0); sh.fill(0);
    for (const i of feld.brennt) {
      const w = feld.flammt(i) * (feld.frei[i] ? 1 : 0.25);
      if (w <= 0.02) continue;
      const o = feld.ort[i], a = o % NX, k = (o / NX | 0) % NH, j = o / EBENE | 0, b = (a / 3 | 0) + (k >> 2) * BX + (j / 3 | 0) * EB;
      kraft[b] += w; sx[b] += w * a; sy[b] += w * j; sh[b] += w * k;
    }
    const wahl = [];
    for (let b = 0; b < NB; b++) {
      if (kraft[b] < 0.7) continue;
      let g = kraft[b];
      for (const [n, f] of um) if (b + n >= 0 && b + n < NB) g += f * kraft[b + n];
      hoch[b] = 0.24 + 2.6 * (1 - Math.exp(-((g / 60) ** 1.35)));
      wahl.push([b, (kraft[b] + 0.5 * g) * (flammen.has(b) ? 1.35 : 1)]);
    }
    // Reicht eine Flamme von unten schon weit herauf, braucht es darüber nicht unbedingt eine eigene.
    for (const w of wahl) { const u = w[0] - BX; if (u >= 0 && kraft[u] >= 0.7 && hoch[u] > 0.95) w[1] *= 0.5; }
    wahl.sort((a, b) => b[1] - a[1]);
    wahl.length = Math.min(wahl.length, meiste);
    for (const p of flammen.values()) p.soll = 0;
    for (const [b] of wahl) {
      const x = X0 + (sx[b] / kraft[b] + 0.5) * Z, y = Y0 + (sy[b] / kraft[b] + 0.5) * Z, h = Math.max(0, H0 + (sh[b] / kraft[b] + 0.5) * Z - 0.12), frei = decke - h;
      const H = innen ? Math.min(hoch[b], Math.max(0.3, frei * 1.04)) : Math.min(hoch[b], frei + 0.35);
      let p = flammen.get(b);
      if (!p) flammen.set(b, p = { b, x, y, h, hoehe: H * 0.5, breite: 0.5, da: 0, keim: wurf() * 40, kraft: 0.4, wuchs: 0.78 + 0.44 * wurf(), takt: 3 + 4 * wurf() });
      Object.assign(p, { soll: 1, zx: x, zy: y, zh: h, zH: H });
    }
  }
  return {
    get liste() { return [...flammen.values()]; }, get zahl() { return flammen.size; },
    alle: (tu) => flammen.forEach(tu),
    leer() { flammen.clear(); uebrig = 0; },
    // aus: Es wird aufgeräumt, neue kommen nicht mehr dazu.
    schritt(dt, meiste, innen, aus = false) {
      if (aus) flammen.forEach((p) => { p.soll = 0; });
      else if ((uebrig += dt) >= TAKT) { uebrig %= TAKT; if (feld.brennt.length || flammen.size) takt(meiste, innen); }
      const f = 1 - Math.exp(-dt * 3.5), g = 1 - Math.exp(-dt * 1.8);
      for (const [b, p] of flammen) {
        const fern = !zone.beiIhr(p.x, p.y);                                   // geht sie nah vorbei, glimmt es dort nur
        p.da = p.soll && fern ? Math.min(1, p.da + dt * 1.7) : p.da - dt * (fern ? 1.3 : 2.6);
        if (p.da <= 0) { flammen.delete(b); continue; }
        p.x += (p.zx - p.x) * f; p.y += (p.zy - p.y) * f; p.h += (p.zh - p.h) * f; p.hoehe += (p.zH - p.hoehe) * g;
        const luft = zone.bei(p.x, p.y);
        if (luft < 0) p.soll = 0;
        p.breite = Math.min(1.15, 0.42 + 0.42 * p.hoehe, 0.24 + 2 * Math.max(0, luft)); p.kraft = Math.min(1, p.hoehe / 1.7);
      }
    },
  };
}
