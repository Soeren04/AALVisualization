// Klänge ohne Dateien, alles wird im Browser erzeugt. Ton gibt es nur nach einem Klick auf etwas, das klingt.
let ac = null, summe = null, stumm = false;
const zuletzt = {}; // Teilgeräusch -> Zeit
const laufend = new Map(); // Name -> { stopp }

function anlage() {
  if (!ac && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null; // vor dem ersten Klick bleibt es still
  if (!ac) {
    const Art = window.AudioContext ?? window.webkitAudioContext;
    if (!Art) return null;
    ac = new Art();
    summe = ac.createGain();
    summe.gain.value = stumm ? 0 : 0.5;
    const sanft = ac.createDynamicsCompressor();
    summe.connect(sanft).connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

// Ein angeschlagener Ton, der ausklingt. teile: [Vielfaches der Frequenz, Stärke, Ausklang]
function schlag(ziel, f, wann, kraft, dauer, teile = [[1, 1, 1]], form = 'sine') {
  for (const [mal, stark, lang] of teile) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = form;
    o.frequency.value = f * mal;
    g.gain.setValueAtTime(0.0001, wann);
    g.gain.exponentialRampToValueAtTime(kraft * stark, wann + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, wann + dauer * lang);
    o.connect(g).connect(ziel);
    o.start(wann);
    o.stop(wann + dauer * lang + 0.05);
  }
}
const GLOCKE = [[1, 1, 1], [2.01, 0.45, 0.6], [2.98, 0.22, 0.4], [4.2, 0.12, 0.25]];

let rauschen = null;
function rausche() {
  if (!rauschen) {
    rauschen = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const q = ac.createBufferSource();
  q.buffer = rauschen;
  q.loop = true;
  return q;
}

const EINMAL = {
  gong(t) { schlag(summe, 659.3, t, 0.5, 2.2, GLOCKE); schlag(summe, 523.3, t + 0.55, 0.5, 2.8, GLOCKE); },
  klingel(t) { for (let i = 0; i < 9; i++) schlag(summe, 1480, t + i * 0.055, 0.16, 0.3, GLOCKE); },
  telefon(t) { for (const start of [0, 2]) for (let i = 0; i < 24; i++) schlag(summe, i % 2 ? 1180 : 940, t + start + i * 0.042, 0.13, 0.34, GLOCKE); },
  wecker(t) { for (const start of [0, 0.9]) for (let i = 0; i < 16; i++) schlag(summe, i % 2 ? 2350 : 2100, t + start + i * 0.04, 0.09, 0.16, GLOCKE); },
  standuhr(t) { for (let i = 0; i < 2; i++) schlag(summe, 196, t + i * 1.6, 0.5, 4.5, [[1, 1, 1], [2.4, 0.5, 0.7], [3.9, 0.25, 0.4], [5.6, 0.12, 0.25]]); },
  spieluhr(t) { let n = 0; for (const h of [0, 4, 7, 12, 7, 4, 9, 7, 5, 4, 2, 0]) schlag(summe, 1046.5 * 2 ** (h / 12), t + n++ * 0.28, 0.14, 0.9, [[1, 1, 1], [3.9, 0.2, 0.2]]); },
  // Kleine Geräusche beim Anfassen
  schalter(t) { klacks(t, 2600, 0.12, 0.018); klacks(t + 0.02, 1700, 0.07, 0.02); },
};
// Leises Schleifen, solange etwas gleitet
function schleife(t, f, kraft, dauer) {
  const q = rausche(), filter = ac.createBiquadFilter(), g = ac.createGain();
  filter.type = 'lowpass'; filter.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(kraft, t + dauer * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + dauer);
  q.connect(filter).connect(g).connect(summe);
  q.start(t, Math.random() * 2);
  q.stop(t + dauer + 0.02);
}
// Türen, Schubladen, Knöpfe: art aus bewegungsart.js, was und wann meldet bewegung.js. k: Schwung, kleine Wege klingen leiser.
const TEILE = {
  zimmertuer: { griff: (t) => { klacks(t, 1500, 0.05, 0.02); klacks(t + 0.09, 950, 0.05, 0.03); }, zu: (t, k) => { klacks(t, 420, 0.3 * k, 0.07); klacks(t + 0.045, 260, 0.2 * k, 0.09); klacks(t + 0.09, 1300, 0.05, 0.02); } },
  fenster: { griff: (t) => klacks(t + 0.12, 800, 0.07, 0.04), zu: (t, k) => { klacks(t, 320, 0.22 * k, 0.08); klacks(t + 0.16, 800, 0.07, 0.04); } },
  schranktuer: { los: (t) => klacks(t, 1100, 0.05, 0.02), zu: (t, k) => klacks(t, 620, 0.14 * k, 0.04) },
  kuehlschrank: { los: (t) => { klacks(t, 230, 0.16, 0.09); klacks(t + 0.02, 800, 0.03, 0.05); }, zu: (t, k) => klacks(t, 180, 0.24 * k, 0.12) },
  bullauge: { los: (t) => klacks(t, 1300, 0.1, 0.025), zu: (t, k) => { klacks(t, 380, 0.18 * k, 0.05); klacks(t + 0.03, 1500, 0.08, 0.02); } },
  schublade: { griff: (t, k) => schleife(t, 420, 0.035 * k, 0.6), gleitet: (t, k) => schleife(t, 420, 0.035 * k, 0.6), anschlag: (t, k) => klacks(t, 340, 0.08 * k, 0.05), zu: (t, k) => klacks(t, 430, 0.15 * k, 0.06) },
  klappe: { los: (t) => klacks(t, 900, 0.05, 0.025), zu: (t, k) => klacks(t, 460, 0.16 * k, 0.06) },
  deckel: { zu: (t, k) => klacks(t, 540, 0.1 * k, 0.05) },
  fach: { los: (t) => klacks(t, 2600, 0.06, 0.012), zu: (t, k) => klacks(t, 2100, 0.08 * k, 0.015) },
  waehler: { anschlag: (t) => klacks(t, 1900, 0.05, 0.015), zu: (t) => klacks(t, 1900, 0.05, 0.015) },
  taste: { anschlag: (t) => klacks(t, 1800, 0.06, 0.018) },
  heben: { zu: (t, k) => klacks(t, 760, 0.05 * k, 0.03) },
};
function klacks(t, f, kraft, dauer) {
  const q = rausche(), filter = ac.createBiquadFilter(), g = ac.createGain();
  filter.type = 'bandpass'; filter.frequency.value = f; filter.Q.value = 1.4;
  g.gain.setValueAtTime(kraft, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  q.connect(filter).connect(g).connect(summe);
  q.start(t, Math.random() * 2);
  q.stop(t + dauer + 0.02);
}

// Dauerklänge geben eine Funktion zum Beenden zurück.
const DAUER = {
  // Eine leise Walzermelodie, jedes Mal ein wenig anders, wie aus einem kleinen Lautsprecher.
  radio() {
    const aus = ac.createGain(), tief = ac.createBiquadFilter(), hoch = ac.createBiquadFilter(), band = rausche(), leise = ac.createGain();
    tief.type = 'lowpass'; tief.frequency.value = 3200;
    hoch.type = 'highpass'; hoch.frequency.value = 280;
    leise.gain.value = 0.006;
    aus.gain.value = 0.55;
    aus.connect(hoch).connect(tief).connect(summe);
    band.connect(leise).connect(hoch);
    band.start();
    const AKKORDE = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], viertel = 0.42;
    let takt = 0, wann = ac.currentTime + 0.1, letzter = 7;
    const uhr = setInterval(() => {
      while (wann < ac.currentTime + 1.2) {
        const [a, b, c] = AKKORDE[Math.floor(takt / 2) % 4], ton = (h) => 261.6 * 2 ** (h / 12);
        schlag(aus, ton(a - 12), wann, 0.2, 1, [[1, 1, 1], [2, 0.3, 0.6]], 'triangle');
        for (const i of [1, 2]) for (const h of [b, c]) schlag(aus, ton(h), wann + i * viertel, 0.06, 0.4, [[1, 1, 1]], 'triangle');
        for (let i = 0; i < 3; i++) {
          if (i && Math.random() < 0.3) continue;
          const wahl = [a + 12, b + 12, c + 12, a + 24].sort((x, y) => Math.abs(x - letzter) - Math.abs(y - letzter));
          letzter = wahl[Math.floor(Math.random() * 2.2)] ?? wahl[0];
          schlag(aus, ton(letzter), wann + i * viertel, 0.13, 0.8, [[1, 1, 1], [2, 0.35, 0.5], [3, 0.15, 0.3]]);
        }
        wann += 3 * viertel;
        takt++;
      }
    }, 250);
    return () => { clearInterval(uhr); aus.gain.setTargetAtTime(0, ac.currentTime, 0.08); band.stop(ac.currentTime + 0.4); setTimeout(() => { aus.disconnect(); hoch.disconnect(); tief.disconnect(); }, 600); };
  },
  // Brummen und Plätschern der Trommel
  trommel() {
    const o = ac.createOscillator(), g = ac.createGain(), q = rausche(), f = ac.createBiquadFilter(), w = ac.createOscillator(), wg = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = 52;
    f.type = 'lowpass'; f.frequency.value = 340;
    w.frequency.value = 0.8; wg.gain.value = 120;
    w.connect(wg).connect(f.frequency);
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.16, ac.currentTime, 0.4);
    o.connect(f); q.connect(f); f.connect(g).connect(summe);
    for (const x of [o, q, w]) x.start();
    return () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.3); for (const x of [o, q, w]) x.stop(ac.currentTime + 1.5); };
  },
  // Wasser: regle(fluss 0 bis 1, tief 0 bis 1). Je voller das Becken, desto dunkler klingt es.
  wasser() {
    const q = rausche(), band = ac.createBiquadFilter(), tief = ac.createBiquadFilter(), g = ac.createGain(), unruhe = ac.createOscillator(), ug = ac.createGain();
    band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 0.5;
    tief.type = 'lowpass'; tief.frequency.value = 5200;
    unruhe.frequency.value = 5.3; ug.gain.value = 160;
    unruhe.connect(ug).connect(band.frequency);
    g.gain.value = 0;
    q.connect(band).connect(tief).connect(g).connect(summe);
    q.start(); unruhe.start();
    const stopp = () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.12); q.stop(ac.currentTime + 0.8); unruhe.stop(ac.currentTime + 0.8); };
    stopp.regle = (fluss, voll) => { g.gain.setTargetAtTime(0.22 * fluss, ac.currentTime, 0.15); band.frequency.setTargetAtTime(2100 - 1300 * voll, ac.currentTime, 0.3); };
    return stopp;
  },
};

export const klang = {
  // Spielt einen einzelnen Klang.
  spiele(name) {
    if (!EINMAL[name] || stumm || !anlage()) return;
    EINMAL[name](ac.currentTime + 0.02);
  },
  // Geräusch eines beweglichen Teils. Gehen viele zugleich, klingt jede Art nur einmal.
  teil(art, was, kraft = 1) {
    const ton = TEILE[art]?.[was];
    if (!ton || stumm || !anlage()) return;
    const jetzt = ac.currentTime, wort = art + was;
    if (jetzt - (zuletzt[wort] ?? -1) < 0.05) return;
    zuletzt[wort] = jetzt;
    ton(jetzt + 0.005, Math.max(0.15, kraft));
  },
  // Startet oder beendet einen Dauerklang. wer unterscheidet mehrere Quellen gleicher Art.
  dauer(name, an, wer = name) {
    const da = laufend.get(wer);
    if (!an) { da?.(); laufend.delete(wer); return null; }
    if (da) return da;
    if (!DAUER[name] || !anlage()) return null;
    const stopp = DAUER[name]();
    laufend.set(wer, stopp);
    return stopp;
  },
  einmalig: (name) => !!EINMAL[name],
  get stumm() { return stumm; },
  set stumm(an) { stumm = an; if (summe) summe.gain.setTargetAtTime(an ? 0 : 0.5, ac.currentTime, 0.03); },
  ruhe() { for (const [wer, stopp] of laufend) { stopp(); laufend.delete(wer); } },
};
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
