// Der Medikamentenschrank zum Anfassen: Tabletten und Dosen herausnehmen, Tür zu, und das Netz sagt, was es auf dem Kamerabild erkennt.
import * as THREE from 'three';
import { bildwert, DOSEN, FAECHER, ladeNetz, PLAETZE } from './netz.js?v=638ccbace4';
import { BREITE, HOEHE, neueSchrankkamera } from './kamera.js?v=638ccbace4';

const S = 'MOEBEL_Medikamentenschrank', TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], DOSE = ['A', 'B', 'D'];
const KLASSE = { platz_leer: 'Platz leer', fach_voll: 'Fach voll', fach_leer: 'Fach leer', unbrauchbar: 'unbrauchbar' };
const prozent = (x) => `${x > 0.99 && x < 1 ? 99 : Math.round(x * 100)} %`;
const neu = (art, was = {}, ...kinder) => { const e = Object.assign(document.createElement(art), was); e.append(...kinder); return e; };

// api: szene, renderer, bewegung, buendel, zeichne, geraete, simulation(), ruhig, fahreHin(phase), fahreWeg(), sage
export function neuerSchrank(api) {
  const { szene, bewegung } = api, da = (n) => szene.getObjectByName(n), schrank = da(S), kasten = da(`${S}_Dosierer`), feld = document.querySelector('#ki'), knopf = document.querySelector('#ki-zu');
  const dosen = ['Antidementivum', 'Blutdrucksenker', 'Vitamin_D'].map((n) => da(`DETAIL_Medikamentenschrank_Dose_${n}`));
  const tabletten = Array.from({ length: 7 }, (_, i) => da(`${S}_Dosierer_Tabletten_${i + 1}`));
  // Anderes Modell ohne diese Teile: Der Schrank bleibt, wie er war.
  if (!schrank || !kasten || !tabletten[2] || dosen.some((d) => !d)) return null;
  for (const i of [0, 1]) {
    if (tabletten[i]) continue;
    const k = tabletten[i] = tabletten[2].clone();
    k.position.z -= (2 - i) * 0.0465;
    k.traverse((o) => { o.layers.set(0); o.raycast = () => {}; });
    k.visible = false;
    kasten.add(k);
  }
  const kamera = neueSchrankkamera({ szene, renderer: api.renderer, schrank, ohne: () => [da('GERAET_13_Kamera_Medikamente'), api.simulation().figur.gruppe, ...[...api.geraete.values()].map((g) => g.marke)] });
  const dinge = [...dosen, ...tabletten].map((o, i) => ({ o, i, tag: i - 3, dose: i < 3, da: true, t: 1, p: o.position.clone(), s: o.scale.clone() }));
  let phase = null, heute = 0, ergebnis = null, lauf = 0;

  // ---------- Herausnehmen und zurücklegen ----------
  function stelle(d) {
    const weg = 1 - d.t, w = weg * weg * (3 - 2 * weg);
    d.o.visible = d.t > 0;
    d.o.position.copy(d.p); d.o.position.x -= w * 0.16; d.o.position.y += w * 0.1;
    d.o.scale.copy(d.s).multiplyScalar(1 - 0.85 * Math.max(0, w - 0.4) / 0.6);
  }
  const klappe = (d, auf, sofort) => bewegung.stelle(`${S}_Dosierer_Klappe_${d.tag + 1}`, auf ? 1 : 0, sofort);
  const _k = new THREE.Box3(), _p = new THREE.Vector3();
  function trifft(strahl) {
    let nah = null, weit = Infinity;
    for (const d of dinge) {
      const [x, y, a, b, unten, oben] = d.dose ? [[0.08, -0.062, -0.195][d.i], 0.044, 0.055, 0.045, 0.17, 0.275] : [0.0695 - d.tag * 0.0465, 0.136, 0.0232, 0.05, 0.015, 0.055];
      _k.makeEmpty().expandByPoint(kamera.inWelt(x - a, y - b, unten)).expandByPoint(kamera.inWelt(x + a, y + b, oben));
      if (!strahl.intersectBox(_k, _p)) continue;
      const s = _p.distanceTo(strahl.origin);
      if (s < weit) { weit = s; nah = d; }
    }
    return nah;
  }
  const text = (d) => (d.dose ? `Dose ${DOSE[d.i]} ${d.da ? 'herausnehmen' : 'zurückstellen'}` : `${TAGE[d.tag]} ${d.da ? 'herausnehmen' : 'zurücklegen'}`);
  function tippe(d) {
    if (phase !== 'offen' || !d) return;
    d.da = !d.da;
    if (!d.dose) klappe(d, !d.da);
    d.warte = d.dose || d.da ? 0 : 0.35; // erst geht die Klappe auf
    api.zeichne();
  }

  // ---------- Ablauf ----------
  function oeffne() {
    if (phase === 'offen') return;
    const sim = api.simulation(), l = sim.logik;
    if (!phase) {
      heute = (l.s.wochentag + Math.floor(l.s.zeit / 86400)) % 7;
      for (const d of dinge) { d.da = d.dose || d.tag > heute || (d.tag === heute && l.s.fach === 'voll'); d.t = d.da ? 1 : 0; d.warte = 0; stelle(d); }
    }
    phase = 'offen'; lauf++; ergebnis = null;
    sim.halteSchrank(true);
    l.schrankAuf();
    bewegung.stelle(`${S}_Tuer`, 1);
    feld.hidden = true; knopf.hidden = false;
    document.body.classList.add('schrank');
    api.fahreHin('offen');
    api.sage(['Klick auf Tabletten oder Dosen, um sie herauszunehmen.', 'Tipp auf Tabletten oder Dosen, um sie herauszunehmen.'], true);
    ladeNetz().catch(() => {}); // Den Fehler zeigt das Schließen.
  }
  async function schliesse() {
    if (phase !== 'offen') return;
    phase = 'bild';
    const nr = ++lauf, l = api.simulation().logik;
    for (const d of dinge) { d.t = d.da ? 1 : 0; d.warte = 0; stelle(d); if (!d.dose) klappe(d, !d.da, true); }
    // Das letzte Bild, bevor die Tür zugeht
    kamera.richte();
    const ecken = kamera.ecken();
    bewegung.stelle(`${S}_Tuer`, 1, true);
    api.buendel.gleicheAb();
    const px = kamera.nimmAuf();
    bewegung.stelle(`${S}_Tuer`, 0);
    knopf.hidden = true; document.querySelector('#hinweis').hidden = true;
    api.fahreHin('ergebnis');
    feld.hidden = false; feld.scrollTop = 0;
    baueFeld();
    zeigeBild(px, ecken);
    ueberschrift('Das Netz schaut sich das Bild an.', '');
    let netz, r;
    try { netz = await ladeNetz(); r = await netz.frage(px, ecken); } catch (e) {
      console.error(e);
      if (nr === lauf) { phase = 'ergebnis'; l.schrankZu('unklar'); ueberschrift('Das Netz lädt nicht.', 'Prüf die Verbindung und versuch es noch mal.'); }
      return;
    }
    if (nr !== lauf) return;
    phase = 'ergebnis';
    ergebnis = { px, ecken, r, netz, wert: bildwert(r.faecher, heute + 1) };
    if (!dinge[3 + heute].da) l.nimmTabletten();
    l.schrankZu(ergebnis.wert);
    ueberschrift(...urteil(l));
    zeigeStellen();
    const falsch = FAECHER.findIndex((f, i) => i > heute && r.faecher[f] === 'leer'), dose = DOSEN.findIndex((p, i) => r.plaetze[p].was !== DOSE[i]);
    await waehle(falsch >= 0 ? FAECHER[falsch] : ergebnis.wert === 'voll' && dose >= 0 ? DOSEN[dose] : FAECHER[heute]);
  }
  function verlasse(ohneFahrt = false) {
    if (!phase) return;
    const l = api.simulation().logik;
    lauf++;
    if (l.s.schrankOffen) { if (!dinge[3 + heute].da) l.nimmTabletten(); l.schrankZu('unklar'); }
    phase = null; ergebnis = null;
    for (const d of dinge) { d.t = 1; d.da = true; stelle(d); }
    feld.hidden = true; knopf.hidden = true; document.querySelector('#hinweis').hidden = true;
    document.body.classList.remove('schrank');
    api.simulation().halteSchrank(false);
    if (!ohneFahrt) api.fahreWeg();
    api.zeichne();
  }
  // Was die Automatisierung daraus macht
  function urteil(l) {
    const { wert, r } = ergebnis, tag = TAGE[heute], z = l.s.zeit % 86400;
    const weg = DOSE.filter((d) => r.dosen[d] === 'weg'), fehlt = weg.length ? ` ${weg.length > 1 ? 'Dosen' : 'Dose'} ${weg.join(' und ')} ${weg.length > 1 ? 'fehlen' : 'fehlt'}.` : '';
    if (wert === 'leer') return [`${tag} ist leer.`, `Margarete hat ihre Tabletten genommen.${fehlt}`];
    if (wert === 'voll') return [`${tag} ist noch voll.`, (z < 36000 ? 'Um zehn wird Margarete erinnert.' : z < 41400 ? 'Um halb zwölf bekommt Claudia eine Nachricht.' : 'Margarete hat ihre Tabletten noch nicht genommen.') + fehlt];
    if (wert === 'unklar') return [`${tag} ist unklar.`, `Beim nächsten Öffnen kommt ein neues Bild.${fehlt}`];
    const f = FAECHER.findIndex((p, i) => i > heute && r.faecher[p] === 'leer');
    return [`${TAGE[f]} ist leer, obwohl ${tag} ist.`, `Claudia bekommt eine Nachricht.${fehlt}`];
  }

  // ---------- Was das Netz sieht ----------
  let titel, folge, bild, stellen, genau, wahl = null;
  function ueberschrift(a, b) { titel.textContent = a; folge.textContent = b; }
  function baueFeld() {
    wahl = null;
    bild = neu('canvas', { width: BREITE, height: HOEHE });
    bild.addEventListener('click', (e) => {
      if (!ergebnis) return;
      const k = bild.getBoundingClientRect(), x = (e.clientX - k.left) / k.width, y = (e.clientY - k.top) / k.height;
      const mitte = (p) => ergebnis.ecken[p].reduce((m, q) => [m[0] + q[0] / 4, m[1] + q[1] / 4], [0, 0]);
      const abstand = (p) => { const [a, b] = mitte(p); return Math.hypot(a - x, ((b - y) * HOEHE) / BREITE); };
      waehle([...PLAETZE].sort((a, b) => abstand(a) - abstand(b))[0]);
    });
    bild.setAttribute('role', 'img'); bild.setAttribute('aria-label', 'Bild der Kamera im Medikamentenschrank');
    const nochmal = neu('button', { type: 'button', textContent: 'Schrank wieder öffnen' });
    nochmal.addEventListener('click', oeffne);
    titel = neu('h3'); titel.setAttribute('role', 'status');
    folge = neu('p', { className: 'folge' });
    stellen = neu('div', { className: 'stellen' }); genau = neu('div', { className: 'genau' });
    feld.replaceChildren(titel, folge, bild, stellen, genau, neu('div', { className: 'antworten' }, nochmal));
  }
  function zeigeBild(px, ecken) {
    const g = bild.getContext('2d');
    g.putImageData(px, 0, 0);
    for (const p of PLAETZE) {
      const s = ergebnis?.r.plaetze[p];
      g.beginPath();
      ecken[p].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * BREITE, y * HOEHE));
      g.closePath();
      g.lineWidth = p === wahl ? 5 : 2; g.strokeStyle = s && s.was === null ? '#e8743b' : p === wahl ? '#0e2a30' : '#1fb5a8';
      g.stroke();
    }
  }
  const zustand = (p) => {
    const { was } = ergebnis.r.plaetze[p];
    return was === null ? 'unklar' : { fach_voll: 'voll', fach_leer: 'leer', platz_leer: 'weg' }[was] ?? (was === DOSE[DOSEN.indexOf(p)] ? 'da' : `Dose ${was}`);
  };
  function zeigeStellen() {
    stellen.replaceChildren(...[...FAECHER, ...DOSEN].map((p, i) => {
      const b = neu('button', { type: 'button' }, neu('b', { textContent: i < 7 ? TAGE[i].slice(0, 2) : `Dose ${DOSE[i - 7]}` }), neu('span', { textContent: zustand(p) }), neu('small', { textContent: prozent(ergebnis.r.plaetze[p].sicher) }));
      b.dataset.platz = p; b.dataset.ist = zustand(p);
      b.addEventListener('click', () => waehle(p));
      return b;
    }));
  }
  // Farbe von dunkel über Türkis nach hell
  const farbe = (t) => (t < 0.5 ? [14 + 34 * t, 42 + 278 * t, 48 + 240 * t] : [31 + (t - 0.5) * 448, 181 + (t - 0.5) * 148, 168 + (t - 0.5) * 174]);
  function karte({ hoch, werte }, b, h) {
    const c = neu('canvas', { width: b, height: h }), g = c.getContext('2d'), px = g.createImageData(b, h);
    for (let i = 0; i < b * h; i++) px.data.set([...farbe(hoch > 0 ? Math.max(0, werte[i]) / hoch : 0), 255], i * 4);
    g.putImageData(px, 0, 0);
    return c;
  }
  function ausschnitt(eingang, waerme) {
    const n = 64, c = neu('canvas', { width: n, height: n }), g = c.getContext('2d'), px = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      let a = 0;
      if (waerme) {
        const f = waerme.felder, grenze = (v) => Math.min(f - 1, Math.max(0, v)), u = grenze(((x + 0.5) / n) * f - 0.5), v = grenze(((y + 0.5) / n) * f - 0.5), u0 = Math.floor(u), v0 = Math.floor(v), du = u - u0, dv = v - v0;
        const w = (p, q) => waerme.werte[grenze(q) * f + grenze(p)];
        a = ((w(u0, v0) * (1 - du) + w(u0 + 1, v0) * du) * (1 - dv) + (w(u0, v0 + 1) * (1 - du) + w(u0 + 1, v0 + 1) * du) * dv) / Math.max(0.05, waerme.hoch);
      }
      const heiss = [255, 90 + 240 * Math.max(0, a - 0.5), 30];
      for (let k = 0; k < 3; k++) { const grund = waerme ? eingang[i * 3 + k] * 0.45 + eingang[i * 3 + 1] * 0.25 : eingang[i * 3 + k]; px.data[i * 4 + k] = grund * (1 - 0.85 * a) + heiss[k] * 0.85 * a; }
      px.data[i * 4 + 3] = 255;
    }
    g.putImageData(px, 0, 0);
    return c;
  }
  const abbildung = (c, unter) => neu('figure', {}, c, neu('figcaption', { textContent: unter }));
  async function waehle(p) {
    if (!ergebnis) return;
    wahl = p;
    const { px, ecken, r, netz } = ergebnis, s = r.plaetze[p], nr = lauf;
    zeigeBild(px, ecken);
    for (const b of stellen.children) b.setAttribute('aria-pressed', b.dataset.platz === p);
    const waerme = await netz.waerme(s.eingang, s.klasse), schichten = await netz.schichten(s.eingang, 2);
    if (nr !== lauf || wahl !== p) return;
    const balken = s.alle.map((x, i) => [netz.info.klassen[i], x]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, x]) => {
      const strich = neu('i'); strich.style.width = `${x * 100}%`;
      return neu('li', {}, neu('span', { textContent: KLASSE[k] ?? `Dose ${k}` }), neu('small', { textContent: prozent(x) }), strich);
    });
    genau.replaceChildren(
      neu('div', { className: 'blick' }, abbildung(ausschnitt(s.eingang), 'Ausschnitt'), abbildung(ausschnitt(s.eingang, waerme), waerme.hoch < 0.05 ? 'Kein Fleck entscheidet allein' : 'Darauf kommt es an'), neu('ul', {}, ...balken)),
      neu('div', { className: 'schichten' }, ...schichten.map((x, i) => neu('figure', {}, ...x.karten.map((k) => karte(k, x.breite, x.hoehe)), neu('figcaption', { textContent: `Schicht ${i + 1}` })))),
    );
  }
  knopf.addEventListener('click', schliesse);

  return {
    oeffne, schliesse, verlasse, trifft, tippe, text, dinge,
    get phase() { return phase; }, get ergebnis() { return ergebnis; }, get wahl() { return wahl; },
    // Gehört dieses Teil zum Schrank?
    gehoert: (o) => { for (; o; o = o.parent) if (o === schrank) return true; return false; },
    schritt(dt) {
      if (!phase) return 0;
      let was = 0;
      for (const d of dinge) {
        const soll = d.da ? 1 : 0;
        if (d.t === soll) continue;
        was = 2;
        if (d.warte > 0) { d.warte -= dt; continue; }
        const weg = api.ruhig.matches ? 1 : dt / 0.45;
        d.t = d.t < soll ? Math.min(1, d.t + weg) : Math.max(0, d.t - weg);
        stelle(d);
      }
      return was;
    },
  };
}
