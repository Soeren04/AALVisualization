// Misst, wie gut das Netz Bilder aus der Webansicht erkennt. Jede Lösung ist bekannt, weil die Messung den Schrank selbst stellt.
import { ladeNetz, PLAETZE } from '../js/ki/netz.js?v=0f1169d342';
const wahl = new URLSearchParams(location.search), SAETZE = Number(wahl.get('saetze') ?? 40), warte = (ms) => new Promise((r) => setTimeout(r, ms));
const rahmen = Object.assign(document.createElement('iframe'), { src: '../index.html#umsehen', width: 800, height: 600 });
document.body.append(rahmen);
for (let i = 0; i < 400 && !rahmen.contentWindow.wohnung; i++) await warte(250);
const f = rahmen.contentWindow, w = f.wohnung, S = 'MOEBEL_Medikamentenschrank', da = (n) => w.szene.getObjectByName(n);
w.renderer.setAnimationLoop(null);
await warte(1500);
let T = f.performance.now(); const laufe = (n) => { for (let i = 0; i < n; i++) { T += 50; w.zeichne(); w.bildschritt(T); } };
laufe(20);
const { neueSchrankkamera, LAGE } = await f.eval(`import('${new URL('../js/ki/kamera.js', location.href)}')`);
const aussen = [...w.geraete.values()].map((g) => g.marke), kam = neueSchrankkamera({ szene: w.szene, renderer: w.renderer, schrank: da(S), ohne: () => [da('GERAET_13_Kamera_Medikamente'), ...aussen] });
const netz = await ladeNetz();
const zufall = ((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; })(Number(wahl.get('saat') ?? 7)), aus = (l) => l[Math.floor(zufall() * l.length)];

// Den ersten beiden Fächern fehlen im Modell die Tabletten, sie sind schon genommen. Für die Messung bekommen sie welche.
const kasten = da(`${S}_Dosierer`), tabl = [1, 2, 3, 4, 5, 6, 7].map((i) => da(`${S}_Dosierer_Tabletten_${i}`));
for (const i of [0, 1]) if (!tabl[i]) { const k = tabl[2].clone(); k.position.z = -0.14 + i * 0.0465; k.traverse((o) => o.layers.set(0)); kasten.add(k); tabl[i] = k; }
const dosen = ['Antidementivum', 'Blutdrucksenker', 'Vitamin_D'].map((n) => da(`DETAIL_Medikamentenschrank_Dose_${n}`));
const klappen = new Set(); w.szene.traverse((o) => { for (const m of [o.material].flat()) if (/Dosierer_Klappen/.test(m?.name)) klappen.add(m); });
// Zwei Deckkräfte im Wechsel: eine feste zum Vergleich und die aus dem Modell
const DECK = [0.25, [...klappen][0].opacity], komma = (x, n = 2) => x.toFixed(n).replace('.', ',');
w.bewegung.stelle(`${S}_Tuer`, 1, true);

const zeilen = [], bilder = [];
export async function eine({ voll, offen, dose, deckkraft, nacht, lage }) {
  if (w.zustand.nacht !== nacht) { w.simulation.frei((nacht ? 23 : 10) * 3600); laufe(20); w.bewegung.stelle(`${S}_Tuer`, 1, true); }
  tabl.forEach((t, i) => { t.visible = voll[i] > 0; t.children.forEach((k, j) => { k.visible = voll[i] >= 3 || j < voll[i]; }); }); // 0 bis 3 Tabletten
  dosen.forEach((d, i) => { d.visible = dose[i]; });
  offen.forEach((o, i) => w.bewegung.stelle(`${S}_Dosierer_Klappe_${i + 1}`, o ? 1 : 0, true));
  for (const m of klappen) m.opacity = deckkraft;
  kam.richte(lage); const ecken = kam.ecken();
  // Die Kamera sitzt nie genau dort, wo sie eingemessen wurde.
  const w_ = (s) => (zufall() + zufall() + zufall() - 1.5) * s;
  kam.richte({ ...lage, ort: lage.ort.map((x) => x + w_(0.003)), ziel: lage.ziel.map((x) => x + w_(0.006)) }, w_(0.016));
  w.buendel.gleicheAb();
  const px = kam.nimmAuf(), r = await netz.frage(px, ecken);
  return { px, r, ecken };
}
const LAGEN = { Tag: LAGE, Nacht: LAGE };
document.querySelector('#summe').textContent = 'misst';
for (const [name, lage] of Object.entries(LAGEN)) for (let n = 0; n < SAETZE; n++) {
  const z = { voll: tabl.map(() => (zufall() < 0.5 ? 0 : zufall() < 0.7 ? 3 : aus([1, 2]))), offen: tabl.map(() => zufall() < 0.5), dose: dosen.map(() => zufall() < 0.75), deckkraft: DECK[n % 2], nacht: name === 'Nacht', lage };
  const { px, r, ecken } = await eine(z);
  if (n < 4) bilder.push({ name, px, ecken });
  PLAETZE.forEach((p, i) => {
    const soll = i < 3 ? (z.dose[i] ? 'ABD'[i] : 'platz_leer') : z.voll[i - 3] ? 'fach_voll' : 'fach_leer', { was, vermutet, sicher } = r.plaetze[p];
    zeilen.push({ lage: name, art: i < 3 ? 'Dose' : z.offen[i - 3] ? 'Fach, Klappe offen' : `Fach, Klappe zu, Deckkraft ${komma(z.deckkraft)}`, soll, was, vermutet, sicher, rest: i > 2 && [1, 2].includes(z.voll[i - 3]) });
  });
  if (n % 5 === 0) await warte(0);
}
const gruppen = {};
for (const z of zeilen) { const g = (gruppen[`${z.lage}: ${z.art}, ${(z.rest ? 'eine oder zwei Tabletten übrig' : z.soll).replace('fach_', '').replace(/^[ABD]$/, 'da')}`] ??= { n: 0, richtig: 0, unklar: 0, falsch: 0, ohneSchwelle: 0 }); g.n++; if (z.was === null) g.unklar++; else if (z.was === z.soll) g.richtig++; else g.falsch++; if (z.vermutet === z.soll) g.ohneSchwelle++; }
for (const [k, g] of Object.entries(gruppen).sort()) document.querySelector('#liste').append(Object.assign(document.createElement('li'), { textContent: `${k}: ${g.n} Fälle, richtig ${g.richtig}, unklar ${g.unklar}, falsch ${g.falsch}, ohne Schwelle richtig ${g.ohneSchwelle}` }));
// Wie sicher ist das Netz sich? Je Gruppe die Verteilung des Werts seiner stärksten Antwort, ob sie stimmt oder nicht.
const zustand = (z) => (z.rest ? 'teilweise' : { platz_leer: 'fehlt', fach_voll: 'voll', fach_leer: 'leer' }[z.soll] ?? 'da'), verteilt = {};
for (const z of zeilen) for (const k of [`${z.lage}: ${z.art}, ${zustand(z)}`, z.art === 'Dose' ? 'Alle Dosen' : 'Alle Fächer']) (verteilt[k] ??= []).push(z.sicher);
const sicherheiten = Object.fromEntries(Object.entries(verteilt).sort().map(([k, l]) => {
  l.sort((a, b) => a - b);
  const bei = (q) => { const i = q * (l.length - 1), u = Math.floor(i); return l[u] + (l[Math.ceil(i)] - l[u]) * (i - u); };
  return [k, { n: l.length, min: l[0], p10: bei(0.1), p50: bei(0.5), p90: bei(0.9), max: l.at(-1), ueber99: l.filter((x) => x > 0.99).length / l.length }];
}));
const tafel = document.createElement('table'), reihe = (l, art) => l.forEach((t, i) => { const r = i ? tafel.lastChild : tafel.appendChild(document.createElement('tr')); r.append(Object.assign(document.createElement(art), { textContent: t, style: `padding: 2px 10px; text-align: ${i ? 'right' : 'left'}` })); });
tafel.append(Object.assign(document.createElement('caption'), { textContent: 'Sicherheit der stärksten Antwort in Prozent' }));
reihe(['Gruppe', 'Anzahl', 'Minimum', '10. Perzentil', '50. Perzentil', '90. Perzentil', 'Maximum', 'Anteil über 99 %'], 'th');
for (const [k, s] of Object.entries(sicherheiten)) reihe([k, s.n, ...[s.min, s.p10, s.p50, s.p90, s.max].map((x) => komma(x * 100, 3)), `${komma(s.ueber99 * 100, 1)} %`], 'td');
document.querySelector('#liste').after(tafel);
for (const { px, ecken } of bilder) {
  const c = Object.assign(document.createElement('canvas'), { width: px.width, height: px.height }), x = c.getContext('2d'); x.putImageData(px, 0, 0);
  x.strokeStyle = '#1fb5a8'; for (const e of Object.values(ecken)) { x.beginPath(); e.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u * px.width, v * px.height)); x.closePath(); x.stroke(); }
  c.style.width = '320px'; document.body.prepend(c);
}
document.querySelector('#summe').textContent = `fertig, ${zeilen.length} Stellen`;
window.messung = { gruppen, sicherheiten, zeilen, eine, kam, netz, w, bilder };
