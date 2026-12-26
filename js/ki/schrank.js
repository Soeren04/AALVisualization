// Der Medikamentenschrank zum Anfassen: Tabletten und Dosen herausnehmen, Tür zu, und das Netz sagt, was es auf dem Kamerabild erkennt.
import * as THREE from 'three';
import { bildwert, DOSEN, FAECHER, ladeNetz } from './netz.js?v=5dfe50b9b7';
import { neueSchrankkamera } from './kamera.js?v=5dfe50b9b7';
import { neueSchau } from './schau.js?v=5dfe50b9b7';

const DOSENX = [0.08, -0.062, -0.195], S = 'MOEBEL_Medikamentenschrank', TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], DOSE = ['A', 'B', 'D'];

// api: szene, renderer, bewegung, buendel, zeichne, geraete, simulation(), ruhig, fahreHin(), fahreWeg()
export function neuerSchrank(api) {
  const { szene, bewegung } = api, da = (n) => szene.getObjectByName(n), schrank = da(S), kasten = da(`${S}_Dosierer`), feld = document.querySelector('#ki'), knopf = feld.querySelector('button'), titel = feld.querySelector('h3'), folge = feld.querySelector('.folge');
  const schau = neueSchau(feld.querySelector('canvas'), api.ruhig);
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
  const kamera = neueSchrankkamera({ szene, renderer: api.renderer, schrank, ohne: () => [rahmen, da('GERAET_13_Kamera_Medikamente'), api.simulation().figur.gruppe, ...[...api.geraete.values()].map((g) => g.marke)] });
  const dinge = [...dosen, ...tabletten].map((o, i) => ({ o, i, tag: i - 3, dose: i < 3, da: true, t: 1, p: o.position.clone(), s: o.scale.clone() }));
  let phase = null, heute = 0, ergebnis = null, lauf = 0, wahl = null, veraltet = false, rechnet = 0, probiert = false;

  // Rahmen um das Fach oder die Dose, die das Netz gerade zeigt
  const rahmen = new THREE.Group(), stoff = new THREE.MeshBasicMaterial({ color: 0x1fb5a8, toneMapped: false, depthTest: false, transparent: true });
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), stoff); m.renderOrder = 20; m.raycast = () => {}; rahmen.add(m); }
  rahmen.visible = false;
  schrank.add(rahmen);
  function setzeRahmen(d) {
    const [x, y, a, b, z] = d.dose ? [DOSENX[d.i], 0.044, 0.05, 0.04, 0.176] : [0.0695 - d.tag * 0.0465, 0.136, 0.0232, 0.047, 0.05], s = 0.0065;
    rahmen.children.forEach((m, i) => { const quer = i < 2, v = i % 2 ? 1 : -1; m.position.set(0.175 - y - (quer ? v * b : 0), z, -x - (quer ? 0 : v * a)); m.scale.set(quer ? s : 2 * b + s, 0.001, quer ? 2 * a + s : s); });
  }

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
      const [x, y, a, b, unten, oben] = d.dose ? [DOSENX[d.i], 0.044, 0.055, 0.045, 0.17, 0.275] : [0.0695 - d.tag * 0.0465, 0.136, 0.0232, 0.05, 0.015, 0.055];
      _k.makeEmpty().expandByPoint(kamera.inWelt(x - a, y - b, unten)).expandByPoint(kamera.inWelt(x + a, y + b, oben));
      if (!strahl.intersectBox(_k, _p)) continue;
      const s = _p.distanceTo(strahl.origin);
      if (s < weit) { weit = s; nah = d; }
    }
    return nah;
  }
  const text = (d) => (d.dose ? `Dose ${DOSE[d.i]} ${d.da ? 'herausnehmen' : 'zurückstellen'}` : `${TAGE[d.tag]} ${d.da ? 'herausnehmen' : 'zurücklegen'}`);
  const name = (d) => (d.dose ? `Dose ${DOSE[d.i]}` : TAGE[d.tag]);
  // Ein Klick nimmt heraus oder legt zurück. Das Netz zeigt dann diese Stelle.
  function tippe(d) {
    if (phase !== 'offen' || !d) return;
    waehle(d);
    veraltet = probiert = true;
    titel.textContent = 'Die Kamera schaut nach.';
    d.da = !d.da;
    if (!d.dose && !d.da) klappe(d, true);
    d.warte = d.dose || d.da ? 0 : 0.35; // erst geht die Klappe auf
    api.zeichne();
  }

  // ---------- Ablauf ----------
  function oeffne() {
    if (phase === 'offen') return;
    const sim = api.simulation(), l = sim.logik, neu = !phase;
    if (neu) {
      heute = (l.s.wochentag + Math.floor(l.s.zeit / 86400)) % 7;
      for (const d of dinge) { d.da = d.dose || d.tag > heute || (d.tag === heute && l.s.fach === 'voll'); d.t = d.da ? 1 : 0; d.warte = 0; stelle(d); }
      schau.leere(); ergebnis = null; wahl = null;
    }
    phase = 'offen'; lauf++; veraltet = true;
    sim.halteSchrank(true);
    l.schrankAuf();
    bewegung.stelle(`${S}_Tuer`, 1);
    feld.hidden = false; knopf.textContent = 'Schrank schließen';
    folge.textContent = '';
    titel.textContent = probiert ? 'Der Schrank ist offen.' : 'Nimm etwas heraus.';
    document.body.classList.add('schrank');
    waehle(wahl ?? dinge[3 + heute]);
    if (neu) api.fahreHin(); // Beim Wiederöffnen steht die Kamera schon davor.
    ladeNetz().catch(() => {}); // Den Fehler zeigt das Auswerten.
  }
  // Ein Bild der Schrankkamera geht durchs Netz. Ergebnis: false, wenn es nicht lädt oder schon überholt ist
  async function werteAus() {
    const nr = ++lauf;
    veraltet = false; rechnet++;
    try {
      kamera.richte();
      const ecken = kamera.ecken();
      api.buendel.gleicheAb();
      const px = kamera.nimmAuf();
      schau.nimm(px, ecken);
      api.zeichne();
      const netz = await ladeNetz(), r = await netz.frage(px, ecken);
      if (nr !== lauf) return false;
      ergebnis = { r, netz, wert: bildwert(r.faecher, heute + 1) };
      await zeige();
      return nr === lauf;
    } catch (e) {
      console.error(e);
      if (nr === lauf) { titel.textContent = 'Die Erkennung lädt nicht.'; ergebnis = null; schau.ende(); }
      return false;
    } finally { rechnet--; }
  }
  async function schliesse() {
    if (phase !== 'offen') return;
    phase = 'zu'; knopf.disabled = true;
    const l = api.simulation().logik;
    for (const d of dinge) { d.t = d.da ? 1 : 0; d.warte = 0; stelle(d); if (!d.dose) klappe(d, !d.da, true); }
    // Das letzte Bild, bevor die Tür zugeht
    bewegung.stelle(`${S}_Tuer`, 1, true);
    const fertig = ergebnis && !veraltet && !rechnet ? Promise.resolve(true) : werteAus();
    bewegung.stelle(`${S}_Tuer`, 0);
    rahmen.visible = false;
    const gut = await fertig;
    knopf.disabled = false;
    if (phase !== 'zu') return;
    phase = 'ergebnis';
    if (!dinge[3 + heute].da) l.nimmTabletten();
    l.schrankZu(gut ? ergebnis.wert : 'unklar');
    if (gut) [titel.textContent, folge.textContent] = urteil(l);
    knopf.textContent = 'Schrank wieder öffnen';
  }
  function verlasse(ohneFahrt = false) {
    if (!phase) return;
    const l = api.simulation().logik;
    lauf++;
    if (l.s.schrankOffen) { if (!dinge[3 + heute].da) l.nimmTabletten(); l.schrankZu('unklar'); }
    phase = null; ergebnis = null; wahl = null; knopf.disabled = false;
    for (const d of dinge) { d.t = 1; d.da = true; stelle(d); }
    feld.hidden = true; rahmen.visible = false;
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
  const platz = (d) => (d.dose ? DOSEN[d.i] : FAECHER[d.tag]);
  function waehle(d) {
    wahl = d;
    setzeRahmen(d); rahmen.visible = true;
    api.zeichne();
  }
  // Das kleine Netz im Bild: drei Schichten mit je fünf echten Neuronen
  async function zeige() {
    const { r, netz } = ergebnis, d = wahl, p = platz(d), s = r.plaetze[p], n = await netz.neuronen(s.eingang), k = (x) => netz.info.klassen.indexOf(x);
    if (!ergebnis || ergebnis.r !== r) return;
    const stellen = {};
    for (const e of dinge) {
      const { was } = r.plaetze[platz(e)];
      const [wort, art] = was === null ? ['unklar', 'unklar'] : { fach_voll: ['voll', 'da'], fach_leer: ['leer', 'weg'], platz_leer: ['fehlt', 'weg'] }[was] ?? [`Dose ${was}`, 'da'];
      stellen[platz(e)] = { name: name(e), wort, art };
    }
    // Erkennt das Netz eine andere Dose an diesem Platz, steht deren Name da.
    const klassen = d.dose ? [s.was && s.was !== 'platz_leer' ? s.was : DOSE[d.i], 'platz_leer'] : ['fach_voll', 'fach_leer'], vorn = klassen.indexOf(s.was), drei = [0, Math.floor((n.spalten.length - 1) / 2), n.spalten.length - 1];
    schau.zeige({
      wahl: p, stellen, schichten: drei.map((i) => n.spalten[i].slice(0, 5)),
      antwort: { worte: d.dose ? [klassen[0] === DOSE[d.i] ? 'da' : `Dose ${klassen[0]}`, 'fehlt'] : ['voll', 'leer'], vorn, art: stellen[p].art, sicherheiten: klassen.map((x) => s.alle[k(x)]), beitrag: vorn < 0 ? [0, 0, 0, 0, 0] : n.beitrag[k(klassen[vorn])].slice(0, 5) },
    }, () => {
      if (phase !== 'offen' || !probiert) return;
      const was = s.was === null ? 'ist unklar' : { fach_voll: 'ist voll', fach_leer: 'ist leer', platz_leer: 'fehlt' }[s.was] ?? (s.was === DOSE[d.i] ? 'ist da' : `steht falsch, hier ist Dose ${s.was}`);
      titel.textContent = `${name(d)} ${was}.`;
    });
  }
  knopf.addEventListener('click', () => (phase === 'offen' ? schliesse() : oeffne()));

  return {
    oeffne, schliesse, verlasse, trifft, tippe, text, dinge,
    get phase() { return phase; }, get ergebnis() { return ergebnis; }, get wahl() { return wahl; }, get frisch() { return !veraltet && !rechnet; }, schau,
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
        if (d.t === 1 && !d.dose) klappe(d, false); // erst liegt alles drin, dann geht die Klappe zu
      }
      // Erst wenn alles ruhig liegt, gibt es ein neues Bild.
      if (phase === 'offen' && veraltet && !was && [...bewegung.teile.values()].every((t) => t.ist === t.soll || !t.name.startsWith(S))) werteAus();
      return was;
    },
  };
}
