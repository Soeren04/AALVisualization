import { REGEL, aufstellen, hindernisse, rechne, signal, stufe } from './modell.js?v=6dbffac555';

const $ = (s) => document.querySelector(s), svg = $('#bild'), feld = $('#feld'), ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const wohnung = await (await fetch('../daten/wohnung.json')).json();
const X = (x) => (x + 0.3) * 100, Y = (y) => (10.44 - y) * 100; // Meter im Grundriss zu Punkten im Bild
const FARBE = { gut: 'var(--gut)', stabil: 'var(--stabil)', schwach: 'var(--schwach)', weg: 'var(--weg)' };
const WORT = { gut: 'Sehr guter Empfang', stabil: 'Stabiler Empfang', schwach: 'Wacklig, nah an der Grenze', weg: 'Kein Empfang' };
const START = { zigbee: 'knopf_bad', thread: 'wasser_bad' }, AUSFALL = { zigbee: 'radar_bad', thread: 'steckdose_flur' };
const zahl = (n) => String(Math.round(n)).replace('-', '−');

const st = { netz: 'zigbee', lage: 'mit', wahl: 'knopf_bad', liste: [], offen: false, waende: [], ergebnis: new Map(), vorher: null, lauf: 0, extra: 0 };
const geraet = (id) => st.liste.find((g) => g.id === id);
const el = (name, attr = {}, ...kinder) => { const e = document.createElementNS('http://www.w3.org/2000/svg', name); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v); e.append(...kinder); return e; };
const ebene = Object.fromEntries(['netz', 'strecke', 'geraete', 'werte', 'paket'].map((n) => { const g = el('g', { class: 'e-' + n }); svg.append(g); return [n, g]; }));

function lege(netz, lage) {
  st.netz = netz; st.lage = lage; st.extra = 0; st.vorher = null;
  st.liste = aufstellen(wohnung, netz);
  if (lage === 'ohne') for (const g of st.liste) if (g.art === 'station') g.aus = true;
  if (!geraet(st.wahl)) st.wahl = START[netz];
  if (lage === 'ausfall') { rechneNeu(); st.wahl = START[netz]; schalte(AUSFALL[netz], false); } else zeige();
}
function rechneNeu() { st.waende = hindernisse(wohnung, st.offen); st.ergebnis = rechne(st.liste, st.waende); }

// Station aus- oder einschalten und merken, wie der Weg vorher war
function schalte(id, an) {
  const g = geraet(id), alt = st.ergebnis.get(st.wahl); g.aus = !an;
  st.vorher = !an && alt?.weg.includes(id) ? { ...alt, station: g.name } : null;
  zeige();
}

// ---------- Empfang als Farbfläche: stärkstes Signal aller Stationen, die mit der Zentrale verbunden sind
const SKALA = [[-95, [194, 47, 47]], [-85, [217, 90, 30]], [-78, [240, 170, 40]], [-70, [170, 200, 70]], [-60, [40, 160, 120]], [-45, [11, 127, 116]]];
function farbe(d) { for (let i = 1; i < SKALA.length; i++) if (d <= SKALA[i][0]) { const [a, ca] = SKALA[i - 1], [b, cb] = SKALA[i], t = Math.max(0, (d - a) / (b - a)); return ca.map((c, k) => c + (cb[k] - c) * t); } return SKALA.at(-1)[1]; }
const drinnen = [[0, 0, ...wohnung.innenmass], wohnung.balkon];
let feldBald = 0;
function zeichneFeld() {
  cancelAnimationFrame(feldBald);
  feldBald = requestAnimationFrame(() => {
    if (!$('#feldan').checked) return;
    const B = 92, H = 107, klein = new OffscreenCanvas(B, H), c = klein.getContext('2d'), d = c.createImageData(B, H);
    const quellen = st.liste.filter((g) => !g.aus && (g.art === 'zentrale' || (g.art === 'station' && st.ergebnis.get(g.id).weg.length)));
    for (let j = 0; j < H; j++) for (let i = 0; i < B; i++) {
      const p = { x: (i + 0.5) / 10 - 0.3, y: 10.44 - (j + 0.5) / 10 }; let s = -120;
      for (const q of quellen) s = Math.max(s, signal(p, q, st.waende).dbm);
      const k = (j * B + i) * 4; [d.data[k], d.data[k + 1], d.data[k + 2]] = farbe(s); d.data[k + 3] = 255 * Math.max(0.1, Math.min(0.78, (-52 - s) / 34)); // guter Empfang bleibt fast durchsichtig
    }
    c.putImageData(d, 0, 0);
    const g = feld.getContext('2d'); g.clearRect(0, 0, feld.width, feld.height); g.save();
    g.beginPath(); for (const [x0, y0, x1, y1] of drinnen) g.rect(X(x0) * 0.4, Y(y1) * 0.4, (x1 - x0) * 40, (y1 - y0) * 40); g.clip();
    g.imageSmoothingQuality = 'high'; g.drawImage(klein, 0, 0, feld.width, feld.height); g.restore();
  });
}

// ---------- Plan
const ZEICHEN = { zentrale: 'M-9 1 0-8 9 1M-6 0v8H6V0', station: 'M-3-9v5M3-9v5M-6-4H6v3a6 6 0 0 1-12 0zM0 5v5', melder: 'M-6-4H5V4H-6zM8-1.5v3' };
function zeichneGeraete() {
  const vorn = document.activeElement?.dataset?.id;
  ebene.geraete.replaceChildren(...st.liste.map((g) => {
    const r = g.art === 'zentrale' ? 25 : g.art === 'station' ? 20 : 17, e = st.ergebnis.get(g.id), s = stufe(e.schwaechstes);
    const unten = Y(g.y) < 1020, x = X(g.x), halb = g.name.length * 5.2, dx = Math.max(halb - x, 0) || Math.min(920 - halb - x, 0);
    const n = el('g', { class: `g ${g.art}${g.aus ? ' aus' : ''}${g.id === st.wahl ? ' gewaehlt zeigt' : ''}`, transform: `translate(${x} ${Y(g.y)})`, tabindex: 0, role: 'button', 'aria-label': `${g.name}${g.aus ? ', aus' : g.art === 'zentrale' ? '' : ', ' + WORT[s]}`, 'data-id': g.id },
      el('circle', { class: 'ring', r: r + 7 }), el('circle', { class: 'kern', r, ...(g.art === 'melder' ? { style: `fill:${FARBE[s]}` } : {}) }),
      el('path', { class: 'zeichen', d: ZEICHEN[g.art] }), ...(g.aus ? [el('path', { class: 'kreuz', d: 'M-15-15 15 15M15-15-15 15' })] : []),
      el('text', { y: unten ? r + 26 : -r - 13, x: dx }, g.name));
    return n;
  }));
  if (vorn) ebene.geraete.querySelector(`[data-id="${vorn}"]`)?.focus();
  for (const id of st.ergebnis.get(st.wahl)?.weg || []) ebene.geraete.querySelector(`[data-id="${id}"]`)?.classList.add('zeigt');
}
const neben = (s) => (Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) > 1.7 ? 0 : (s.a.x + s.b.x) / 2 > 4.3 ? -105 : 105); // auf kurzen Strecken steht der Wert daneben
const linie = (a, b, klasse, dbm) => el('line', { class: klasse, x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), ...(dbm === undefined ? {} : { style: `stroke:${FARBE[stufe(dbm)]}` }) });
function zeichneWege() {
  const e = st.ergebnis.get(st.wahl), netz = new Map();
  for (const [id, x] of st.ergebnis) if (id !== st.wahl) for (const s of x.abschnitte) netz.set(s.von + s.nach, s);
  ebene.netz.replaceChildren(...[...netz.values()].map((s) => linie(geraet(s.von), geraet(s.nach), 'netz', s.dbm)));
  let teile = e.abschnitte.map((s) => ({ ...s, a: geraet(s.von), b: geraet(s.nach) }));
  if (!teile.length && !geraet(st.wahl).aus && geraet(st.wahl).art !== 'zentrale') { // zeigen, woran es scheitert
    const a = geraet(st.wahl), z = st.liste.filter((g) => g !== a && !g.aus && g.art !== 'melder').map((b) => ({ a, b, ...signal(a, b, st.waende) })).sort((p, q) => q.dbm - p.dbm)[0]; if (z) teile = [z];
  }
  ebene.strecke.replaceChildren(...teile.flatMap((s) => [linie(s.a, s.b, 'strecke-rand'), linie(s.a, s.b, 'strecke ' + stufe(s.dbm), s.dbm)]));
  ebene.werte.replaceChildren(...teile.map((s) => el('g', { class: 'wert', transform: `translate(${(X(s.a.x) + X(s.b.x)) / 2 + neben(s)} ${(Y(s.a.y) + Y(s.b.y)) / 2})` },
    el('rect', { x: -46, y: -16, width: 92, height: 32, rx: 9, style: `stroke:${FARBE[stufe(s.dbm)]}` }), el('text', { style: `fill:${FARBE[stufe(s.dbm)]}` }, `${zahl(s.dbm)} dBm`))));
}

// ---------- Seite rechts
const html = (name, attr = {}, ...kinder) => { const e = Object.assign(document.createElement(name), attr); e.append(...kinder); return e; };
const mitEinheit = (wert, einheit) => [wert, html('small', { textContent: einheit })];
function zeigeWerte() {
  const g = geraet(st.wahl), e = st.ergebnis.get(st.wahl), da = e.weg.length > 0, s = stufe(e.schwaechstes), hops = e.weg.length - 1;
  for (const b of document.querySelectorAll('[data-netz]')) b.setAttribute('aria-pressed', b.dataset.netz === st.netz);
  for (const b of document.querySelectorAll('[data-lage]')) b.setAttribute('aria-pressed', b.dataset.lage === st.lage);
  $('#ausfalltext').textContent = st.netz === 'zigbee' ? 'Das Radar im Bad fällt aus' : 'Die Steckdose im Flur fällt aus';
  $('#name').textContent = g.name;
  $('#weg').replaceChildren(...e.weg.map((id, i) => { const li = html('li', {}, geraet(id).name); if (i < hops) { const p = html('i', { textContent: `${zahl(e.abschnitte[i].dbm)} dBm` }); p.style.color = FARBE[stufe(e.abschnitte[i].dbm)]; li.append(p); } return li; }));
  $('#ms').replaceChildren(...(da ? mitEinheit(String(e.ms), 'ms') : ['–']));
  $('#dbm').replaceChildren(...(Number.isFinite(e.schwaechstes) ? mitEinheit(zahl(e.schwaechstes), 'dBm') : ['–']));
  $('#hops').textContent = da ? hops : '–';
  const u = $('#urteil'), zentrale = g.art === 'zentrale', ziel = da && hops <= 2 && e.schwaechstes > REGEL.stabil;
  u.textContent = zentrale ? 'Hier laufen alle Signale zusammen.' : g.aus ? 'Ausgeschaltet.' : !da ? 'Kein Empfang. Das Signal kommt nicht an.' : ziel ? 'Ziel erreicht: höchstens zwei Hops und besser als −75 dBm.' : hops > 2 ? `${WORT[s]}, aber mehr als zwei Hops.` : 'Ziel verfehlt: Das Signal soll besser als −75 dBm sein.';
  u.style.color = zentrale || g.aus ? '' : FARBE[!da ? 'weg' : ziel ? 'gut' : 'schwach'];
  const v = st.vorher, w = $('#umweg'); w.hidden = !v;
  if (v) w.textContent = da ? `${v.station} ist aus. Das Netz hat einen anderen Weg gefunden: ${e.ms} statt ${v.ms} ms, ${zahl(e.schwaechstes)} statt ${zahl(v.schwaechstes)} dBm.` : `${v.station} ist aus, und es gibt keinen anderen Weg.`;
  const unsicher = e.weg.map(geraet).find((x) => x.art === 'station' && !x.belegt && !x.neu);
  $('#hinweis').textContent = [g.modell, g.art === 'melder' ? 'Batterie' : g.modell && 'Steckdose oder Festanschluss'].filter(Boolean).join(', ') + (g.modell ? '. ' : '') + (unsicher ? `Ob das Gerät „${unsicher.name}“ wirklich weiterleitet, bestätigt der Hersteller nicht.` : '');
  const k = $('#schalter'); k.hidden = g.art !== 'station'; k.textContent = g.aus ? 'Einschalten' : 'Ausschalten';
  $('#senden').disabled = !da;
  $('#liste').replaceChildren(...st.liste.filter((x) => x.art === 'melder').map((x) => {
    const y = st.ergebnis.get(x.id), z = stufe(y.schwaechstes), voll = { gut: 4, stabil: 3, schwach: 1, weg: 0 }[z], balken = html('span', { className: 'balken' }, ...[0, 1, 2, 3].map((i) => { const b = html('s'); if (i < voll) b.style.background = FARBE[z]; return b; }));
    const b = html('button', { onclick: () => waehle(x.id) }, balken, html('span', { textContent: x.name }), html('em', { textContent: `${zahl(y.schwaechstes)} dBm` }), html('em', { textContent: y.weg.length ? `${y.ms} ms` : 'fehlt' }));
    b.setAttribute('aria-pressed', x.id === st.wahl); b.title = WORT[z]; return html('li', {}, b);
  }));
}
function zeige(mitFeld = true) { st.lauf++; ebene.paket.replaceChildren(); $('#senden').textContent = 'Signal senden'; rechneNeu(); zeichneWege(); zeichneGeraete(); zeigeWerte(); if (mitFeld) zeichneFeld(); }
function waehle(id) { if (id !== st.wahl) st.vorher = null; st.wahl = id; zeige(false); }

// ---------- Signal senden, 60-mal langsamer als in Wirklichkeit
async function sende() {
  const e = st.ergebnis.get(st.wahl); if (!e.weg.length) return;
  zeige(false); const lauf = st.lauf, ms = $('#ms'), punkt = el('circle', { class: 'paket', r: 12 }), schritt = () => new Promise(requestAnimationFrame);
  const welle = (g) => { const w = el('circle', { class: 'welle', cx: X(g.x), cy: Y(g.y), r: 18 }); ebene.paket.prepend(w); if (ruhig.matches) { w.remove(); return; } w.animate([{ r: '18px', opacity: 1 }, { r: '78px', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => w.remove(); };
  ebene.paket.append(punkt); $('#senden').textContent = 'Unterwegs …';
  const gesamt = ruhig.matches ? 1 : Math.min(5200, e.ms * 40 + 500), n = e.abschnitte.length, start = performance.now(); let bei = -1;
  for (;;) {
    const t = Math.min(1, (performance.now() - start) / gesamt), i = Math.min(n - 1, Math.floor(t * n)), a = geraet(e.abschnitte[i].von), b = geraet(e.abschnitte[i].nach), u = t * n - i, s = u * u * (3 - 2 * u);
    if (i !== bei) { bei = i; welle(a); }
    punkt.setAttribute('cx', X(a.x) + (X(b.x) - X(a.x)) * s); punkt.setAttribute('cy', Y(a.y) + (Y(b.y) - Y(a.y)) * s);
    ms.replaceChildren(...mitEinheit(String(Math.round(e.ms * t)), 'ms'));
    if (t === 1) break; await schritt(); if (st.lauf !== lauf) return;
  }
  welle(geraet('zentrale')); $('#senden').textContent = 'Noch einmal senden'; setTimeout(() => punkt.remove(), 700);
}

// ---------- Bedienung
let zug = null;
const stelle = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x / 100 - 0.3, 10.44 - p.y / 100]; };
svg.addEventListener('pointerdown', (ev) => { const n = ev.target.closest('.g'); if (!n) return; ev.preventDefault(); const g = geraet(n.dataset.id), [x, y] = stelle(ev); zug = { g, dx: g.x - x, dy: g.y - y, x: ev.clientX, y: ev.clientY, weit: false }; svg.setPointerCapture(ev.pointerId); });
svg.addEventListener('pointermove', (ev) => {
  if (!zug || (!zug.weit && Math.hypot(ev.clientX - zug.x, ev.clientY - zug.y) < 6)) return;
  if (!zug.weit) { zug.weit = true; st.wahl = zug.g.art === 'melder' ? zug.g.id : st.wahl; st.vorher = null; }
  const [x, y] = stelle(ev); zug.g.x = Math.max(0.05, Math.min(8.55, x + zug.dx)); zug.g.y = Math.max(0.05, Math.min(10.3, y + zug.dy)); zeige();
});
const los = () => { if (zug && !zug.weit) waehle(zug.g.id); zug = null; };
svg.addEventListener('pointerup', los); svg.addEventListener('pointercancel', () => { zug = null; });
svg.addEventListener('keydown', (ev) => { const n = ev.target.closest('.g'); if (n && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); waehle(n.dataset.id); } });
$('#netz').addEventListener('click', (ev) => { const n = ev.target.closest('button')?.dataset.netz; if (n) lege(n, st.lage); });
$('#lage').addEventListener('click', (ev) => { const l = ev.target.closest('button')?.dataset.lage; if (l) lege(st.netz, l); });
$('#senden').addEventListener('click', sende);
$('#schalter').addEventListener('click', () => { const g = geraet(st.wahl); schalte(g.id, g.aus); });
$('#feldan').addEventListener('change', (ev) => { feld.classList.toggle('an', ev.target.checked); zeichneFeld(); });
$('#tueren').addEventListener('change', (ev) => { st.offen = ev.target.checked; st.vorher = null; zeige(); });
$('#zurueck').addEventListener('click', () => { st.wahl = START[st.netz]; st.offen = $('#tueren').checked = false; $('#feldan').checked = true; feld.classList.add('an'); lege(st.netz, 'mit'); });
$('#dazu').addEventListener('click', () => {
  if (st.extra >= 3) return; const n = ++st.extra, [x, y] = [[4.9, 3.6], [6.9, 4.1], [3.6, 4.1]][n - 1];
  st.liste.push({ id: 'extra' + n, name: `Neue Steckdose ${n}`, netz: st.netz, art: 'station', neu: true, modell: 'Zum Ausprobieren, nicht in der Geräteliste', x, y, aus: false }); st.vorher = null; zeige();
});
feld.classList.add('an'); lege('zigbee', 'mit');
window.funk = { st, lege, waehle, schalte, sende };
