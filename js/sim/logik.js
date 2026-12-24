// Ablauflogik der acht Automatisierungen. Kein Bildschirm, kein 3D: nur Zustand, Uhr und Fristen.
// Die Zeit läuft in Sekunden ab Mitternacht des ersten Tages. "annahme: true" heißt: Der Wert ist frei gewählt.

export const MIN = 60, STD = 3600, TAG = 86400;

export const ZEITEN = {
  bad: 10 * MIN, stufe: 5 * MIN,
  herdAnsage: 10 * MIN, herdAus: 20 * MIN, herdSperre: 5 * STD,
  tablettenAnsage: 10 * STD, tablettenMeldung: 11.5 * STD,
  nachtlicht: [22 * STD, 6.5 * STD], tuer: [22 * STD, 6 * STD], tuerFrist: 3 * MIN,
  stufenDauer: 6 * STD, stufenNacht: [21 * STD, 8 * STD],
  // Annahmen
  sensorausfall: 15 * MIN, rauchWiederholung: 30, rauchAnsageEnde: 10 * MIN, rauchEnde: 10 * MIN, morgen: [6.5 * STD, 10 * STD],
};

export const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const ORTE = {
  bett: 'im Bett', bettkante: 'an der Bettkante', schlafzimmer: 'im Schlafzimmer', flur: 'im Flur', kueche: 'in der Küche',
  bad: 'im Bad', wohnzimmer: 'im Wohnzimmer', gaestezimmer: 'im Gästezimmer', balkon: 'auf dem Balkon', draussen: 'außerhalb der Wohnung',
};
export const SENSOREN = {
  bad: 'Radar im Bad', kueche: 'Bewegungsmelder Küche', flur: 'Bewegungsmelder Flur', bettkante: 'Bewegungsmelder an der Bettkante',
  bett: 'Bettsensor', tuer: 'Türkontakt Wohnungstür', schrank: 'Türkontakt am Medikamentenschrank',
  rauchFlur: 'Rauchmelder Flur', rauchSchlafzimmer: 'Rauchmelder Schlafzimmer', rauchGaestezimmer: 'Rauchmelder Gästezimmer', wasser: 'Wassermelder im Bad',
};
const LICHTER = ['schlafzimmer', 'flur', 'bad'];
const HERDTEIL = { ofen: 'den Backofen' }; // alles andere ist eine Kochplatte
const BEREICH = { bett: 'schlafzimmer', bettkante: 'schlafzimmer', balkon: 'wohnzimmer' }; // Orte ohne Flur dazwischen

export const uhr = (t) => {
  const m = Math.floor((((t % TAG) + TAG) % TAG) / 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const imFenster = (t, [von, bis]) => {
  const u = ((t % TAG) + TAG) % TAG;
  return von < bis ? u >= von && u < bis : u >= von || u < bis;
};

export function neueLogik({ start = 9 * STD, ort = 'wohnzimmer', wochentag = 2, termin = 'Heute kommt der Pflegedienst.', hell = null, fach = 'voll' } = {}) {
  const s = {
    zeit: start, wochentag, termin, hellVorgabe: hell,
    ort, aktiv: true,
    letzte: {},                 // Sensor -> letzte Reaktion
    zuletzt: null,              // { sensor, zeit }
    ausfall: new Set(),
    badBelegt: ort === 'bad', radarVerloren: false,
    notfall: null,              // { stufe: 1..4, wer }
    herdAn: false, herdTeile: new Set(), herdStrom: true, herdRef: start, sperreBis: null, laengerBis: null,
    fach, schrankOffen: false, tabletten: 'offen', genommenUm: null,
    licht: Object.fromEntries(LICHTER.map((l) => [l, { selbst: false, wuensche: new Set() }])),
    tuerOffen: false, tuerAlarm: null, // { phase: 1|2, zuSeit, ingrid }
    stufe: 3, stufeBis: null, kameraAusBis: null, anfrage: false,
    rauch: new Set(), rauchAlarm: false, rauchOrte: [], ansageBis: 0, wasser: false,
    morgenTag: ort !== 'bett' && start % TAG >= ZEITEN.morgen[0] ? Math.floor(start / TAG) : -1, // ist sie schon auf, war die Ansage schon
  };
  const fristen = new Map();
  const hoerer = new Set();
  const melde = (art, daten) => { const e = { art, zeit: s.zeit, ...daten }; hoerer.forEach((h) => h(e)); };

  // ---------- Hilfen ----------
  const nachts = () => imFenster(s.zeit, ZEITEN.stufenNacht);
  const stufe = () => (nachts() ? 3 : s.stufe);
  const lebt = (sensor) => !s.ausfall.has(sensor);
  const hellDraussen = () => s.hellVorgabe ?? imFenster(s.zeit, [8 * STD, 17 * STD]);
  const kameraStrom = () => stufe() === 3 && s.kameraAusBis === null;
  const lichtAn = (l) => s.licht[l].wuensche.size > 0 || s.licht[l].selbst;
  const wuenscht = (wer) => LICHTER.some((l) => s.licht[l].wuensche.has(wer));

  function frist(name, wann, tun, art = 'frist') { fristen.set(name, { wann, tun, art }); }
  const loesche = (...namen) => namen.forEach((n) => fristen.delete(n));
  // Hält eine Frist genau so lange, wie ihre Bedingung gilt.
  function halte(name, gilt, wann, tun) {
    if (!gilt) fristen.delete(name);
    else if (fristen.get(name)?.wann !== wann) frist(name, wann, tun);
  }

  const protokoll = (text, art = 'info', mehr = {}) => melde('protokoll', { text, klasse: art, ...mehr });
  function ansage(text, { orte = ['flur', 'schlafzimmer'], dringend = false, annahme = false, wiederholung = false } = {}) {
    if (s.rauchAlarm && !dringend) return protokoll(`Ansage entfällt wegen Rauchalarm: „${text}“`);
    melde('ansage', { text, orte, dringend, annahme, wiederholung });
  }
  const meldung = (an, thema, text, { ton = 'normal', karte = false, annahme = false } = {}) => melde('meldung', { an, thema, text, ton, karte, annahme });

  function wuensche(wer, lichter = LICHTER) {
    lichter.forEach((l) => s.licht[l].wuensche.add(wer));
    melde('aktor', { was: 'licht' });
  }
  // Danach gilt wieder, was vorher war oder was Margarete inzwischen selbst gewählt hat.
  function verzichte(wer) {
    LICHTER.forEach((l) => s.licht[l].wuensche.delete(wer));
    melde('aktor', { was: 'licht' });
  }

  // ---------- Sensoren ----------
  function reagiert(sensor) {
    if (!lebt(sensor)) return;
    s.letzte[sensor] = s.zeit;
    if (stufe() > 0) s.zuletzt = { sensor, zeit: s.zeit };
    melde('sensor', { sensor });
    if (sensor !== 'bad' && s.badBelegt && s.ort !== 'bad') { s.badBelegt = false; s.radarVerloren = false; if (s.notfall?.stufe === 1) beendeNotfall('Margarete hat das Bad verlassen.'); }
    if (sensor === 'bad') {
      s.badBelegt = true; s.radarVerloren = false;
      if (s.notfall?.stufe === 1 && s.notfall.quelle === 'bad') beendeNotfall('Bewegung im Bad erkannt.');
    }
    if (sensor === 'kueche') s.herdRef = s.zeit;
    if (sensor === 'flur') morgenansage();
    if (s.tuerAlarm && !s.tuerOffen) entwarneTuer(sensor);
  }
  const RAUMSENSOR = { bad: 'bad', kueche: 'kueche', flur: 'flur', bett: 'bett', bettkante: 'bettkante' };

  function pruefe() {
    const st = stufe(), z = s.zeit;
    // Solange sich Margarete im Raum bewegt, zählt die Zeit nicht.
    const badRuhig = s.badBelegt && lebt('bad') && !(s.ort === 'bad' && s.aktiv && !s.radarVerloren);
    halte('bad', badRuhig && st >= 1 && !s.notfall && !s.rauchAlarm, (s.letzte.bad ?? z) + ZEITEN.bad, badAnsage);

    const kuecheRuhig = lebt('kueche') && !(s.ort === 'kueche' && s.aktiv);
    const herdWache = s.herdAn && s.herdStrom && kuecheRuhig && st >= 1 && s.laengerBis === null;
    halte('herdAnsage', herdWache && z < s.herdRef + ZEITEN.herdAnsage, s.herdRef + ZEITEN.herdAnsage, () => ansage('Mama, der Herd ist noch an. Schau bitte kurz in die Küche.', { orte: ['flur'] }));
    halte('herdAus', herdWache, s.herdRef + ZEITEN.herdAus, () => sperreHerd('Der Herd war 20 Minuten unbeaufsichtigt und ist jetzt aus.'));

    // Kamera war heute aus: Das System weiß nicht mehr, ob die Tabletten genommen wurden.
    if (!kameraStrom() && s.tabletten === 'offen' && z % TAG < 23.9 * STD) s.tabletten = 'unbekannt';
    if (s.ausfall.has('schrank') && s.tabletten === 'offen') s.tabletten = 'unbekannt';
    melde('stand', {});
  }

  // ---------- 1 Bad und Notfallkette ----------
  function badAnsage() {
    s.notfall = { stufe: 1, quelle: 'bad', wer: null };
    protokoll('Bad: 10 Minuten keine Bewegung.', 'warn');
    ansage('Mama, ist alles in Ordnung? Drück bitte den Knopf neben dir.');
    frist('notfall', s.zeit + ZEITEN.stufe, () => {
      s.notfall.stufe = 2;
      meldung('Julia', 'notfall', 'Bad: keine Bewegung und keine Antwort auf die Ansage. Bitte kümmere dich.', { ton: 'laut' });
      frist('notfall', s.zeit + ZEITEN.stufe, () => {
        s.notfall.stufe = 3;
        meldung('Ingrid M.', 'notfall', 'Margarete Brenner reagiert im Bad nicht, ihre Tochter ist nicht erreichbar. Bitte sehen Sie nach.', { ton: 'laut' });
        frist('notfall', s.zeit + ZEITEN.stufe, zentrale);
      });
    });
  }
  function zentrale() {
    loesche('notfall');
    s.notfall.stufe = 4;
    meldung('Hausnotrufzentrale', 'notfall', 'Hilferuf für Margarete Brenner: keine Bewegung im Bad. Tochter und Nachbarin sind nicht erreichbar oder kommen nicht hinein.', { ton: 'laut' });
    protokoll('Der Weg zur Zentrale ist hier vereinfacht dargestellt.', 'info', { annahme: true });
  }
  function beendeNotfall(grund) {
    loesche('notfall');
    s.notfall = null;
    s.letzte.bad = s.zeit;
    protokoll(`Notfallkette beendet: ${grund}`, 'gut');
  }

  // ---------- 2 Herd ----------
  function sperreHerd(grund) {
    if (s.sperreBis !== null) return;
    const lief = s.herdAn;
    s.herdAn = false; s.herdTeile.clear(); s.herdStrom = false; s.laengerBis = null;
    loesche('laenger');
    s.sperreBis = s.zeit + ZEITEN.herdSperre;
    // Solange es brennt, bleibt der Herd aus. Eine abgelaufene Sperre endet dann mit dem Rauchalarm.
    frist('sperre', s.sperreBis, () => { if (!s.rauchAlarm) gibHerdFrei('Sperre nach 5 Stunden beendet.'); });
    melde('aktor', { was: 'herd' });
    protokoll(`Schütz trennt Kochfeld und Backofen vom Strom${lief ? '' : ' (der Herd war aus)'}.`, 'warn');
    meldung('Julia', 'herd', `${grund} Du kannst ihn freigeben, sonst endet die Sperre um ${uhr(s.sperreBis)} Uhr.`);
  }
  function gibHerdFrei(grund) {
    loesche('sperre');
    s.sperreBis = null; s.herdStrom = true;
    melde('aktor', { was: 'herd' });
    protokoll(`Herd hat wieder Strom: ${grund} Er bleibt aus, bis ihn jemand einschaltet.`, 'gut');
  }

  // ---------- 3 Medikamente ----------
  function tablettenZeit(spaet) {
    const st = stufe();
    if (st === 0) return;
    if (s.tabletten === 'genommen') return protokoll(`Tabletten: heute um ${uhr(s.genommenUm)} Uhr genommen, keine ${spaet ? 'Meldung' : 'Ansage'} nötig.`, 'gut');
    if (s.tabletten === 'unbekannt') return meldung('Julia', 'tabletten', `Tabletten: unbekannt. ${st === 1 ? 'Mama hat Besuch, die' : 'Die'} Schrankkamera war heute aus, deshalb weiß das System nicht, ob Mama sie genommen hat.`);
    if (spaet) meldung('Julia', 'tabletten', 'Tabletten: Bis 11:30 Uhr heute nicht genommen.');
    else ansage('Mama, deine Tabletten von heute liegen noch im Schrank.', { orte: ['flur'] });
  }

  // ---------- 5 Wohnungstür ----------
  function entwarneTuer(sensor) {
    const text = `Entwarnung: Die Tür ist zu und ${sensor === 'bad' ? 'das' : 'der'} ${SENSOREN[sensor]} hat reagiert.`;
    meldung('Julia', 'tuer', text);
    if (s.tuerAlarm.ingrid) meldung('Ingrid M.', 'tuer', text, { ton: 'ohne Ton' });
    s.tuerAlarm = null;
    loesche('tuer');
    verzichte('tuer');
    protokoll('Das Licht im Flur ist wieder wie vorher.', 'gut');
  }
  function tuerFrist() {
    s.tuerAlarm.phase = 2; s.tuerAlarm.ingrid = true;
    const text = s.tuerOffen
      ? 'Die Wohnungstür ist seit 3 Minuten offen. Mama ist vermutlich hinausgelaufen.'
      : 'Die Wohnungstür ist zu, aber seitdem hat kein Sensor in der Wohnung reagiert. Mama ist vermutlich draußen.';
    meldung('Julia', 'tuer', text, { ton: 'laut' });
    meldung('Ingrid M.', 'tuer', text.replace('Mama', 'Margarete Brenner'), { ton: 'ohne Ton' });
  }

  // ---------- 7 Rauch ----------
  const melderNamen = () => s.rauchOrte.map((r) => `im ${r}`).join(', ').replace(/, ([^,]*)$/, ' und $1');
  function standort() {
    if (!s.zuletzt) return 'Standort unbekannt';
    const { sensor, zeit } = s.zuletzt, m = Math.floor((s.zeit - zeit) / 60);
    return `zuletzt ${ORTE[sensor]} erkannt, ${m < 1 ? 'gerade eben' : m === 1 ? 'vor 1 Minute' : `vor ${m} Minuten`} (${uhr(zeit)} Uhr)`;
  }
  function starteRauchalarm() {
    const neu = !s.rauchAlarm;
    s.rauchAlarm = true;
    if (neu) {
      loesche('notfall');
      if (s.notfall) { protokoll('Der Rauchalarm geht vor, die Notfallkette ruht.'); s.notfall = null; }
      wuensche('rauch');
      protokoll('Lichter in Schlafzimmer, Flur und Bad gehen an.');
      s.ansageBis = s.zeit + ZEITEN.rauchAnsageEnde;
      const sprich = (wiederholung) => {
        ansage('Mama, es brennt. Geh bitte sofort aus der Wohnung.', { dringend: true, wiederholung });
        if (s.zeit + ZEITEN.rauchWiederholung < s.ansageBis) frist('rauchAnsage', s.zeit + ZEITEN.rauchWiederholung, () => sprich(true), 'still');
      };
      sprich(false);
      sperreHerd('Der Herd ist wegen des Rauchalarms aus.');
    }
    const vor = neu ? '' : 'Neuer Stand: ';
    meldung('Julia', 'rauch', `${vor}Rauchmelder ${melderNamen()}. Margarete ${standort()}. Nicht in die Wohnung gehen, 112 rufen.`, { ton: 'laut', karte: true });
    meldung('Ingrid M.', 'rauch', `${vor}Rauchalarm bei Margarete Brenner, Rauchmelder ${melderNamen()}. Margarete ${standort()}. Nicht in die Wohnung gehen, 112 rufen.`, { ton: 'laut', karte: true });
  }

  // ---------- 8 Morgenansage ----------
  function morgenansage() {
    const tag = Math.floor(s.zeit / TAG);
    if (s.morgenTag === tag || stufe() < 2 || !imFenster(s.zeit, ZEITEN.morgen) || s.rauchAlarm) return;
    s.morgenTag = tag;
    ansage(`Guten Morgen, heute ist ${WOCHENTAGE[(s.wochentag + tag) % 7]}.${s.termin ? ` ${s.termin}` : ''}`, { orte: ['flur'] });
  }

  // ---------- Sicherheitsstufen ----------
  const spaetestens = () => { // nach 6 Stunden, längstens bis 21 Uhr
    const heute21 = Math.floor(s.zeit / TAG) * TAG + ZEITEN.stufenNacht[0];
    return Math.min(s.zeit + ZEITEN.stufenDauer, heute21);
  };
  function aufDrei(grund) {
    const war = s.stufe !== 3 || s.kameraAusBis !== null;
    s.stufe = 3; s.stufeBis = null; s.kameraAusBis = null; s.anfrage = false;
    loesche('stufe');
    if (war) { protokoll(`Wieder Stufe 3: ${grund}`, 'gut'); melde('aktor', { was: 'kamera' }); }
  }

  const taegliche = new Map(); // Name -> stellt die Frist neu
  function taeglich(name, um, tun, art) {
    const los = () => { tun(); frist(name, s.zeit + TAG, los, art); };
    const stelle = () => {
      const wann = Math.floor(s.zeit / TAG) * TAG + um;
      frist(name, wann <= s.zeit ? wann + TAG : wann, los, art);
    };
    taegliche.set(name, stelle);
    stelle();
  }
  const neuerTag = () => { s.tabletten = 'offen'; s.genommenUm = null; s.fach = 'voll'; };
  taeglich('tab10', ZEITEN.tablettenAnsage, () => tablettenZeit(false), 'uhr');
  taeglich('tab1130', ZEITEN.tablettenMeldung, () => tablettenZeit(true), 'uhr');
  taeglich('mitternacht', 0, neuerTag, 'still');
  taeglich('nachtEnde', ZEITEN.nachtlicht[1], () => {
    if (wuenscht('nacht')) { verzichte('nacht'); protokoll('Die Nacht ist vorbei: Das Licht ist wieder wie vorher.', 'info', { annahme: true }); }
  }, 'still');

  // ---------- Eingriffe ----------
  const l = {
    s, stufe, nachts, hellDraussen, kameraStrom, lichtAn, standort, lebt,
    hoere(f) { hoerer.add(f); return () => hoerer.delete(f); },

    // Lässt die Uhr weiterlaufen und löst fällige Fristen in der richtigen Reihenfolge aus.
    vor(sekunden) {
      const ende = s.zeit + sekunden;
      for (;;) {
        let name = null;
        for (const [n, f] of fristen) if (f.wann <= ende && (name === null || f.wann < fristen.get(name).wann)) name = n;
        if (name === null) break;
        const f = fristen.get(name);
        fristen.delete(name);
        s.zeit = Math.max(s.zeit, f.wann);
        auffrischen();
        f.tun();
        pruefe();
      }
      s.zeit = ende;
      auffrischen();
    },
    // Nächste Frist, die etwas Sichtbares auslöst.
    naechste() {
      const w = [...fristen.values()].filter((f) => f.art !== 'still').map((f) => f.wann);
      return w.length ? Math.min(...w) : null;
    },
    fristen: () => [...fristen].map(([name, f]) => ({ name, wann: f.wann })),

    // Margarete geht an einen Ort. Zwischen zwei Räumen liegt immer der Flur.
    geh(ziel) {
      const von = s.ort;
      if (von === ziel) { l.bewegt(true); return; }
      s.aktiv = true;
      s.ort = ziel;
      if (von === 'bett') {
        reagiert('bettkante');
        const dunkel = !hellDraussen();
        if ((lebt('bettkante') || lebt('bett')) && imFenster(s.zeit, ZEITEN.nachtlicht) && stufe() >= 2) {
          if (dunkel) { wuensche('nacht'); protokoll('Margarete steht auf: Orientierungslichter an.'); } else protokoll('Es ist hell genug, das Licht bleibt aus.');
        }
      }
      const durchFlur = von !== 'flur' && ziel !== 'flur' && (BEREICH[von] ?? von) !== (BEREICH[ziel] ?? ziel);
      if (durchFlur) reagiert('flur');
      if (ziel === 'draussen') { pruefe(); return; }
      if (RAUMSENSOR[ziel]) reagiert(RAUMSENSOR[ziel]);
      if (ziel === 'bett') {
        s.aktiv = false;
        if (lebt('bett') && wuenscht('nacht')) { verzichte('nacht'); protokoll('Margarete liegt wieder im Bett: Das Licht ist wieder wie vorher.', 'gut'); }
      }
      pruefe();
    },
    bewegt(an) {
      if (an && s.ort !== 'draussen') { s.aktiv = true; if (RAUMSENSOR[s.ort]) reagiert(RAUMSENSOR[s.ort]); }
      if (!an) { auffrischen(); s.aktiv = false; }
      pruefe();
    },
    radarVerliert() { s.radarVerloren = true; s.aktiv = false; protokoll('Das Radar erkennt niemanden mehr. Weil kein anderer Sensor reagiert hat, gilt das Bad weiter als belegt.', 'warn'); pruefe(); },
    taster() {
      melde('sensor', { sensor: 'taster' });
      if (s.notfall?.stufe === 1) beendeNotfall('Margarete hat den Taster gedrückt.');
      else protokoll('Taster gedrückt. Es wartet keine Nachfrage auf eine Antwort.');
      pruefe();
    },

    juliaKuemmert() { if (s.notfall && !s.notfall.wer) { loesche('notfall'); s.notfall.wer = 'Julia'; protokoll('Julia kümmert sich, die Kette stoppt.', 'gut'); pruefe(); } },
    ingridKommt() { if (s.notfall?.stufe === 3) { loesche('notfall'); s.notfall.wer = 'Ingrid M.'; protokoll('Ingrid M. sieht nach, die Kette stoppt.', 'gut'); pruefe(); } },
    ingridKommtNichtRein() { if (s.notfall?.stufe === 3) { protokoll('Ingrid M. kommt nicht hinein.', 'warn'); s.notfall.wer = null; zentrale(); pruefe(); } },
    notfallErledigt() { if (s.notfall) { s.ort = 'bad'; s.aktiv = true; beendeNotfall('Margarete ist versorgt.'); reagiert('bad'); pruefe(); } },

    // teil: Name einer Kochplatte oder 'ofen'. Ohne Angabe schaltet herdAus alles ab.
    herdEin(teil = 'Zone_1') {
      if (!s.herdStrom) { protokoll('Der Herd reagiert nicht, der Strom ist getrennt.', 'warn'); return false; }
      s.herdTeile.add(teil); s.herdAn = true; s.herdRef = s.zeit;
      melde('aktor', { was: 'herd' }); protokoll(`Margarete schaltet ${HERDTEIL[teil] ?? 'eine Kochplatte'} ein.`); pruefe();
      return true;
    },
    herdAus(teil) {
      if (teil) s.herdTeile.delete(teil); else s.herdTeile.clear();
      if (s.herdTeile.size) { melde('aktor', { was: 'herd' }); protokoll(teil === 'ofen' ? 'Der Backofen ist aus.' : 'Eine Kochplatte ist aus.'); pruefe(); return; }
      s.herdAn = false; loesche('laenger'); s.laengerBis = null; melde('aktor', { was: 'herd' }); protokoll('Der Herd ist aus.', 'gut'); pruefe();
    },
    herdFreigeben() {
      if (s.sperreBis === null) return;
      if (s.rauchAlarm) { meldung('Julia', 'herd', 'Während des Rauchalarms bleibt der Herd aus. Danach kannst du ihn freigeben.', { annahme: true }); return; }
      gibHerdFrei('Julia hat ihn freigegeben.'); pruefe();
    },
    ofenLaenger(minuten = 60) {
      if (!s.herdAn) return;
      s.laengerBis = s.zeit + minuten * MIN;
      protokoll(`Julia stellt „Backofen läuft länger“ ein, bis ${uhr(s.laengerBis)} Uhr.`);
      frist('laenger', s.laengerBis, () => { s.laengerBis = null; s.herdRef = s.zeit; protokoll('„Backofen läuft länger“ ist vorbei, die Überwachung zählt wieder.'); });
      pruefe();
    },

    schrankAuf() {
      s.schrankOffen = true;
      melde('aktor', { was: 'schrank' });
      if (lebt('schrank')) {
        melde('sensor', { sensor: 'schrank' });
        if (kameraStrom()) { melde('sensor', { sensor: 'kamera' }); protokoll('Schranktür offen: Die Kamera nimmt auf.'); } else protokoll('Schranktür offen, die Kamera hat keinen Strom.');
        if (s.tabletten === 'genommen' && stufe() >= 2) ansage('Mama, deine Tabletten hast du heute schon genommen.', { orte: ['flur'], annahme: true });
      }
      pruefe();
    },
    nimmTabletten() { if (s.schrankOffen) { s.fach = 'leer'; melde('aktor', { was: 'fach' }); pruefe(); } },
    schrankZu() {
      if (!s.schrankOffen) return;
      s.schrankOffen = false;
      melde('aktor', { was: 'schrank' });
      if (lebt('schrank') && kameraStrom() && s.tabletten !== 'genommen') {
        if (s.fach === 'leer') { s.tabletten = 'genommen'; s.genommenUm = s.zeit; protokoll(`Fach ${WOCHENTAGE[(s.wochentag + Math.floor(s.zeit / TAG)) % 7]} leer, ${uhr(s.zeit)} Uhr.`, 'gut'); }
        else { s.tabletten = 'offen'; protokoll('Das Fach von heute ist noch voll.'); }
      }
      pruefe();
    },

    // Margaretes eigene Wahl geht vor.
    lichtschalter(welches) {
      const an = lichtAn(welches);
      s.licht[welches].wuensche.clear();
      s.licht[welches].selbst = !an;
      melde('aktor', { was: 'licht' });
      protokoll(`Margarete schaltet das Licht (${welches === 'flur' ? 'Flur' : welches === 'bad' ? 'Bad' : 'Schlafzimmer'}) selbst ${an ? 'aus' : 'ein'}.`);
      pruefe();
    },
    setzeHell(an) { s.hellVorgabe = an; pruefe(); },

    // Stellt die Uhr vor, ohne dass dazwischen etwas passiert. Laufende Fristen behalten ihre Restzeit.
    stelleUhr(uhrzeit, neuerOrt = s.ort) {
      const tag = Math.floor(s.zeit / TAG), ziel = tag * TAG + uhrzeit + (uhrzeit <= s.zeit % TAG ? TAG : 0), um = ziel - s.zeit;
      for (const [name, f] of [...fristen]) if (!taegliche.has(name)) f.wann += um;
      for (const k in s.letzte) s.letzte[k] += um;
      if (s.zuletzt) s.zuletzt.zeit += um;
      for (const k of ['herdRef', 'sperreBis', 'laengerBis', 'stufeBis', 'kameraAusBis', 'ansageBis']) if (s[k] !== null) s[k] += um;
      s.zeit = ziel;
      if (Math.floor(ziel / TAG) !== tag) neuerTag();
      for (const f of taegliche.values()) f();
      if (!imFenster(ziel, ZEITEN.nachtlicht) && wuenscht('nacht')) verzichte('nacht');
      s.ort = neuerOrt; s.aktiv = neuerOrt !== 'bett'; s.badBelegt = neuerOrt === 'bad'; s.radarVerloren = false;
      if (RAUMSENSOR[neuerOrt]) { s.letzte[RAUMSENSOR[neuerOrt]] = ziel; s.zuletzt = { sensor: RAUMSENSOR[neuerOrt], zeit: ziel }; }
      pruefe();
    },

    tuerAuf() {
      if (s.tuerOffen) return;
      s.tuerOffen = true;
      melde('aktor', { was: 'tuer' });
      if (lebt('tuer')) {
        melde('sensor', { sensor: 'tuer' });
        if (s.rauchAlarm) protokoll('Wohnungstür offen. Wegen des Rauchalarms keine Türansage, Margarete soll hinausgehen.');
        else if (!imFenster(s.zeit, ZEITEN.tuer)) protokoll('Wohnungstür offen. Tagsüber gibt es keine Ansage und keine Meldung.');
        else if (s.tuerAlarm) protokoll('Wohnungstür offen.');
        else {
          s.tuerAlarm = { phase: 1, ingrid: false };
          wuensche('tuer', ['flur']);
          ansage('Mama, es ist Nacht. Komm wieder rein, es ist noch zu früh.');
          meldung('Julia', 'tuer', 'Die Wohnungstür ist aufgegangen, die Ansage läuft.', { ton: 'laut' });
          frist('tuer', s.zeit + ZEITEN.tuerFrist, tuerFrist);
        }
      }
      pruefe();
    },
    tuerZu() {
      if (!s.tuerOffen) return;
      s.tuerOffen = false;
      melde('aktor', { was: 'tuer' });
      if (lebt('tuer')) { melde('sensor', { sensor: 'tuer' }); protokoll('Wohnungstür zu.'); }
      pruefe();
    },

    sensorAus(sensor) {
      if (!lebt(sensor)) return;
      s.ausfall.add(sensor);
      if (sensor === 'kueche' || sensor === 'bad') protokoll(`${SENSOREN[sensor]} antwortet nicht. Das zählt nicht als „keine Bewegung“, der Schutz ist dort eingeschränkt.`, 'warn');
      else protokoll(`${SENSOREN[sensor]} antwortet nicht.`, 'warn');
      frist(`ausfall-${sensor}`, s.zeit + ZEITEN.sensorausfall, () => {
        if (stufe() >= 1) meldung('Julia', 'geraet', `Sensor ausgefallen: ${SENSOREN[sensor]}. Der Schutz dort ist eingeschränkt.`);
      });
      pruefe();
    },
    sensorAn(sensor) {
      if (lebt(sensor)) return;
      s.ausfall.delete(sensor); loesche(`ausfall-${sensor}`);
      s.letzte[sensor] = s.zeit;
      if (sensor === 'kueche') s.herdRef = s.zeit;
      protokoll(`${SENSOREN[sensor]} antwortet wieder.`, 'gut'); pruefe();
    },

    rauchAn(raum) {
      if (s.rauch.has(raum) || !lebt(`rauch${raum}`)) return;
      s.rauch.add(raum);
      loesche('rauchEnde');
      melde('sensor', { sensor: `rauch${raum}` });
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} löst aus und piept.`, 'alarm');
      if (stufe() === 0) { protokoll('Stufe 0: Das System reagiert nicht, der Rauchmelder piept weiter von selbst.', 'warn'); pruefe(); return; }
      const name = raum === 'Gaestezimmer' ? 'Gästezimmer' : raum;
      if (!s.rauchOrte.includes(name)) { s.rauchOrte.push(name); starteRauchalarm(); }
      pruefe();
    },
    rauchAus(raum) {
      if (!s.rauch.delete(raum)) return;
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} meldet keinen Rauch mehr.`);
      if (!s.rauch.size && s.rauchAlarm) frist('rauchEnde', s.zeit + ZEITEN.rauchEnde, () => {
        s.rauchAlarm = false; s.rauchOrte = [];
        loesche('rauchAnsage'); verzichte('rauch');
        protokoll('10 Minuten kein Rauch mehr: Der Rauchalarm ist beendet, die Lichter sind wieder wie vorher.', 'gut', { annahme: true });
        if (s.sperreBis !== null && s.sperreBis <= s.zeit) gibHerdFrei('Sperre nach 5 Stunden beendet.');
      });
      pruefe();
    },

    // Wassermelder auf dem Boden im Bad
    wasserAn() {
      if (s.wasser || !lebt('wasser')) return;
      s.wasser = true;
      melde('sensor', { sensor: 'wasser' });
      protokoll('Der Wassermelder im Bad erkennt Wasser.', 'alarm');
      if (stufe() === 0) protokoll('Stufe 0: Das System reagiert nicht.', 'warn');
      else {
        ansage('Mama, im Bad läuft Wasser über. Bitte dreh den Hahn zu.');
        meldung('Julia', 'wasser', 'Wasser im Badezimmer erkannt.');
      }
      pruefe();
    },
    wasserAus() {
      if (!s.wasser) return;
      s.wasser = false;
      protokoll('Der Wassermelder ist wieder trocken.', 'gut');
      pruefe();
    },

    besuchsknopf() {
      melde('sensor', { sensor: 'knopf' });
      if (nachts()) { protokoll('Zwischen 21 und 8 Uhr gilt immer Stufe 3, der Knopf bewirkt nichts.', 'info', { annahme: true }); pruefe(); return; }
      const hatteStrom = kameraStrom();
      s.kameraAusBis ??= spaetestens();
      if (hatteStrom) { melde('aktor', { was: 'kamera' }); protokoll('Die Steckdose trennt die Schrankkamera sofort vom Strom.', 'gut'); }
      ansage('Ich habe Bescheid bekommen.', { orte: ['flur'] });
      if (s.stufe === 3 && !s.anfrage) {
        s.anfrage = true;
        meldung('Julia', 'besuch', 'Mama hat Besuch und möchte Stufe 1. Die Schrankkamera hat schon keinen Strom mehr. Bitte bestätigen oder ablehnen.');
        frist('stufe', s.kameraAusBis, () => aufDrei(`${s.anfrage ? 'Julia hat nicht geantwortet' : 'Die Zeit ist abgelaufen'}, die Kamera bekommt wieder Strom (Annahme).`));
      }
      pruefe();
    },
    besuchBestaetigen() {
      if (!s.anfrage) return;
      if (nachts()) { aufDrei('Die Anfrage ist verfallen.'); return; }
      s.anfrage = false; s.stufe = 1; s.stufeBis = spaetestens();
      frist('stufe', s.stufeBis, () => aufDrei('Die Zeit ist abgelaufen.'));
      protokoll(`Julia bestätigt: Stufe 1 bis ${uhr(s.stufeBis)} Uhr.`, 'gut');
      ansage('Alles klar, viel Spaß mit deinem Besuch.', { orte: ['flur'] });
      pruefe();
    },
    besuchAblehnen() {
      if (!s.anfrage) return;
      s.anfrage = false;
      protokoll(`Julia lehnt ab: Es bleibt bei Stufe 3. Die Kamera bleibt bis ${uhr(s.kameraAusBis)} Uhr ohne Strom.`, 'info', { annahme: true });
      pruefe();
    },
    setzeStufe(n) {
      if (n === s.stufe && !(n === 3 && s.kameraAusBis !== null)) return;
      if (nachts() && n !== 3) { protokoll('Zwischen 21 und 8 Uhr gilt immer Stufe 3. Die Umstellung wird nicht übernommen.', 'warn'); pruefe(); return; }
      if (n === 3) aufDrei('Julia hat zurückgestellt.');
      else {
        s.stufe = n; s.stufeBis = spaetestens(); s.anfrage = false; s.kameraAusBis = null;
        frist('stufe', s.stufeBis, () => aufDrei('Die Zeit ist abgelaufen.'));
        protokoll(`Julia stellt Stufe ${n} ein, bis ${uhr(s.stufeBis)} Uhr.`);
        melde('aktor', { was: 'kamera' });
      }
      pruefe();
    },
  };

  // Wer sich im Raum bewegt, wird laufend erkannt.
  function auffrischen() {
    const sensor = RAUMSENSOR[s.ort];
    if (!sensor || !lebt(sensor) || (!s.aktiv && s.ort !== 'bett') || (s.ort === 'bad' && s.radarVerloren)) return;
    s.letzte[sensor] = s.zeit;
    if (stufe() > 0) s.zuletzt = { sensor, zeit: s.zeit };
    if (sensor === 'kueche') s.herdRef = s.zeit;
  }
  if (RAUMSENSOR[ort]) { s.letzte[RAUMSENSOR[ort]] = start; s.zuletzt = { sensor: RAUMSENSOR[ort], zeit: start }; }
  if (ort === 'bett') s.aktiv = false;
  return l;
}
