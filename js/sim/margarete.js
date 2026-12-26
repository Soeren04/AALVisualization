// Was Margarete als Figur tut: gehen, Türen öffnen, sich setzen und hinlegen, zuhören, etwas anfassen.
// Bis ihr Modell da ist, und falls es nicht lädt, übernimmt der Platzhalter aus effekte.js. Nach außen sehen beide gleich aus.
// Den Körper bewegt koerper.js, den Weg rechnet gang.js. Wo sie hingeht, sagt simulation.js.
import * as THREE from 'three';
import { neuerKoerper } from './koerper.js?v=01ffa0b280';
import { neueHanddinge } from './handdinge.js?v=01ffa0b280';
import { winkel, vomBlick, TEMPO, EILIG } from './gang.js?v=01ffa0b280';
import { neuerFilmplan } from './filmplan.js?v=01ffa0b280';
import { STAND, zug } from './handgriff.js?v=01ffa0b280';
import { neueWegsuche } from './wegsuche.js?v=01ffa0b280';

const V = THREE.Vector3, eng = (x, a, b) => Math.max(a, Math.min(b, x));

// Wo sie sich hinsetzt und hinlegt: Platz der Füße [x, y] im Grundriss, Blick, Clips.
export const SITZE = {
  bett: { platz: [7.76, 6.5], blick: 180, hin: 'bettkante_hinsetzen', sitzt: 'bettkante_sitzen', auf: 'bettkante_aufstehen', liegt: 'bett_ruecken_schlaeft', wach: 'bett_ruecken_wach',
    hinein: ['bett_decke_heben', 'bett_hinlegen', 'bett_zudecken', 'bett_ruecken_wach'], heraus: ['bett_aufdecken', 'bett_aufrichten', 'bett_decke_zurueck', 'bettkante_sitzen'] },
  wc: { platz: [7.87, 1.15], blick: 270, hin: 'sessel_hinsetzen', sitzt: 'sessel_sitzen', auf: 'sessel_aufstehen', schlaeft: 'eingenickt', wacht: 'aufwachen', hoehe: 0.45 },
  zeitung: { platz: [3.92, 7.22], blick: 270, hin: 'zeitung_hinsetzen', sitzt: 'zeitung_lesen', auf: 'zeitung_aufstehen' },
  sessel: { platz: [3.92, 7.22], blick: 270, hin: 'sessel_hinsetzen', sitzt: 'sessel_sitzen', auf: 'sessel_aufstehen' },
};

const SCHWENKT = 0.27; // Luft zwischen der Kante eines schwenkenden Türblatts und ihrer Mitte

// tore: Türen { name, mitte, normal, breite }, offen(name): 0 bis 1, soll(name), oeffne(name), dauer(name), klinke(name, seite): Ort in der Welt bei geschlossener Tür
// frei(x, z): der nächste Platz, an dem sie stehen kann. blaetter(): wo die Türblätter gerade sind. griff(name): Funktion, die sagt, wo der Griff eines Teils gerade ist. bringe(name, a): stellt ein Teil beim Scrollen
export function neueMargarete(alt, { tueren, frei, blaetter, griff, bringe }) {
  const bild = new THREE.Group().add(alt.bild), g = alt.gruppe, kasten = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  kasten.visible = false;
  let k = null, dinge = null, bereit = null, gezeigt = false, sofort = false, posenname = 'stehen';
  // Freie Ansicht: etappen sind Wegstücke und Türen, die sie der Reihe nach abarbeitet.
  let pfad = null, etappen = [], sitz = null, phase = null, uhr = 0, ziel = null, amBoden = false, blendet = 1, film = null, filmT = 0, letzterTon = false, anstehend = null, ablage = null, endblick = null, macheZu = true;

  const suche = neueWegsuche({ frei, blaetter });
  const xz = (p) => [p.x, p.z];
  const L = () => k.laeufer;
  const inRuhe = () => !etappen.length && L().frei && !anstehend;

  // ---------- Türen ----------
  // Welche geschlossene Tür schneidet das Stück von a nach b?
  function torAuf(a, b) {
    let beste = null;
    for (const t of tueren.liste) {
      if (tueren.offen(t.name) > 0.85) continue;
      const da = (a[0] - t.x) * t.nx + (a[1] - t.z) * t.nz, db = (b[0] - t.x) * t.nx + (b[1] - t.z) * t.nz;
      if (da * db >= 0) continue;
      const f = da / (da - db), x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
      if (Math.hypot(x - t.x, z - t.z) > t.breite / 2 + 0.25) continue;
      if (!beste || f < beste.f) beste = { t, f, seite: Math.sign(da) };
    }
    return beste;
  }
  // Womit sie eine Tür öffnet: Clip nach Angel und Richtung, Platz so, dass die Klinke dort ist, wo der Clip sie hat.
  function tuergriff(t, seite) {
    const r = Math.atan2(-t.nx * seite, -t.nz * seite), klinke = tueren.klinke(t.name, seite), zuIhr = t.auf === seite;
    // links von ihr, wenn sie auf die Tür schaut
    const lx = Math.cos(r), lz = -Math.sin(r), angel = (t.angel.x - klinke.x) * lx + (t.angel.z - klinke.z) * lz > 0 ? 'links' : 'rechts';
    const clip = Object.keys(k.info).find((n) => /^tuer_/.test(n) && !k.info[n].schliesst && k.info[n].angel === angel && k.info[n].oeffnet === (zuIhr ? 'zu ihr' : 'von ihr weg'));
    if (!clip) return null;
    const [x, z] = k.platzFuer(clip, klinke, r), [fx, fz] = frei(x, z);
    return { art: 'tuer', t, seite, r, clip, klinke, platz: [fx, fz], tempo: k.info[clip].blatt_dauer / tueren.dauer(t.name) };
  }
  // Und wieder zu, von der Seite, auf der sie dann steht: Sie dreht sich um, fasst die Klinke und zieht oder drückt das Blatt ins Schloss.
  function schliessgriff(t, seite) {
    const r = Math.atan2(-t.nx * seite, -t.nz * seite), klinke = tueren.klinke(t.name, seite), oeffnet = t.auf === seite ? 'zu ihr' : 'von ihr weg';
    const angel = (t.angel.x - klinke.x) * Math.cos(r) - (t.angel.z - klinke.z) * Math.sin(r) > 0 ? 'links' : 'rechts';
    const clip = Object.keys(k.info).find((n) => k.info[n].schliesst && k.info[n].angel === angel && k.info[n].oeffnet === oeffnet);
    if (!clip) return null;
    const [x, z] = k.platzFuer(clip, klinke, r), i = k.info[clip];
    return { art: 'tuer', zu: true, t, seite, r, clip, platz: frei(x, z), tempo: i.blatt_dauer / tueren.dauer(t.name, true), hand: () => tueren.klinkeJetzt(t.name, seite, _d) };
  }
  // Teilt einen Weg an den Türen, die sie erst öffnen muss.
  function teile(punkte, blick) {
    const aus = [];
    let von = [L().x, L().z], stueck = [], tuerweg = 0; // tuerweg: So viele Punkte am Anfang führen gerade durch die Tür
    for (let i = 0; i < punkte.length; i++) {
      const tor = torAuf(von, punkte[i]), griff = tor && tuergriff(tor.t, tor.seite);
      if (!griff) { stueck.push(punkte[i]); von = punkte[i]; continue; }
      // Was näher an der Tür liegt als ihr Platz davor, lässt sie aus.
      while (stueck.length && Math.abs((stueck.at(-1)[0] - tor.t.x) * tor.t.nx + (stueck.at(-1)[1] - tor.t.z) * tor.t.nz) < 0.75) stueck.pop();
      aus.push({ art: 'weg', punkte: [...stueck, griff.platz], blick: griff.r, fest: tuerweg }, griff);
      const { t, seite } = tor, durch = (d) => [t.x + t.nx * seite * d, t.z + t.nz * seite * d];
      stueck = [durch(0.28), durch(-0.35)]; von = durch(-0.35); tuerweg = 2;
      const drueben = Math.sign((punkte[i][0] - t.x) * t.nx + (punkte[i][1] - t.z) * t.nz) !== seite, zu = drueben && macheZu && schliessgriff(t, -seite);
      if (zu) { aus.push({ art: 'weg', punkte: [...stueck, zu.platz], blick: zu.r, fest: tuerweg }, zu); stueck = []; tuerweg = 0; von = zu.platz; }
      if (!drueben) continue;
      if (Math.hypot(punkte[i][0] - von[0], punkte[i][1] - von[1]) > 0.1) { i--; continue; }
    }
    aus.push({ art: 'weg', punkte: stueck, blick, fest: tuerweg });
    return aus;
  }

  // ---------- Sitzen und Liegen ----------
  function stelle(sitzname, schlaeft) { // ohne Übergang
    const s = SITZE[sitzname], [x, y] = s.platz;
    L().stelle(x, -y, vomBlick(s.blick)); k.loese();
    sitz = s; k.liegt = !!s.liegt; k.sitzhoehe = s.hoehe;
    k.spiele(s.liegt ? s.liegt : schlaeft && s.schlaeft ? s.schlaeft : s.sitzt, { ueber: 0 });
    phase = s.liegt ? 'liegt' : 'sitzt'; uhr = 0;
  }
  function wechsle(nach) { phase = nach; uhr = 0; }
  // Im Bett: hinsetzen, Decke anheben, darunterlegen, zudecken, einschlafen. Heraus genau umgekehrt.
  function schrittSitz(dt) {
    uhr += dt;
    const s = sitz, bett = s === SITZE.bett, o = k.oben().name, insBett = ziel === 'bett';
    if (bett) k.liegt = k.imBett;
    if ((phase === 'setzt' || phase === 'hebt') && o === s.sitzt) wechsle('sitzt');
    if (phase === 'sitzt' && insBett && bett && uhr > 0.8) { k.reihe(s.hinein, { ueber: 0.3 }); wechsle('legt'); }
    if (phase === 'legt' && o === s.wach) wechsle('liegt');
    if (phase === 'liegt') {
      if (insBett) { if (o === s.wach && uhr > 5) k.spiele(s.liegt, { ueber: 1.2 }); } else if (o !== s.wach) { k.spiele(s.wach, { ueber: 0.8 }); uhr = 0; } else if (uhr > 1) { k.reihe(s.heraus, { ueber: 0.3 }); wechsle('hebt'); }
    }
    if (phase === 'sitzt' && !insBett && (!bett || uhr > 0.6) && (etappen.length || anstehend || ziel === 'auf')) { k.arm = null; k.spiele(s.auf, { ueber: 0.45 }); wechsle('erhebt'); ziel = null; }
    if (phase === 'erhebt' && (k.vorbei(k.oben()) || k.oben().name === 'gang')) { sitz = null; phase = null; k.sitzhoehe = 0; k.liegt = false; }
  }

  // ---------- je Bild ----------
  // lage: { pfad, eilig, haelt: stehen bleiben, hoert: Durchsage läuft, ort: 'bett', 'boden' oder null }
  function fuehre(dt, lage) {
    const l = L();
    film = null; l.eile = 1; macheZu = lage.schliesst;
    ziel = lage.ort === 'bett' ? 'bett' : ziel === 'bett' ? null : ziel;
    blendet = Math.min(1, blendet + dt * 2.4);
    if (lage.ort === 'boden' !== amBoden && !sitz) stuerze(lage);
    if (lage.pfad !== pfad) {
      pfad = lage.pfad;
      if (pfad.length) { etappen = [{ art: 'plan' }]; anstehend = null; } else if (!sitz) { etappen = []; l.halt(); }
    }
    if (amBoden) { l.liste = []; k.liegt = k.oben().name === 'boden_liegen' || (k.oben().name === 'stuerzen' && k.oben().t > k.info.stuerzen.liegt_ab); g.position.set(l.x, 0.03, l.z); } else if (sitz) schrittSitz(dt); else gehe(dt, lage);
    if (sitz && phase !== 'erhebt') { /* bleibt */ } else if (!amBoden) g.position.set(l.x, 0.03, l.z);
    if (pfad?.length && !etappen.length && l.frei && !sitz && !amBoden) pfad.length = 0;
    return !inRuhe() || !!sitz || k.oben().name !== 'gang';
  }
  // Sie stürzt dort, wo Platz ist: erst ein paar Schritte, dann wird ihr schwindlig. Hoch kommt sie denselben Weg langsam zurück.
  let faellt = false;
  function stuerze(lage) {
    const l = L(), o = k.oben();
    if (lage.ort === 'boden') {
      if (etappen.length || !l.frei) return;
      if (o.name !== 'gang') { lass(); return; }
      if (!faellt) { faellt = true; etappen = [{ art: 'weg', punkte: [[lage.platz[0], -lage.platz[1]]], blick: vomBlick(lage.platz[2]) }]; return; }
      faellt = false; amBoden = true; k.spiele('stuerzen', { ueber: 0.35, folgt: ['boden_liegen'] });
    } else if (o.name === 'boden_liegen') k.spiele('stuerzen', { ab: k.dauer('stuerzen'), tempo: -0.6, ueber: 0.3, folgt: 'halten' });
    else if (o.name !== 'stuerzen') amBoden = false;
    else if (o.tempo > 0) o.tempo = -0.6; // noch im Fallen: Sie fängt sich
    else if (o.t < 0.05) { amBoden = false; k.liegt = false; k.spiele('gang', { ueber: 0.4 }); }
  }
  function gehe(dt, lage) {
    const l = L(), e = etappen[0], o = k.oben();
    // Eine Tätigkeit klingt erst aus, dann geht sie los.
    if (e && o.name !== 'gang' && !/^(tuer|legt)$/.test(e.art) && l.frei) { lass(); return; }
    if (e?.art === 'plan') { if (k.stapel().length > 1 && k.oben().u < 0.6) return; if (k.traegt && ablage && lage.schliesst && ablage.nah()) { etappen = zurueckbringen(); return; } etappen = teile(pfad.map(xz), endblick); endblick = null; return; }
    if (e?.art === 'weg') { if (!e.los) { e.los = true; l.geh(umhin(e), e.blick ?? null); } else if (l.frei) etappen.shift(); }
    if (e?.art === 'tuer') tuer(e);
    if (e?.art === 'legt') { if (!e.los) e.los = k.spiele(ablage.clip, { ueber: 0.4 }); else if (o.name === 'gang') etappen.shift(); }
    const halt = lage.haelt && !(e?.art === 'tuer');
    l.schritt(dt, halt ? 0 : lage.eilig ? EILIG : TEMPO);
    if (halt && l.v < 0.02 && !l.w && lage.hoert && o.name === 'gang') { k.spiele('zuhoeren', { ueber: 0.7 }); posenname = 'zuhoeren'; }
    if (!lage.hoert && letzterTon && k.oben().name === 'zuhoeren' && posenname !== 'fest') { k.spiele('gang', { ueber: 0.6 }); posenname = 'stehen'; }
    letzterTon = !!lage.hoert;
    if (!etappen.length && l.frei && !pfad?.length && anstehend) { const a = anstehend; anstehend = null; a(); }
  }
  // Der Weg um alles herum, was im Weg steht. Er wird erst gesucht, wenn sie losgeht, dann stehen die Türen richtig.
  function umhin({ punkte, fest = 0 }) {
    const l = L(), b = l.v > 0.05 ? (l.v * l.v) / 1.7 : 0, da = [l.x + Math.sin(l.gang ?? l.r) * b, l.z + Math.cos(l.gang ?? l.r) * b], anfang = punkte.slice(0, fest);
    return [...anfang, ...suche([anfang.at(-1) ?? da, ...punkte.slice(fest)])];
  }
  // Hat sie noch etwas in der Hand, legt sie es erst zurück und geht dann, wohin sie soll.
  function zurueckbringen() {
    const punkte = [...ablage.weg].reverse().map(([x, y]) => [x, -y]), weit = ([x, z]) => Math.hypot(x - L().x, z - L().z), i = punkte.reduce((a, p, j) => (weit(p) < weit(punkte[a]) ? j : a), 0), [x, y] = ablage.platz;
    return [{ art: 'weg', punkte: [...punkte.slice(i), [x, -y]], blick: vomBlick(ablage.blick) }, { art: 'legt' }, { art: 'weg', punkte: punkte.slice(i).reverse().slice(0, 2) }, { art: 'plan' }];
  }
  function tuer(e) {
    const i = k.info[e.clip];
    if (e.zu) {
      if (!e.los) { if (!tueren.vonIhr(e.t.name)) { etappen.shift(); e.tun?.(); return; } e.los = k.spiele(e.clip, { tempo: e.tempo, ueber: 0.35, hand: e.hand }); }
      if (!e.auf && e.los.t >= i.klinke_ab) { e.auf = true; (e.tun ?? tueren.schliesse)(e.t.name); }
      if (e.los.t >= i.hand_los + 0.5 && !tueren.offen(e.t.name)) { etappen.shift(); k.spiele('gang', { ueber: 0.55 }); }
      return;
    }
    if (!e.los) {
      if (tueren.offen(e.t.name) > 0.8 || (tueren.soll(e.t.name) > 0.5 && !e.auf)) { if (tueren.offen(e.t.name) > 0.8) etappen.shift(); return; } // jemand anders war schneller
      e.los = k.spiele(e.clip, { tempo: e.tempo, ueber: 0.3, hand: () => tueren.klinkeJetzt(e.t.name, e.seite, _d) });
      return;
    }
    if (!e.auf && e.los.t >= i.klinke_ab) { e.auf = true; (e.tun ?? tueren.oeffne)(e.t.name); }
    if (e.los.t >= i.hand_los + 0.75 && tueren.offen(e.t.name) > 0.86) { etappen.shift(); k.spiele('gang', { ueber: 0.55 }); }
  }
  // Beendet, was sie gerade tut: mit dem passenden Schluss, wenn es einen gibt.
  function lass() {
    const o = k.oben(), aus = `${o.name.replace(/_an$/, '')}_aus`;
    if (sitz || o.name === 'gang' || /_aus$/.test(o.name)) return;
    if (k.hat(aus)) k.reihe([aus], { ...o.wahl, ab: 0, ueber: 0.3 }); else k.spiele('gang', { ueber: 0.5 });
    posenname = 'stehen';
  }

  // ---------- Film ----------
  // Beim Hinunterscrollen ist jede Stelle eine Sekunde der Szene. Weg und Blick stehen vorher fest, so ist sie vor und zurück gleich.
  // Was sie tut und wie lange es dauert, steht in filmplan.js. Scrollt jemand schneller, geht sie zügiger und kommt nach. Sie gleitet nie und springt nie.
  const plaene = new Map(), HOECHSTENS = 2.2, IMBETT = 2; // Decke, Hinlegen und Aufrichten dauern lange, dort darf es schneller gehen
  const greift = ({ teil: name, hand }) => (!name && !hand ? null : () => ({ ziel: name ? griffort(name) : () => _h.set(hand[0], hand[2], -hand[1]) }));
  const griffort = (name) => (/^TUER_/.test(name) ? () => tueren.klinkeJetzt(name, 1, _d) : griff(name));
  function filmplan(szene) {
    if (szene.davor) return filmplan(szene.davor);
    if (plaene.has(szene)) return plaene.get(szene);
    const p = neuerFilmplan(szene, { k, bett: SITZE.bett });
    p.teile = new Map();
    for (const c of p.clips) {
      const w = c.w; if (!w) continue;
      const g = greift(w); if (g) c.griff = () => ({ ...g(), beide: /^(waschen|vorbeugen)/.test(c.name) });
      if (w.teil && !/_(an|aus)$/.test(c.name)) { if (!p.teile.has(w.teil)) p.teile.set(w.teil, []); p.teile.get(w.teil).push({ ab: c.von + k.fasst(c.name) + 0.04, dauer: STAND[w.teil]?.dauer ?? tueren.dauer(w.teil), bis: STAND[w.teil]?.weit ?? 1, zug: STAND[w.teil] ? zug : (x) => x }); }
    }
    plaene.set(szene, p);
    return p;
  }
  // Rückwärts gehen gibt es nicht. Will das Scrollen sie auf ihrem Weg zurückhaben, dreht sie sich um und geht vorwärts zurück, am Ende dreht sie sich so, wie sie dort stand.
  // kehrt: { r, w, folge, gang, u }, solange ihr Blick nicht der aus der Spur ist. u: wie weit die Schritte die Haltung aus dem Plan ersetzen
  let kehrt = null;
  const WENDET = 2.3; // rad/s auf der Stelle
  // Ergebnis: wie weit ihre Zeit in diesem Bild kommen darf
  function kehre(dt, p, soll, neuT, richtung) {
    const i = p.lauf(filmT), hier = p.laeufe[i], F = p.FEIN;
    if (!kehrt) {
      if (richtung >= 0) return neuT;
      // Kommt sie gleich in ein Stück, das sie gegangen ist?
      let j = i; if (hier.art === 'steht' && neuT * F < hier.von + 0.5) j = i - 1;
      if (j < 0 || p.laeufe[j].art === 'steht') return neuT;
      const q = p.bei(filmT), n = q.gang[q.gang[2] > 0.5 ? 1 : 0];
      kehrt = { r: q.r, w: 0, gang: n, folge: k.gangfolge(n), u: 0, fertig: false };
      if (j !== i) filmT = p.laeufe[j].bis / F;
    }
    if (kehrt.fertig) { // Kaum fertig, geht es doch noch ein Stück zurück?
      const b = p.laeufe[p.lauf(neuT)]; if (richtung >= 0 || b.art === 'steht') { kehrt.r = p.bei(neuT).r; return neuT; }
      kehrt.fertig = false; filmT = Math.min(filmT, b.bis / F);
    }
    const e = kehrt, an = p.lauf(filmT), a = p.laeufe[an], sinn = richtung || 0;
    // Drehungen auf der Stelle aus der Spur überspringt sie, sie dreht sich gleich dahin, wohin sie muss.
    if (a.art === 'dreht') {
      const nach = sinn < 0 || (!sinn && soll <= filmT) ? p.laeufe[an - 1] : p.laeufe[an + 1];
      if (!nach) { e.fertig = true; return filmT; }
      filmT = (nach === p.laeufe[an - 1] ? nach?.bis ?? 0 : nach?.von ?? p.spur.length - 1) / F;
      return kehre(dt, p, soll, filmT, Math.abs(soll - filmT) < 1e-5 ? 0 : Math.sign(soll - filmT));
    }
    // Steht sie an einem Ende, zählt, ob es in ihrer Richtung mit Gehen weitergeht.
    let geht = a.art === 'geht' && sinn !== 0;
    if (geht && sinn < 0 && filmT * F <= a.von + 0.5) { const b = p.laeufe[an - 1]; if (b) { filmT = b.bis / F; if (b.art !== 'geht') return kehre(dt, p, soll, filmT, Math.abs(soll - filmT) < 1e-5 ? 0 : sinn); } }
    if (geht && sinn > 0 && filmT * F >= a.bis - 0.5) { const b = p.laeufe[an + 1]; if (b) { filmT = b.von / F; return kehre(dt, p, soll, filmT, Math.abs(soll - filmT) < 1e-5 ? 0 : Math.sign(soll - filmT)); } }
    const q = p.bei(filmT), hin = q.r + (geht && sinn < 0 ? Math.PI : 0), rest = winkel(hin - e.r);
    if (Math.abs(rest) > (e.dreht ? 0.012 : geht ? 0.5 : 0.012)) {
      e.dreht = true;
      const will = Math.sign(rest) * Math.min(WENDET, Math.sqrt(2 * 4.5 * Math.abs(rest)));
      e.w += eng(will - e.w, -7 * dt, 7 * dt);
      const d = Math.abs(rest) < Math.abs(e.w * dt) || (Math.abs(rest) < 0.02 && Math.abs(e.w) < 0.4) ? rest : e.w * dt;
      e.r += d; e.dreh = d; eifer = 0;
      return filmT;
    }
    e.dreht = false; e.w = 0; e.dreh = 0;
    if (!geht) { e.r = q.r; e.fertig = true; return filmT; }
    const grenze = (sinn < 0 ? a.von : a.bis) / F, t = sinn < 0 ? Math.max(neuT, grenze) : Math.min(neuT, grenze);
    const s = p.bei(t), soll2 = s.r + (sinn < 0 ? Math.PI : 0);
    e.r += winkel(soll2 - e.r) * (1 - Math.exp(-dt * 8));
    return t;
  }
  let gestellt = new Map(), eifer = 0; // eifer: wie schnell ihre Zeit gerade läuft, 1 wie in Wirklichkeit
  // sek: Stelle in der Szene. neu: die Szene beginnt gerade. Ergebnis: bewegt sich etwas?
  function filme(dt, { szene, sek, neu }) {
    const p = filmplan(szene), l = L(), erst = neu || film !== p, soll = szene.davor ? p.lang : p.ruhestelle(p.zeit(sek)), war = filmT;
    film = p; etappen = []; anstehend = null; pfad = null; sitz = null; phase = null; amBoden = false; k.sitzhoehe = 0; k.arm = null;
    if (erst) { kehrt = null; filmT = szene.ab !== undefined && sek <= szene.zeit[0][0][1] ? p.zeit(szene.ab) : soll; eifer = 0; blendet = 1; k.stelleHaltung(null); k.loese(); k.traegt = null; gestellt.clear(); } else {
      const rest = soll - filmT, faellt = k.oben().name === 'stuerzen' && rest > 0, will = Math.abs(rest) < 1e-5 ? 0 : Math.sign(rest) * eng(1 + (Math.abs(rest) - 0.8) * 0.6, 1, faellt ? 1.15 : k.imBett ? IMBETT : HOECHSTENS);
      eifer += (will - eifer) * (1 - Math.exp(-dt * 7));
      if (!will) eifer = 0;
      const neuT = Math.abs(rest) <= Math.abs(eifer * dt) || !will ? soll : eng(filmT + eifer * dt, 0, p.lang);
      filmT = kehre(dt, p, soll, neuT, Math.sign(neuT - filmT));
    }
    const q = p.bei(filmT), schnell = dt ? Math.min(3, Math.abs(filmT - war) / dt) : 0, vorn = p.bei(filmT + 0.4), geht = filmT !== war || erst;
    for (const [name, stufen] of p.teile) {
      let a = 0; for (const { ab, dauer, bis, zug: f } of stufen) if (filmT > ab) a = f(Math.min(1, (filmT - ab) / dauer)) * bis;
      if (gestellt.get(name) !== a) { gestellt.set(name, a); bringe(name, a); }
    }
    if (kehrt) {
      const e = kehrt, von = p.bei(war), weg = Math.hypot(q.x - von.x, q.z - von.z), v = dt ? Math.min(2.2, weg / dt) : 0;
      if (dt) e.gang = e.folge(dt, { v, w: e.dreht ? e.w : 0, weg, dreh: e.dreht ? e.dreh : 0 });
      e.u = eng(e.u + (e.fertig ? -dt : dt) / 0.35, 0, 1);
      const u = e.u * e.u * (3 - 2 * e.u), liste = p.haltung(filmT).map((h) => ({ ...h, g: h.g * (1 - u) })), da = liste.find((h) => h.name === 'gang');
      if (da) da.g += u; else liste.push({ clip: p.clips[0], name: 'gang', t: 0, g: u });
      k.stelleHaltung(liste, [e.gang, e.gang, 0]);
      const hin = p.bei(filmT + (filmT < war ? -0.4 : 0.4)).r + (filmT < war ? Math.PI : 0);
      Object.assign(l, { eile: 1, x: q.x, z: q.z, r: e.r, v, w: e.dreht ? e.w : 0, weg: 0, dreh: 0, liste: weg > 0 ? [{ blick: hin }] : [] });
      k.liegt = false; g.position.set(q.x, 0.03, q.z);
      if (e.fertig && e.u === 0) kehrt = null;
      return true;
    }
    k.stelleHaltung(p.haltung(filmT), q.gang);
    Object.assign(l, { eile: schnell, x: q.x, z: q.z, r: q.r, v: q.v * schnell, w: q.v < 0.05 ? q.w * schnell : 0, weg: 0, dreh: 0, liste: q.v > 0.05 || Math.abs(q.w) > 0.05 ? [{ blick: vorn.r }] : [] });
    const o = k.oben();
    k.liegt = k.imBett || o.name === 'boden_liegen' || (o.name === 'stuerzen' && o.t > k.info.stuerzen.liegt_ab);
    if (k.imBett) g.position.set(SITZE.bett.platz[0] - 0.05, 0.65, -(SITZE.bett.platz[1] + 0.75)); else g.position.set(q.x, 0.03, q.z);
    return geht || filmT !== soll;
  }

  function zeichne(dt) {
    const jetzt = sofort, an = gezeigt ? blendet : 0;
    const a = jetzt ? an : an > k.deckkraft ? Math.min(an, k.deckkraft + dt * 2.6) : Math.max(an, k.deckkraft - dt * 3.4);
    if (a !== k.deckkraft) k.deckkraft = a;
    if (a || m.beschaeftigt) k.rechne(dt); // auch wenn sie gerade nicht im Bild ist, tut sie, was sie tut
    dinge?.folge(k, a);
  }

  const m = {
    gruppe: g, bild,
    get echt() { return !!k; }, get koerper() { return k; },
    get kehrt() { return !!kehrt; }, // dreht sich beim Hochscrollen um oder geht zurück
    get filmzeit() { return film ? { t: filmT, sek: film.sekunde(filmT), plan: film } : null; }, // wie weit sie beim Scrollen wirklich ist
    // Das Modell ist da, aber noch nicht zu sehen. Ergebnis: was die Grafikkarte übersetzen soll
    bereite(gltf) { bereit = neuerKoerper(gltf); bereit.deckkraft = 0; bild.add(bereit.huelle, bereit.fleck, kasten); return bereit.huelle; },
    // Zeitung, Kochlöffel und Bettdecke. Ergebnis: was die Grafikkarte übersetzen soll
    bereiteDinge(gltf, wohnung, neu) { const [x, y] = SITZE.bett.platz, d = neueHanddinge(gltf, { wohnung, bett: new THREE.Matrix4().makeRotationY(vomBlick(SITZE.bett.blick)).setPosition(x, 0, -y), neu }); return { gruppe: d.gruppe, nimm() { bild.add(d.gruppe); dinge = d; } }; },
    get dinge() { return dinge; },
    nimm() { k = bereit; alt.zeige(false, true); sofort = true; },
    fuehre, lass, filme,
    // Wohin sie schaut, wenn sie am Ende des nächsten Wegs ankommt, in Grad
    schautDannNach(blick) { endblick = blick === null ? null : vomBlick(blick); },
    get frei() { return !!k && inRuhe() && !sitz && !amBoden; },
    get beschaeftigt() { return !!k && (etappen.length > 0 || !L().frei || !!anstehend || (!!sitz && phase !== 'sitzt' && phase !== 'liegt') || (!k.oben().schleife && k.oben().name !== 'gang')); },
    get sitzt() { return sitz ? phase : null; },
    // Setzt sie ohne Übergang hin. ort: [x, y] im Grundriss, blick in Grad oder null, sitzname aus SITZE
    setze([x, y], blick = null, sitzname = null, schlaeft = false) {
      if (!k) return;
      k.stelleHaltung(null); film = null;
      etappen = []; anstehend = null; pfad = null; sitz = null; phase = null; amBoden = faellt = false; blendet = 1; posenname = 'stehen'; k.arm = null; k.liegt = false; k.sitzhoehe = 0; k.traegt = null;
      if (sitzname) stelle(sitzname, schlaeft); else { L().stelle(x, -y, blick === null ? L().r : vomBlick(blick)); k.loese(); k.spiele('gang', { ueber: 0 }); }
      ziel = sitzname === 'bett' ? 'bett' : null;
      if (ziel) g.position.set(L().x, 0.03, L().z); // wie wenn sie sich selbst hinlegt, sonst springt der Ort beim Aufstehen
    },
    // Weg und Blick am Ziel für etwas, das sie dort tut. Die Hand soll treffen, deshalb rückt der Platz nach.
    platzFuer({ pose, hand, blick, platz }) {
      const fest = k?.info[`${pose}_an`]?.standort ?? k?.info[pose]?.standort;
      if (fest) return fest;
      if (!k || !hand || !k.ziel(pose)) return platz;
      const p = k.platzFuer(pose, new V(hand[0], hand[2], -hand[1]), vomBlick(blick));
      const dx = p[0] - platz[0], dz = p[1] + platz[1], d = Math.hypot(dx, dz), f = Math.min(1, 0.35 / (d || 1)), [x, z] = frei(platz[0] + dx * f, -platz[1] + dz * f);
      return [x, -z];
    },
    // Ein Weg, den sie sich selbst sucht: Orte im Grundriss, am Ende der Blick in Grad
    geheHin(punkte, blick = null) { etappen = teile(punkte.map(([x, y]) => [x, -y]), blick === null ? null : vomBlick(blick)); },
    // Wohin gehört, was sie gerade in der Hand hat? { weg, platz, blick, clip, nah() }
    set ablage(a) { ablage = a; },
    // Dreht sie zum Ziel, danach ruft es tun() auf.
    dann(blick, tun) { anstehend = tun; if (blick !== null) { if (etappen.length) etappen.at(-1).blick ??= vomBlick(blick); if (!etappen.length) etappen = [{ art: 'weg', punkte: [], blick: vomBlick(blick) }]; } },
    // pose: Name eines Clips oder einer Kette mit _an und _aus. hand: Ort im Grundriss oder Funktion, die einen Ort der Welt liefert
    tue(pose, { hand = null, ab = 0, beide, folgt, tempo = 1, ueber = 0.4 } = {}) {
      if (!k) return null;
      posenname = pose;
      const h = !hand ? null : typeof hand === 'function' ? hand : () => _h.set(hand[0], hand[2], -hand[1]), name = k.hat(`${pose}_an`) ? [`${pose}_an`, pose] : [pose, ...(folgt ?? [])];
      if (!k.hat(name[0])) return null;
      return k.reihe(name, { hand: h, ab, beide: beide ?? /^(waschen|vorbeugen)/.test(pose), tempo, ueber });
    },
    setzeSich(sitzname) {
      const s = SITZE[sitzname], [x, y] = s.platz, l = L();
      if (Math.abs(winkel(vomBlick(s.blick) - l.r)) > 0.05 || Math.hypot(l.x - x, l.z + y) > 0.03) { // erst mit dem Rücken davorstellen
        etappen = [{ art: 'weg', punkte: [[x, -y]], blick: vomBlick(s.blick) }]; anstehend = () => this.setzeSich(sitzname);
        return;
      }
      sitz = SITZE[sitzname]; phase = 'setzt'; uhr = 0; k.sitzhoehe = sitz.hoehe; k.reihe([sitz.hin, sitz.sitzt], { ueber: 0.4 }); if (ziel !== 'bett') ziel = null;
    },
    // Im Sitzen einschlafen
    nickeEin() { if (sitz?.schlaeft && phase === 'sitzt') k.spiele(sitz.schlaeft, { ueber: 1.6 }); },
    steheAuf() { if (sitz && ziel !== 'bett') ziel = 'auf'; },
    // Tür öffnen, ohne hindurchzugehen: geht davor, fasst die Klinke, tun() macht sie auf.
    macheAuf(name, tun, platz = null) {
      const t = tueren.liste.find((x) => x.name === name), seite = Math.sign((L().x - t.x) * t.nx + (L().z - t.z) * t.nz) || 1, griff = tuergriff(t, seite);
      if (!griff || tueren.offen(name) > 0.5) return false;
      etappen = [{ art: 'weg', punkte: [platz ? [platz[0], -platz[1]] : griff.platz], blick: griff.r }, { ...griff, tun }];
      return true;
    },
    // Tür zu, die sie selbst geöffnet hat oder die ebenso weit offen steht. tun() lässt das Blatt zufallen.
    macheZu(name, tun) {
      const t = tueren.liste.find((x) => x.name === name), griff = schliessgriff(t, Math.sign((L().x - t.x) * t.nx + (L().z - t.z) * t.nz) || 1);
      if (!griff || !tueren.vonIhr(name)) return false;
      // So weit von der Angel weg, dass das Blatt beim Zufallen an ihr vorbeikommt.
      const [x, z] = griff.platz, dx = x - t.angel.x, dz = z - t.angel.z, weit = Math.hypot(dx, dz), f = Math.max(1, (t.breite + SCHWENKT) / weit);
      etappen = [{ art: 'weg', punkte: [[t.angel.x + dx * f, t.angel.z + dz * f]], blick: griff.r }, { ...griff, tun }];
      return true;
    },
    ruecke([x, y]) { const l = L(); l.x = x; l.z = -y; }, // ein kleiner Schritt, während die Hand etwas führt. Die Füße setzen von selbst nach
    tuergriff: (name, seite = 1) => tuergriff(tueren.liste.find((x) => x.name === name), seite),

    // ---------- wie der Platzhalter ----------
    get haltungen() {
      if (!k) return alt.haltungen;
      const flach = k.liegt, teil = (an) => ({ da: an ? k.deckkraft : 0, koerper: huelle(), stoffe: k.stoffe, huelle: k.huelle });
      return { steht: teil(!flach), liegt: teil(flach) };
    },
    get liegt() { return k ? k.liegt : alt.liegt; },
    get posenname() { return k ? posenname : alt.posenname; },
    get hand() { return k ? (k.arm ? k.knochen[`index_02_${k.arm.s}`] : k.knochen.index_02_r) : alt.hand; },
    // Ergebnis: Ist die Haltung erreicht?
    pose(name, wahl = {}) {
      if (!k) return alt.pose(name, wahl);
      if (sitz) {
        if (name === 'zuhoeren' && sitz.wacht && k.oben().name === sitz.schlaeft) k.reihe([sitz.wacht, sitz.sitzt], { ueber: 0.3 });
        if (name === 'druecken') { const h = wahl.hand; k.arm = { s: links(h) ? 'l' : 'r', ziel: new V(h[0], h[2] + 0.005, -h[1]) }; } else k.arm = null;
        posenname = name;
        return name !== 'druecken' || k.arm?.w === 1;
      }
      const o = k.oben();
      if (name === 'druecken') {
        if (posenname !== 'druecken') {
          posenname = name;
          this.dann(wahl.blick ?? null, () => { this.tue('knopf_druecken', { hand: wahl.hand }); posenname = name; });
        }
        return o.name === 'knopf_druecken' && o.t >= k.info.knopf_druecken.gedrueckt[0];
      }
      if (name === 'zuhoeren') { if (o.name !== 'zuhoeren') { k.spiele('zuhoeren', { ueber: 0.7 }); L().halt(); } posenname = name; return true; }
      if (o.name === 'zuhoeren' && name === 'stehen') k.spiele('gang', { ueber: 0.6 });
      posenname = name;
      return true;
    },
    lege(an, richtung = 0) { return k ? false : alt.lege(an, richtung); },
    zeige(an, jetzt = false) { gezeigt = an; sofort ||= jetzt; if (!k) alt.zeige(an, jetzt); },
    schaue(richtung) { if (k) { L().r = richtung + Math.PI / 2; k.loese(); } else alt.schaue(richtung); },
    schritt(zeit, aktiv, pulst, dt = 1) {
      if (!k) return alt.schritt(zeit, aktiv, pulst, dt);
      const altDa = alt.schritt(zeit, aktiv, false, dt);
      const war = k.deckkraft;
      zeichne(dt); sofort = false;
      return altDa || k.deckkraft > 0 || war > 0;
    },
    get bewegt() { return !!k && k.deckkraft > 0 && (L().v > 0 || L().w !== 0 || k.stapel().length > 1 || !RUHIG.test(k.oben().name)); },
  };
  // Liegt ein Ort links von ihr?
  const links = ([x, y]) => { const l = L(); return (x - l.x) * Math.cos(l.r) - (-y - l.z) * Math.sin(l.r) > 0; };
  // Ein Quader um den Körper, nur zum Nachmessen in den Prüfungen
  function huelle() {
    const b = new THREE.Box3(), v = new V();
    for (const n of ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r', 'pelvis', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'upperarm_l', 'upperarm_r']) b.expandByPoint(k.knochen[n].getWorldPosition(v));
    b.expandByScalar(0.07);
    b.getCenter(kasten.position); b.getSize(kasten.scale); kasten.updateWorldMatrix(true, false);
    return kasten;
  }
  return m;
}
const _h = new V(), _d = new V(), RUHIG = /^(gang|zuhoeren|sessel_sitzen|bettkante_sitzen|eingenickt|boden_liegen|bett_.*(schlaeft|wach))$/;
