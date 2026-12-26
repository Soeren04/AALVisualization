// Was Margarete als Figur tut: gehen, Türen öffnen, sich setzen und hinlegen, zuhören, etwas anfassen.
// Bis ihr Modell da ist, und falls es nicht lädt, übernimmt der Platzhalter aus effekte.js. Nach außen sehen beide gleich aus.
// Den Körper bewegt koerper.js, den Weg rechnet gang.js. Wo sie hingeht, sagt simulation.js.
import * as THREE from 'three';
import { neuerKoerper } from './koerper.js?v=66ed3dd77a';
import { neueHanddinge } from './handdinge.js?v=66ed3dd77a';
import { winkel, TEMPO, EILIG } from './gang.js?v=66ed3dd77a';

const V = THREE.Vector3, eng = (x, a, b) => Math.max(a, Math.min(b, x));
export const vomBlick = (grad) => Math.PI - (grad * Math.PI) / 180; // 0 zum Balkon, 90 nach rechts

// Wo sie sich hinsetzt und hinlegt: Platz der Füße [x, y] im Grundriss, Blick, Clips.
export const SITZE = {
  bett: { platz: [7.76, 6.5], blick: 180, hin: 'bettkante_hinsetzen', sitzt: 'bettkante_sitzen', auf: 'bettkante_aufstehen', liegt: 'bett_ruecken_schlaeft', wach: 'bett_ruecken_wach',
    hinein: ['bett_decke_heben', 'bett_hinlegen', 'bett_zudecken', 'bett_ruecken_wach'], heraus: ['bett_aufdecken', 'bett_aufrichten', 'bett_decke_zurueck', 'bettkante_sitzen'] },
  wc: { platz: [7.87, 1.15], blick: 270, hin: 'sessel_hinsetzen', sitzt: 'sessel_sitzen', auf: 'sessel_aufstehen', schlaeft: 'eingenickt', wacht: 'aufwachen', hoehe: 0.45 },
  zeitung: { platz: [3.92, 7.22], blick: 270, hin: 'zeitung_hinsetzen', sitzt: 'zeitung_lesen', auf: 'zeitung_aufstehen' },
  sessel: { platz: [3.92, 7.22], blick: 270, hin: 'sessel_hinsetzen', sitzt: 'sessel_sitzen', auf: 'sessel_aufstehen' },
};

// tore: Türen { name, mitte, normal, breite }, offen(name): 0 bis 1, soll(name), oeffne(name), dauer(name), klinke(name, seite): Ort in der Welt bei geschlossener Tür
// frei(x, y): der nächste Platz, an dem sie stehen kann
export function neueMargarete(alt, { tueren, frei }) {
  const bild = new THREE.Group().add(alt.bild), g = alt.gruppe, kasten = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  kasten.visible = false;
  let k = null, dinge = null, bereit = null, gezeigt = false, sofort = false, posenname = 'stehen';
  // Freie Ansicht: etappen sind Wegstücke und Türen, die sie der Reihe nach abarbeitet.
  let pfad = null, etappen = [], sitz = null, phase = null, uhr = 0, ziel = null, amBoden = false, blendet = 1, film = null, filmT = 0, letzterTon = false, anstehend = null, ablage = null, endblick = null, macheZu = true;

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
    return { art: 'tuer', zu: true, t, seite, r, clip, platz: frei(x, z), tempo: i.blatt_dauer / tueren.dauer(t.name, true), hand: () => tueren.daneben(t.name, seite, i.blatt_von, _d).add(k.huelle.localToWorld(_h.copy(k.ziel(clip)))) };
  }
  // Teilt einen Weg an den Türen, die sie erst öffnen muss.
  function teile(punkte, blick) {
    const aus = [];
    let von = [L().x, L().z], stueck = [];
    for (let i = 0; i < punkte.length; i++) {
      const tor = torAuf(von, punkte[i]), griff = tor && tuergriff(tor.t, tor.seite);
      if (!griff) { stueck.push(punkte[i]); von = punkte[i]; continue; }
      // Was näher an der Tür liegt als ihr Platz davor, lässt sie aus.
      while (stueck.length && Math.abs((stueck.at(-1)[0] - tor.t.x) * tor.t.nx + (stueck.at(-1)[1] - tor.t.z) * tor.t.nz) < 0.75) stueck.pop();
      aus.push({ art: 'weg', punkte: [...stueck, griff.platz], blick: griff.r }, griff);
      const { t, seite } = tor, durch = (d) => [t.x + t.nx * seite * d, t.z + t.nz * seite * d];
      stueck = [durch(0.28), durch(-0.35)]; von = durch(-0.35);
      const drueben = Math.sign((punkte[i][0] - t.x) * t.nx + (punkte[i][1] - t.z) * t.nz) !== seite, zu = drueben && macheZu && schliessgriff(t, -seite);
      if (zu) { aus.push({ art: 'weg', punkte: [...stueck, zu.platz], blick: zu.r }, zu); stueck = []; von = zu.platz; }
      if (!drueben) continue;
      if (Math.hypot(punkte[i][0] - von[0], punkte[i][1] - von[1]) > 0.1) { i--; continue; }
    }
    aus.push({ art: 'weg', punkte: stueck, blick });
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
    film = null; macheZu = lage.schliesst;
    ziel = lage.ort === 'bett' ? 'bett' : ziel === 'bett' ? null : ziel;
    if (lage.ort === 'boden' !== amBoden) { // Ein Sturz wird nicht gezeigt: Sie blendet aus und liegend wieder ein.
      blendet = Math.max(0, blendet - dt * 2.8);
      if (!blendet || sofort) {
        amBoden = lage.ort === 'boden'; k.liegt = amBoden; etappen = []; k.loese(); k.sitzhoehe = 0; sitz = null;
        l.stelle(g.position.x, g.position.z, amBoden ? lage.richtung - Math.PI / 2 : l.r);
        k.spiele(amBoden ? 'boden_liegen' : 'gang', { ueber: 0 });
      }
    } else if (!sitz) blendet = Math.min(1, blendet + dt * 2.4);
    if (lage.pfad !== pfad) {
      pfad = lage.pfad;
      if (pfad.length) { etappen = [{ art: 'plan' }]; anstehend = null; } else if (!sitz) { etappen = []; l.halt(); }
    }
    if (amBoden) { l.liste = []; } else if (sitz) schrittSitz(dt); else gehe(dt, lage);
    if (sitz && phase !== 'erhebt') { /* bleibt */ } else if (!amBoden) g.position.set(l.x, 0.03, l.z);
    if (pfad?.length && !etappen.length && l.frei && !sitz && !amBoden) pfad.length = 0;
    return !inRuhe() || !!sitz || k.oben().name !== 'gang';
  }
  function gehe(dt, lage) {
    const l = L(), e = etappen[0], o = k.oben();
    // Eine Tätigkeit klingt erst aus, dann geht sie los.
    if (e && o.name !== 'gang' && !/^(tuer|legt)$/.test(e.art) && l.frei) { lass(); return; }
    if (e?.art === 'plan') { if (k.stapel().length > 1 && k.oben().u < 0.6) return; if (k.traegt && ablage && lage.schliesst && ablage.nah()) { etappen = zurueckbringen(); return; } etappen = teile(pfad.map(xz), endblick); endblick = null; return; }
    if (e?.art === 'weg') { if (!e.los) { e.los = true; l.geh(e.punkte, e.blick ?? null); } else if (l.frei) etappen.shift(); }
    if (e?.art === 'tuer') tuer(e);
    if (e?.art === 'legt') { if (!e.los) e.los = k.spiele(ablage.clip, { ueber: 0.4 }); else if (o.name === 'gang') etappen.shift(); }
    const halt = lage.haelt && !(e?.art === 'tuer');
    l.schritt(dt, halt ? 0 : lage.eilig ? EILIG : TEMPO);
    if (halt && l.v < 0.02 && !l.w && lage.hoert && o.name === 'gang') { k.spiele('zuhoeren', { ueber: 0.7 }); posenname = 'zuhoeren'; }
    if (!lage.hoert && letzterTon && k.oben().name === 'zuhoeren' && posenname !== 'fest') { k.spiele('gang', { ueber: 0.6 }); posenname = 'stehen'; }
    letzterTon = !!lage.hoert;
    if (!etappen.length && l.frei && !pfad?.length && anstehend) { const a = anstehend; anstehend = null; a(); }
  }
  // Hat sie noch etwas in der Hand, legt sie es erst zurück und geht dann, wohin sie soll.
  function zurueckbringen() {
    const punkte = [...ablage.weg].reverse().map(([x, y]) => [x, -y]), weit = ([x, z]) => Math.hypot(x - L().x, z - L().z), i = punkte.reduce((a, p, j) => (weit(p) < weit(punkte[a]) ? j : a), 0), [x, y] = ablage.platz;
    return [{ art: 'weg', punkte: [...punkte.slice(i), [x, -y]], blick: vomBlick(ablage.blick) }, { art: 'legt' }, { art: 'weg', punkte: punkte.slice(i).reverse().slice(0, 2) }, { art: 'plan' }];
  }
  function tuer(e) {
    const i = k.info[e.clip];
    if (e.zu) {
      if (!e.los) { if (!tueren.vonIhr(e.t.name)) { etappen.shift(); e.tun?.(); return; } e.los = k.spiele(e.clip, { tempo: e.tempo, ueber: 0.35, hand: e.hand, teil: tueren.teil(e.t.name, e.seite) }); }
      if (!e.auf && e.los.t >= i.klinke_ab) { e.auf = true; (e.tun ?? tueren.schliesse)(e.t.name); }
      if (e.los.t >= i.hand_los + 0.5 && !tueren.offen(e.t.name)) { etappen.shift(); k.spiele('gang', { ueber: 0.55 }); }
      return;
    }
    if (!e.los) {
      if (tueren.offen(e.t.name) > 0.8 || (tueren.soll(e.t.name) > 0.5 && !e.auf)) { if (tueren.offen(e.t.name) > 0.8) etappen.shift(); return; } // jemand anders war schneller
      e.los = k.spiele(e.clip, { tempo: e.tempo, ueber: 0.3, hand: () => e.klinke, teil: tueren.teil(e.t.name, e.seite) });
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
  const DT = 0.05, plaene = new Map();
  function filmplan(szene) {
    if (plaene.has(szene)) return plaene.get(szene);
    const { weg, tut = [] } = szene, n = Math.ceil(weg.at(-1)[0] / DT) + 1, zeit = (i) => i * DT;
    const roh = (t) => { const i = weg.findIndex(([a]) => a > t); if (i <= 0) return weg.at(i); const a = weg[i - 1], b = weg[i], f = (t - a[0]) / (b[0] - a[0]); return [t, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, f < 0.5 ? a[3] ?? 0 : b[3] ?? 0]; };
    const punkte = Array.from({ length: n }, (_, i) => roh(zeit(i))), flach = punkte.map((p) => (p[3] > 0.5 ? 1 : 0)), breit = Math.round(0.45 / DT);
    const glatt = (w, weite) => w.map((_, i) => { let s = 0, m = 0; for (let j = -weite; j <= weite; j++) { const k = i + j; if (flach[eng(k, 0, n - 1)] !== flach[i]) continue; const g = 1 + Math.cos((Math.PI * j) / (weite + 1)); s += w[eng(k, 0, n - 1)] * g; m += g; } return s / m; });
    const x = glatt(punkte.map((p) => p[1]), breit), z = glatt(punkte.map((p) => -p[2]), breit), v = x.map((_, i) => (i && flach[i] === flach[i - 1] ? Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) / DT : 0));
    const s = []; v.reduce((a, b, i) => (s[i] = a + b * DT), 0);
    // Blick: beim Gehen nach vorn, bei einer Tätigkeit dorthin, wo sie etwas tut, sonst wie zuletzt
    const r = Array(n).fill(null);
    for (let i = 1; i < n; i++) if (v[i] > 0.12) r[i] = Math.atan2(x[i] - x[i - 1], z[i] - z[i - 1]);
    for (const [von, bis, , w = {}] of tut) if (w.blick !== undefined) for (let i = Math.max(0, Math.round((von - 0.5) / DT)); i < Math.min(n, (bis + 0.2) / DT); i++) r[i] = vomBlick(w.blick);
    let letzt = r.find((a) => a !== null) ?? vomBlick(180);
    for (let i = 0; i < n; i++) { const a = r[i] ?? letzt; letzt = r[i] = letzt + winkel(a - letzt); }
    const blick = glatt(r, Math.round(0.6 / DT));
    // Im Bett führen die Bewegungen sie allein, der Platz bleibt.
    for (const [von, bis, pose] of tut) if (/^bett/.test(pose)) for (let i = Math.max(0, Math.round(von / DT)); i < Math.min(n, bis / DT); i++) { flach[i] = 0; x[i] = SITZE.bett.platz[0]; z[i] = -SITZE.bett.platz[1]; v[i] = 0; r[i] = blick[i] = vomBlick(SITZE.bett.blick); }
    const plan = { n, x, z, v, s, r: blick, flach, tut };
    plaene.set(szene, plan);
    return plan;
  }
  let filmZuletzt = null, wach = 0, flachWar = false;
  // sek: Stelle in der Szene. ort: 'bett' oder 'boden', wenn sie liegt. richtung: wohin der Kopf zeigt. neu: die Szene beginnt gerade
  function filme(dt, { szene, sek, ort, richtung, neu }) {
    const p = filmplan(szene), l = L(), erst = neu || film !== szene;
    film = szene; etappen = []; anstehend = null; pfad = null; sitz = null; phase = null; k.sitzhoehe = 0; k.arm = null;
    const war = erst || Math.abs(sek - filmT) > 9 ? null : filmT;
    filmT = war === null ? sek : filmT + (sek - filmT) * (1 - Math.exp(-dt * 11));
    if (Math.abs(filmT - sek) < 0.003) filmT = sek;
    const wo = (t) => { const f = eng(t / DT, 0, p.n - 1), i = Math.floor(f), j = Math.min(p.n - 1, i + 1), a = p.flach[i] === p.flach[j] ? f - i : 0, m = (w) => w[i] + (w[j] - w[i]) * a; return { x: m(p.x), z: m(p.z), v: m(p.v), s: m(p.s), r: m(p.r), flach: p.flach[i] === 1 }; };
    const q = wo(filmT), a = war === null ? q : wo(war), geht = Math.abs(q.s - a.s) > 1e-5 || Math.abs(q.r - a.r) > 1e-5;
    wach = geht ? 1 : Math.max(0, wach - dt * 3); // Hält das Scrollen mitten im Schritt an, stellt sie sich hin.
    if (q.flach !== flachWar) { blendet = erst ? 0 : Math.max(0, blendet - dt * 3.4); if (!blendet) { flachWar = q.flach; k.liegt = q.flach; k.loese(); filmZuletzt = 'neu'; } } else blendet = Math.min(1, blendet + dt * 2.8);
    if (erst) { blendet = 1; flachWar = q.flach; k.liegt = q.flach; k.loese(); k.traegt = null; filmZuletzt = 'neu'; }
    if (flachWar) {
      const [bx, by] = SITZE.bett.platz;
      if (q.flach) { if (ort === 'bett') l.stelle(bx, -by, vomBlick(180)); else l.stelle(q.x, q.z, richtung - Math.PI / 2); }
      
      if (filmZuletzt !== 'liegt') { k.spiele(ort === 'bett' ? 'bett_ruecken_schlaeft' : 'boden_liegen', { ueber: 0 }); filmZuletzt = 'liegt'; }
    } else if (!q.flach) {
      Object.assign(l, { x: q.x, z: q.z, r: q.r, v: q.v * wach, w: q.v < 0.05 && dt ? winkel(q.r - a.r) / dt : 0, weg: q.s - a.s, dreh: winkel(q.r - a.r), liste: [] });
      const t = p.tut.find(([von, bis]) => filmT >= von && filmT < bis) ?? null;
      if (t !== filmZuletzt) {
        const [, , pose, w = {}] = t ?? [], imBett = /^bett/.test(pose ?? '') && /^bett/.test(filmZuletzt?.[2] ?? ''), gleich = imBett || filmZuletzt === 'neu' ? { ueber: 0 } : {};
        if (filmZuletzt === 'neu') k.spiele('gang', { ueber: 0 });
        filmZuletzt = t;
        if (t) t.lauf = m.tue(pose, w.tuer ? { ...w, ...gleich, hand: () => tueren.klinke(w.tuer, 1), teil: tueren.teil(w.tuer, 1) } : { ...w, ...gleich }); else { const o = k.oben(), aus = `${o.name}_aus`; if (o.schleife && k.hat(aus) && war !== null && filmT > war) k.reihe([aus], { ...o.wahl, ueber: 0.3 }); else k.spiele('gang', { ueber: erst ? 0 : 0.4 }); }
      }
      if (t?.lauf && !k.info[t[2]]?.schleife && t.lauf === k.oben()) { t.lauf.fest = true; if (t.lauf.naht) t.lauf.folgt = 'halten'; t.lauf.t = Math.min(k.dauer(t[2]) - (t.lauf.naht ? 0 : 0.3), (t[3]?.ab ?? 0) + (filmT - t[0]) * (t[3]?.tempo ?? 1)); }
      k.liegt = k.imBett;
    }
    g.position.set(k.liegt ? l.x : q.x, 0.03, k.liegt ? l.z : q.z);
    if ((ort === 'bett' || k.imBett) && k.liegt) g.position.set(SITZE.bett.platz[0] - 0.05, 0.65, -(SITZE.bett.platz[1] + 0.75));
    return geht || Math.abs(filmT - sek) > 0.002 || k.oben().name !== 'gang';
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
      etappen = []; anstehend = null; pfad = null; sitz = null; phase = null; amBoden = false; blendet = 1; posenname = 'stehen'; k.arm = null; k.liegt = false; k.sitzhoehe = 0; k.traegt = null;
      if (sitzname) stelle(sitzname, schlaeft); else { L().stelle(x, -y, blick === null ? L().r : vomBlick(blick)); k.loese(); k.spiele('gang', { ueber: 0 }); }
      ziel = sitzname === 'bett' ? 'bett' : null;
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
    tue(pose, { hand = null, ab = 0, beide, folgt, tempo = 1, teil = null, ueber = 0.4 } = {}) {
      if (!k) return null;
      posenname = pose;
      const h = !hand ? null : typeof hand === 'function' ? hand : () => _h.set(hand[0], hand[2], -hand[1]), name = k.hat(`${pose}_an`) ? [`${pose}_an`, pose] : [pose, ...(folgt ?? [])];
      if (!k.hat(name[0])) return null;
      return k.reihe(name, { hand: h, ab, beide: beide ?? /^(waschen|vorbeugen)/.test(pose), tempo, teil, ueber });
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
      etappen = [{ art: 'weg', punkte: [griff.platz], blick: griff.r }, { ...griff, tun }];
      return true;
    },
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
