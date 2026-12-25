// Das Netz der Schrankerkennung, gerechnet im Browser. Dieselben Schritte wie beim Training: Ausschnitte gerade ziehen, Netz fragen, deuten.
// Austauschen: neues Netz mit 3D/werkzeug/ki_netz.py nach ki/ legen. Hier steht nichts, was nur für dieses eine gilt.
export const DOSEN = ['dose1', 'dose2', 'dose3'], FAECHER = [1, 2, 3, 4, 5, 6, 7].map((i) => `fach${i}`), PLAETZE = [...DOSEN, ...FAECHER];
const istDose = (p) => p.startsWith('dose');

// Wie Image.transform(QUAD, BILINEAR) in Pillow. ecken: oben links, unten links, unten rechts, oben rechts, Anteile 0 bis 1. Ergebnis: zu dunkel, zu hell oder ohne Struktur?
export function ausschnitt({ width: w, height: h, data }, ecken, g, ziel, ab = 0) {
  const [nw, sw, se, ne] = ecken.map(([x, y]) => [x * w, y * h]);
  const a = [0, 1].map((k) => [nw[k], (ne[k] - nw[k]) / g, (sw[k] - nw[k]) / g, (se[k] - sw[k] - ne[k] + nw[k]) / g / g]);
  let summe = 0, quadrat = 0;
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
    const X = x + 0.5, Y = y + 0.5, i = ab + (y * g + x) * 3, [u, v] = a.map((c) => c[0] + c[1] * X + c[2] * Y + c[3] * X * Y);
    if (u < 0 || v < 0 || u >= w || v >= h) { ziel[i] = ziel[i + 1] = ziel[i + 2] = 0; continue; }
    const u0 = Math.floor(u - 0.5), v0 = Math.floor(v - 0.5), du = u - 0.5 - u0, dv = v - 0.5 - v0;
    const l = Math.max(0, u0), r = Math.min(w - 1, u0 + 1), o = Math.max(0, v0), n = Math.min(h - 1, v0 + 1);
    for (let k = 0; k < 3; k++) {
      const oben = data[(o * w + l) * 4 + k] * (1 - du) + data[(o * w + r) * 4 + k] * du, unten = data[(n * w + l) * 4 + k] * (1 - du) + data[(n * w + r) * 4 + k] * du;
      const z = Math.round(oben * (1 - dv) + unten * dv);
      ziel[i + k] = z; summe += z; quadrat += z * z;
    }
  }
  const anzahl = g * g * 3, m = summe / anzahl;
  return m < 6 || m > 252 || Math.sqrt(Math.max(0, quadrat / anzahl - m * m)) < 2;
}

// Aus den Plätzen wird eine Aussage je Dose und Fach.
export function deute(plaetze) {
  const dosen = {}, faecher = {};
  for (const d of 'ABD') {
    const wo = DOSEN.filter((p) => plaetze[p].was === d);
    dosen[d] = wo.length === 1 ? 'da' : !wo.length && DOSEN.every((p) => plaetze[p].was) ? 'weg' : 'unklar';
  }
  for (const f of FAECHER) faecher[f] = { fach_voll: 'voll', fach_leer: 'leer' }[plaetze[f].was] ?? 'unklar';
  return { dosen, faecher };
}
// Die vier Werte, die Home Assistant kennt. heute: 1 (Montag) bis 7
export const bildwert = (faecher, heute) => (FAECHER.slice(heute).some((f) => faecher[f] === 'leer') ? 'falsches Fach leer' : faecher[`fach${heute}`]);

async function hole(name) {
  const a = await fetch(new URL(`../../ki/${name}`, import.meta.url));
  if (!a.ok) throw new Error(`${name}: ${a.status}`);
  return a;
}
let laden = null;
export const ladeNetz = () => (laden ??= baue().catch((e) => { laden = null; throw e; }));
async function baue() {
  const [ort, wasm, info] = await Promise.all([
    import('../../ki/rechner.mjs?v=638ccbace4'),
    hole('rechner.bin').then((a) => new Response(a.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    hole('netz.json').then((a) => a.json()),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = wasm;
  const netz = await ort.InferenceSession.create(new Uint8Array(await (await hole(`netz.bin?${info.stand}`)).arrayBuffer()), { executionProviders: ['wasm'] });
  const g = info.kante, n = info.klassen.length, je = g * g * 3;
  const erlaubt = { dose: ['A', 'B', 'D', 'platz_leer', 'unbrauchbar'], fach: ['fach_voll', 'fach_leer', 'unbrauchbar'] };
  const klassen = Object.fromEntries(Object.entries(erlaubt).map(([k, l]) => [k, l.map((x) => info.klassen.indexOf(x))]));
  // Es rechnet immer nur einer.
  let reihe = Promise.resolve();
  const rechne = (X, ausgaben) => (reihe = reihe.catch(() => {}).then(() => netz.run({ [netz.inputNames[0]]: new ort.Tensor('float32', X, [X.length / je, g, g, 3]) }, ausgaben)));

  return {
    info,
    // px: ImageData, ecken: je Platz vier Punkte
    async frage(px, ecken) {
      const t = performance.now(), X = new Float32Array(PLAETZE.length * je), schlecht = PLAETZE.map((p, i) => ausschnitt(px, ecken[p], g, X, i * je));
      const P = (await rechne(X, ['sicherheit'])).sicherheit.data, plaetze = {};
      PLAETZE.forEach((p, i) => {
        const r = [...P.slice(i * n, i * n + n)], k = klassen[istDose(p) ? 'dose' : 'fach'].reduce((a, b) => (r[b] > r[a] ? b : a));
        const reicht = !schlecht[i] && info.klassen[k] !== 'unbrauchbar' && r[k] >= info.schwelle[istDose(p) ? 'dosen' : 'faecher'];
        plaetze[p] = { was: reicht ? info.klassen[k] : null, vermutet: info.klassen[k], klasse: k, sicher: r[k], alle: r, eingang: X.slice(i * je, i * je + je) };
      });
      return { plaetze, ...deute(plaetze), ms: performance.now() - t };
    },
    // Was die Schichten bei einem Ausschnitt ausgeben: je Schicht die Karten, die am stärksten ansprechen.
    async schichten(eingang, anzahl = 4) {
      const aus = await rechne(eingang, info.schichten);
      return info.schichten.map((s) => {
        const { data, dims: [, c, h, b] } = aus[s], staerke = Array.from({ length: c }, (_, k) => { let hoch = 0, summe = 0; for (let i = k * h * b; i < (k + 1) * h * b; i++) { summe += data[i]; hoch = Math.max(hoch, data[i]); } return { k, hoch, summe }; });
        return { anzahl: c, breite: b, hoehe: h, karten: staerke.sort((x, y) => y.summe - x.summe).slice(0, anzahl).map(({ k, hoch }) => ({ hoch, werte: data.slice(k * h * b, (k + 1) * h * b) })) };
      });
    },
    // Worauf das Netz achtet: Ein graues Feld wandert über den Ausschnitt. Wo die Sicherheit dabei sinkt, kam die Antwort her.
    async waerme(eingang, klasse, felder = 12) {
      const schritt = g / felder, halb = g / 8, mittel = [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < je; i += 3) s += eingang[i]; return s / (g * g); });
      const werte = new Float32Array(felder * felder), stapel = 24, voll = (await rechne(eingang, ['sicherheit'])).sicherheit.data[klasse];
      for (let ab = 0; ab < werte.length; ab += stapel) {
        const m = Math.min(stapel, werte.length - ab), X = new Float32Array(m * je);
        for (let j = 0; j < m; j++) {
          X.set(eingang, j * je);
          const mx = (((ab + j) % felder) + 0.5) * schritt, my = (Math.floor((ab + j) / felder) + 0.5) * schritt;
          for (let y = Math.max(0, Math.round(my - halb)); y < Math.min(g, Math.round(my + halb)); y++) for (let x = Math.max(0, Math.round(mx - halb)); x < Math.min(g, Math.round(mx + halb)); x++) for (let k = 0; k < 3; k++) X[(j * g * g + y * g + x) * 3 + k] = mittel[k];
        }
        const P = (await rechne(X, ['sicherheit'])).sicherheit.data;
        for (let j = 0; j < m; j++) werte[ab + j] = Math.max(0, voll - P[j * n + klasse]);
      }
      return { felder, werte, voll, hoch: Math.max(...werte) };
    },
  };
}
