// Ablauflogik der Automatisierungen. Kein Bildschirm, kein 3D: nur Zustand, Uhr und Fristen.
// Die Zeit läuft in Sekunden ab Mitternacht des ersten Tages. "annahme: true" heißt: Der Wert ist frei gewählt.

export const MIN = 60, STD = 3600, TAG = 86400;

export const ZEITEN = {
  bad: 10 * MIN, stufe: 5 * MIN, wasser: 2 * MIN, wasserIngrid: 15 * MIN, wasserTrocken: 2 * MIN, balkon: 45 * MIN, balkonIngrid: 15 * MIN, badNachfrage: 30 * MIN,
  herdAnsage: 20 * MIN, herdAus: 30 * MIN, herdSperre: 5 * STD, herdStunde: STD, herdSpaeter: 10 * MIN, herdNachlauf: 5 * MIN,
  tablettenAnsage: 10 * STD, tablettenMeldung: 11.5 * STD, tablettenNochmal: 10 * MIN, tablettenSchluss: 11 * STD + 25 * MIN,
  nachtlicht: [22 * STD, 6.5 * STD], tuer: [22 * STD, 6 * STD], tuerFrist: 3 * MIN, tuerOft: 10 * MIN, nachtAnzeige: [15 * MIN, 30 * MIN, STD], nachtNachricht: 2 * STD,
  stufenDauer: 6 * STD, stufenNacht: [21 * STD, 8 * STD],
  rauchNachricht: MIN, rauchErneut: 15 * MIN, rauchZentrale: 5 * MIN, // so lange warten die Nachrichten, so lange gilt neuer Rauch danach als ernst
  // Annahmen
  sensorausfall: 15 * MIN, ausfallSammeln: MIN, besuchNein: 10 * MIN, rauchWiederholung: 30, rauchAnsageEnde: 10 * MIN, rauchEnde: 10 * MIN, tuerGang: 30, morgen: [6.5 * STD, 10 * STD],
};

export const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const ORTE = {
  bett: 'im Bett', bettkante: 'an der Bettkante', schlafzimmer: 'im Schlafzimmer', flur: 'im Flur', kueche: 'in der Küche',
  bad: 'im Bad', wohnzimmer: 'im Wohnzimmer', gaestezimmer: 'im Gästezimmer', balkon: 'auf dem Balkon', draussen: 'nicht zu Hause',
};
export const SENSOREN = {
  bad: 'Radar im Bad', wohnzimmer: 'Radar im Wohnzimmer', kueche: 'Bewegungsmelder Küche', flur: 'Bewegungsmelder Flur', bettkante: 'Melder am Bett',
  bett: 'Bettsensor', tuer: 'Kontakt Wohnungstür', balkon: 'Kontakt Balkontür', schrank: 'Kontakt Medikamentenschrank',
  rauchFlur: 'Rauchmelder Flur', rauchSchlafzimmer: 'Rauchmelder Schlafzimmer', rauchGaestezimmer: 'Rauchmelder Gästezimmer', rauchWohnzimmer: 'Rauchmelder Wohnzimmer', wasser: 'Wassermelder Bad',
};
const MELDERNAMEN = { Schlafzimmer: 'Schlafzimmer', Flur: 'Flur', Gaestezimmer: 'Gästezimmer', Wohnzimmer: 'Wohnzimmer' };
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

export function neueLogik({ start = 9 * STD, ort = 'wohnzimmer', wochentag = 2, termin = 'Pflegedienst', hell = null, fach = 'voll' } = {}) {
  const s = {
    zeit: start, wochentag, termin, hellVorgabe: hell,
    ort, aktiv: true,
    letzte: {},                 // Sensor -> letzte Reaktion
    zuletzt: null,              // { sensor, zeit }
    ausfall: new Set(),
    badBelegt: ort === 'bad', radarVerloren: false,
    balkonSeit: ort === 'balkon' ? start : null, balkonGemeldet: false, // seit wann sie draußen ist, null: Die Wache ruht
    balkonGefragt: null,        // seit wann Claudia vom Balkon weiß und noch nicht geantwortet hat
    stufeWar: 3,                // wirksame Stufe bei der letzten Prüfung
    knopfFolge: 0,              // so oft kam der Knopf im Bad, ohne dass sich dort jemand bewegte
    ausfallSeit: {},            // Sensor -> seit wann er fehlt
    internet: true, rauchZentrale: false,
    notfall: null,              // { stufe: 1..4, wer, text, klemmt, um, nachgefragt }
    herdAn: false, herdTeile: new Set(), herdStrom: true, herdRef: start, sperreBis: null, laengerBis: null,
    herdAngesagt: false, herdStunde: null, herdAusUm: null, laengerEnde: null, // herdStunde: wann die Ansage nach einer Stunde fällig ist
    fach, schrankOffen: false, tabletten: 'offen', genommenUm: null, tablettenWarten: false, tablettenNochmal: null, falschGemeldet: false,
    licht: Object.fromEntries(LICHTER.map((l) => [l, { selbst: false, wuensche: new Set() }])),
    tuerOffen: false, tuerSeit: start, tuerZuSeit: start - TAG, tuerGingAuf: null, tuerAlarm: null, // { phase: 1|2, beginn, gebeten, ingrid, zentrale }
    tuerZeiten: [], tuerOft: false, // wann sie zuletzt nachts aufging, und ob Claudia schon weiß, dass es zu oft war
    nachtAb: null, nachtRuht: false, nachtAnzeige: null, nachtGemeldet: false, bettVerlassen: null, // nachts auf seit, Minuten in Claudias Dashboard, Nachricht schon verschickt
    stufe: 3, stufeBis: null, kameraAusBis: null, anfrage: false, neinUm: null,
    rauch: new Set(), rauchAlarm: false, rauchOrte: [], ansageBis: 0, rauchGemeldet: false, rauchReagiert: false, fehlalarmUm: null, herdVorher: false, wasser: false, wasserPhase: null, wasserTrockenSeit: null, // wasserPhase: 'frage' oder 'gemeldet', null: bereit
    wasserGefragt: null,        // seit wann Claudia vom Wasser weiß und noch nicht geantwortet hat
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
  function halte(name, gilt, wann, tun, art) {
    if (!gilt) fristen.delete(name);
    else if (fristen.get(name)?.wann !== wann) frist(name, wann, tun, art);
  }

  const protokoll = (text, art = 'info', mehr = {}) => melde('protokoll', { text, klasse: art, ...mehr });
  function ansage(text, { orte = ['flur', 'schlafzimmer'], dringend = false, annahme = false, wiederholung = false } = {}) {
    if (s.rauchAlarm && !dringend) return protokoll(`Wegen des Rauchalarms bleibt diese Ansage weg: „${text}“`);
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
    if (!lebt(sensor) && sensor !== 'kueche') return; // in der Küche springt das Radar ein
    s.letzte[sensor] = s.zeit;
    if (stufe() > 0) s.zuletzt = { sensor, zeit: s.zeit };
    if (lebt(sensor)) melde('sensor', { sensor });
    if (s.balkonSeit !== null && s.ort !== 'balkon') { s.balkonSeit = null; s.balkonGemeldet = false; s.balkonGefragt = null; }
    if (sensor !== 'bad' && s.badBelegt && s.ort !== 'bad') { s.badBelegt = false; s.knopfFolge = 0; s.radarVerloren = false; if (s.notfall?.stufe === 1) beendeNotfall('Margarete ist nicht mehr im Bad.'); }
    if (sensor === 'bad') {
      s.badBelegt = true; s.radarVerloren = false; s.knopfFolge = 0;
      if (s.notfall?.stufe === 1) beendeNotfall('Im Bad bewegt sich wieder jemand.');
    }
    if (sensor === 'kueche') s.herdRef = s.zeit;
    if (sensor === 'flur') { morgenansage(); erinnereNochmal(); }
    if (s.tuerAlarm && !s.tuerOffen && lebt('tuer') && !s.rauchAlarm) entwarneTuer();
  }
  const RAUMSENSOR = { bad: 'bad', kueche: 'kueche', flur: 'flur', bett: 'bett', bettkante: 'bettkante', wohnzimmer: 'wohnzimmer' };

  function pruefe() {
    const st = stufe(), z = s.zeit;
    // Es zählt nur, wie lange sie sich nicht bewegt. Wie lange sie im Bad ist, spielt keine Rolle.
    const badRuhig = s.badBelegt && lebt('bad') && !(s.ort === 'bad' && s.aktiv && !s.radarVerloren);
    const kuecheRuhig = !(s.ort === 'kueche' && s.aktiv), war = s.stufeWar;
    s.stufeWar = st;
    // Die Hilfen gehen wieder an: Wartezeiten beginnen von vorn, und was schon meldet, gilt als gerade ausgelöst.
    if (st >= 1 && war < 1) {
      if (badRuhig) s.letzte.bad = z;
      if (kuecheRuhig && !s.herdAngesagt) s.herdRef = z;
      if (s.ausfall.size) frist('ausfall-stufe', z + ZEITEN.sensorausfall, () => sammleAusfall(true));
      if (s.rauch.size && !s.rauchAlarm) { merkeRauchorte(); starteRauchalarm(true); }
    } else if (st < 1) loesche('ausfall-stufe');
    if (st >= 2 && war < 2 && s.balkonSeit !== null) { s.balkonSeit = z; s.balkonGemeldet = false; }
    if (st < 2) s.balkonGefragt = null;

    halte('bad', badRuhig && st >= 1 && !s.notfall, (s.letzte.bad ?? z) + ZEITEN.bad, badAnsage);
    halte('balkon', s.balkonSeit !== null && !s.balkonGemeldet && st >= 2, (s.balkonSeit ?? 0) + ZEITEN.balkon, () => {
      s.balkonGemeldet = true; s.balkonGefragt = s.zeit;
      // Ohne das Radar im Wohnzimmer weiß das System nicht, ob sie dort sitzt.
      meldung('Claudia', 'balkon', `${lebt('wohnzimmer') ? 'Deine Mutter ist vielleicht noch nicht vom Balkon zurück. Drinnen bewegt sich seit 45 Minuten niemand.' : 'Der Balkon war offen. Ob deine Mutter wieder drinnen ist, lässt sich gerade nicht erkennen.'} Ruf am besten kurz an.`);
    });
    halte('balkonIngrid', s.balkonGefragt !== null, (s.balkonGefragt ?? 0) + ZEITEN.balkonIngrid, () => {
      s.balkonGefragt = null;
      meldung('Ingrid M.', 'balkon', `${lebt('wohnzimmer') ? 'Frau Brenner ist vielleicht noch auf dem Balkon. Drinnen bewegt sich seit einer Stunde niemand.' : 'Bei Frau Brenner war der Balkon offen. Ob sie wieder drinnen ist, lässt sich gerade nicht erkennen.'} Claudia hat nicht reagiert. Bitte sehen Sie nach.`);
    });
    pruefeNacht();
    // Jemand hat übernommen, aber im Bad bleibt es still: Claudia nach einer halben Stunde noch einmal fragen.
    const hilfe = s.notfall?.wer ? s.notfall : null;
    if (hilfe && !(badRuhig && st >= 1)) hilfe.nachgefragt = true;
    halte('badNachfrage', !!hilfe && !hilfe.nachgefragt, (hilfe?.um ?? 0) + ZEITEN.badNachfrage, () => {
      s.notfall.nachgefragt = true;
      meldung('Claudia', 'notfall', 'Im Bad bewegt sich weiter niemand. Ist jemand bei deiner Mutter?', { ton: 'laut' });
    });
    // Wasser: bereit und nass, dann beginnt der Ablauf. Das gilt auch, wenn es am Ende von „Alles aus“ schon nass ist.
    if (s.wasserPhase === null && s.wasser && lebt('wasser') && st >= 1) starteWasser();
    // Gemeldet ist gemeldet, bis es 2 Minuten trocken war.
    halte('wasserTrocken', s.wasserPhase === 'gemeldet' && !s.wasser, (s.wasserTrockenSeit ?? 0) + ZEITEN.wasserTrocken, () => { s.wasserPhase = null; }, 'still');
    // Reagiert Claudia nicht und ist es noch nass, bekommt Ingrid eine Nachricht. „Alles aus“ beendet das Warten.
    if (st === 0) s.wasserGefragt = null;
    halte('wasserIngrid', s.wasserGefragt !== null, (s.wasserGefragt ?? 0) + ZEITEN.wasserIngrid, () => {
      s.wasserGefragt = null;
      meldung('Ingrid M.', 'wasser', 'Bei Frau Brenner läuft im Bad das Wasser über. Claudia hat nicht reagiert. Können Sie es bitte abdrehen?');
    });

    const herdAllein = s.herdAn && s.herdStrom && kuecheRuhig && s.laengerBis === null;
    if (!herdAllein) s.herdAngesagt = false;
    const herdWache = herdAllein && (st >= 1 || s.herdAngesagt); // ab der Ansage hält ein Stufenwechsel den Ablauf nicht mehr auf
    halte('herdAnsage', herdWache && !s.herdAngesagt && z < s.herdRef + ZEITEN.herdAnsage, s.herdRef + ZEITEN.herdAnsage, () => {
      s.herdAngesagt = true;
      ansage('Der Herd ist noch an. Schau bitte kurz in die Küche.');
      if (s.herdStunde !== null) s.herdStunde = Math.max(s.herdStunde, s.zeit + ZEITEN.herdSpaeter); // nicht zwei Ansagen kurz hintereinander
    });
    halte('herdAus', herdWache, s.herdRef + ZEITEN.herdAus, () => sperreHerd('Der Herd war 30 Minuten unbeaufsichtigt an. Er ist jetzt aus.'));

    // Eine Stunde am Stück an: einmal ansagen, auch wenn sie in der Küche ist. Passt es gerade nicht, 10 Minuten später noch einmal prüfen.
    halte('herdStunde', s.herdAn && s.herdStunde !== null, s.herdStunde, () => {
      const seitEnde = s.zeit - (s.laengerEnde ?? Infinity);
      const spaeter = stufe() < 1 || s.rauchAlarm || s.laengerBis !== null || (seitEnde >= 0 && seitEnde < ZEITEN.herdAnsage)
        || (!(s.ort === 'kueche' && s.aktiv) && s.zeit - s.herdRef >= ZEITEN.herdAnsage - MIN);
      s.herdStunde = spaeter ? s.zeit + ZEITEN.herdSpaeter : null;
      if (!spaeter) ansage('Der Herd ist schon eine Stunde an.');
    });

    // Geliehenes Licht endet spätestens, wenn die Nacht vorbei und es draußen hell ist.
    if (hellDraussen()) {
      if (wuenscht('nacht') && !imFenster(z, ZEITEN.nachtlicht)) { verzichte('nacht'); protokoll('Die Nacht ist vorbei, das Licht ist wieder wie vorher.', 'info', { annahme: true }); }
      if (wuenscht('tuer') && !imFenster(z, ZEITEN.tuer)) verzichte('tuer');
    }

    // Kamera war heute aus: Das System weiß nicht mehr, ob die Tabletten genommen wurden.
    if (!kameraStrom() && s.tabletten === 'offen' && z % TAG < 23.9 * STD) s.tabletten = 'unbekannt';
    if (s.ausfall.has('schrank') && s.tabletten === 'offen') s.tabletten = 'unbekannt';
    melde('stand', {});
  }

  // ---------- 1 Bad und Notfallkette ----------
  // Als Antwort zählen der Knopf, eine Bewegung und dass sie das Bad verlässt.
  function badAnsage() {
    protokoll('Im Bad hat sich 10 Minuten nichts bewegt.', 'warn');
    frageNach('Bad: keine Bewegung und keine Antwort auf die Ansage.');
  }
  function frageNach(text) {
    s.notfall = { stufe: 1, text, wer: null, klemmt: s.knopfFolge >= 3, um: null, nachgefragt: false };
    ansage('Ist alles okay? Drück bitte kurz den Knopf neben dir.');
    frist('notfall', s.zeit + ZEITEN.stufe, sagClaudia);
  }
  // Ohne Internet käme keine Nachricht an: direkt die Zentrale.
  function sagClaudia() {
    if (!s.internet) return zentrale();
    s.notfall.stufe = 2;
    meldung('Claudia', 'notfall', s.notfall.text, { ton: 'laut' });
    frist('notfall', s.zeit + ZEITEN.stufe, () => {
      if (!s.internet) return zentrale();
      s.notfall.stufe = 3;
      meldung('Ingrid M.', 'notfall', `${s.notfall.text} Claudia hat nicht reagiert. ${s.rauchAlarm ? 'Achtung, Rauchalarm: Bitte nicht in die Wohnung gehen. Wählen Sie den Notruf.' : 'Bitte sehen Sie nach.'}`, { ton: 'laut' });
      frist('notfall', s.zeit + ZEITEN.stufe, zentrale);
    });
  }
  function zentrale() {
    loesche('notfall');
    s.notfall.stufe = 4;
    if (!s.internet) protokoll('Kein Internet. Der Alarm geht gleich an die Hausnotrufzentrale.', 'warn');
    meldung('Hausnotrufzentrale', 'notfall', `Simulation, kein echter Notruf. Margarete Brenner: ${s.notfall.text} Tochter und Nachbarin sind nicht erreichbar oder kommen nicht hinein.`, { ton: 'laut' });
    protokoll('Der Weg zur Zentrale ist hier vereinfacht.', 'info', { annahme: true });
  }
  function beendeNotfall(grund) {
    loesche('notfall');
    s.notfall = null;
    if (s.badBelegt) s.letzte.bad = s.zeit;
    protokoll(`Alarm vorbei. ${grund}`, 'gut');
  }

  // ---------- 2 Herd ----------
  function nimmStrom() {
    if (!s.herdStrom) return;
    const lief = s.herdAn;
    s.herdAn = false; s.herdTeile.clear(); s.herdStrom = false; s.laengerBis = null; s.herdStunde = null; s.herdAusUm = null;
    loesche('laenger');
    melde('aktor', { was: 'herd' });
    protokoll(`Kochfeld und Backofen haben keinen Strom mehr${lief ? '' : ', der Herd war aber schon aus'}.`, 'warn');
  }
  function sperreHerd(grund) {
    if (s.sperreBis !== null) return;
    nimmStrom();
    s.sperreBis = s.zeit + ZEITEN.herdSperre;
    // Solange es brennt, bleibt der Herd aus. Eine abgelaufene Sperre endet dann mit dem Rauchalarm.
    frist('sperre', s.sperreBis, () => { if (!s.rauchAlarm) gibHerdFrei('Die 5 Stunden sind um.'); });
    meldung('Claudia', 'herd', grund);
  }
  function gibHerdFrei(grund) {
    loesche('sperre');
    s.sperreBis = null; s.herdStrom = true;
    melde('aktor', { was: 'herd' });
    protokoll(`Der Herd hat wieder Strom. ${grund} Er geht erst an, wenn ihn jemand anmacht.`, 'gut');
  }

  // ---------- 3 Medikamente ----------
  function tablettenZeit(spaet) {
    if (stufe() === 0) return;
    if (s.tabletten === 'genommen') return protokoll(`Tabletten um ${uhr(s.genommenUm)} Uhr genommen, keine ${spaet ? 'Nachricht' : 'Ansage'} nötig.`, 'gut');
    if (s.tabletten === 'unbekannt') return protokoll(kameraStrom() ? 'Tabletten unbekannt. Das steht in Claudias App.' : 'Tabletten unbekannt, die Kamera war aus. Das steht nur in Claudias App.');
    if (spaet) return meldung('Claudia', 'tabletten', 'Tabletten: Bis 11:30 Uhr keine Entnahme erkannt.');
    // Vielleicht nimmt sie die Tabletten gerade: erst sprechen, wenn der Schrank wieder zu ist.
    if (s.schrankOffen && lebt('schrank')) { s.tablettenWarten = true; return protokoll('Der Schrank ist offen, die Ansage wartet.'); }
    ansage('Die Tabletten von heute liegen noch im Schrank.');
    s.tablettenNochmal = s.zeit + ZEITEN.tablettenNochmal;
  }
  // Vielleicht war sie um 10 Uhr nicht da: einmal wiederholen, sobald sie frühestens 10 Minuten später durch den Flur geht.
  function erinnereNochmal() {
    if (s.tablettenNochmal === null || s.zeit < s.tablettenNochmal) return;
    s.tablettenNochmal = null;
    if (s.zeit % TAG <= ZEITEN.tablettenSchluss && s.tabletten === 'offen') ansage('Die Tabletten von heute liegen noch im Schrank.');
  }

  // ---------- 4 Nachts zurück im Bett? ----------
  // Nachts darf sie herumlaufen, deshalb gibt es keine Durchsage. Bemerkt sie kein Sensor, steht es nach 15, 30 und 60 Minuten
  // in Claudias Dashboard. Erst nach 2 Stunden bekommt Claudia eine Nachricht. Jede Bewegung lässt die Zeit neu beginnen.
  function beginneNachtpruefung() { s.nachtAb = s.zeit; }
  function endeNachtpruefung() {
    if (s.nachtAnzeige) protokoll('Die Anzeige in Claudias Dashboard ist wieder weg.', 'gut');
    s.nachtAb = null; s.nachtAnzeige = null; s.nachtGemeldet = false; loesche('nachtPruefung');
  }
  function pruefeNacht() {
    // Im Bad, an der Wohnungstür und bei einem Alarm läuft schon ein eigener Ablauf. Danach beginnt die Zeit neu.
    const ruht = !!s.notfall || (s.badBelegt && lebt('bad')) || (!!s.tuerAlarm && lebt('tuer'));
    if (s.nachtAb !== null && (ruht || s.nachtRuht)) s.nachtAb = s.zeit;
    s.nachtRuht = ruht;
    const seit = Math.max(s.nachtAb ?? 0, ...Object.values(RAUMSENSOR).map((x) => s.letzte[x] ?? 0)), still = s.zeit - seit;
    // Eine begonnene Zeit zählt auch nach 6:30 Uhr zu Ende, bis ein Sensor sie bemerkt. Sonst fiele ein Sturz nach 4:30 Uhr nie auf.
    if (s.nachtAb !== null && still === 0 && !imFenster(s.zeit, ZEITEN.nachtlicht)) endeNachtpruefung();
    if (s.nachtAnzeige && still < ZEITEN.nachtAnzeige[0]) { s.nachtAnzeige = null; protokoll('Die Anzeige in Claudias Dashboard ist wieder weg.', 'gut'); }
    const naechste = [...ZEITEN.nachtAnzeige, ZEITEN.nachtNachricht].find((x) => x > still);
    // Antwortet der Bettsensor nicht, schläft sie vielleicht längst wieder: höchstens eine Nachricht je Nacht.
    halte('nachtPruefung', s.nachtAb !== null && !ruht && naechste !== undefined && !(s.nachtGemeldet && !lebt('bett')), seit + naechste, () => {
      if (Object.values(RAUMSENSOR).some((x) => (s.letzte[x] ?? 0) > seit)) return; // inzwischen hat ein Sensor sie bemerkt
      if (naechste < ZEITEN.nachtNachricht) {
        s.nachtAnzeige = naechste / MIN;
        return protokoll(`Nur in Claudias Dashboard: Margarete ist nachts auf, seit ${s.nachtAnzeige} Minuten bemerkt sie kein Sensor.`);
      }
      s.nachtGemeldet = true; s.nachtAnzeige = null; // ab jetzt steht der Alarm da
      s.notfall = { stufe: 2, text: 'Nachts aufgestanden und nicht zurück im Bett. Seit 2 Stunden hat sie kein Sensor bemerkt.', wer: null, klemmt: false, um: null, nachgefragt: false };
      sagClaudia();
    }, 'still');
  }

  // ---------- 5 Wohnungstür ----------
  function oeffneTuerAlarm(text) {
    // Geht sie in 10 Minuten zum vierten Mal auf, sagt das eine Nachricht. Danach bleibt es still, bis 10 Minuten Ruhe war.
    const bisher = s.tuerZeiten.filter((z) => z > s.zeit - ZEITEN.tuerOft), gemeldet = bisher.length > 0 && s.tuerOft, oft = bisher.length >= 3;
    s.tuerZeiten = [...bisher, s.zeit].slice(-5); s.tuerOft = oft || gemeldet;
    s.tuerAlarm = { phase: 1, beginn: s.zeit, gebeten: false, ingrid: false, zentrale: false };
    if (!gemeldet) meldung('Claudia', 'tuer', oft ? 'Die Wohnungstür geht ständig auf und zu, oder ihr Sensor ist gestört. Ruf bitte kurz an.' : text, { ton: 'laut' });
    wuensche('tuer', ['flur']);
    if (!gemeldet) ansage('Die Wohnungstür ist offen. Mach sie bitte wieder zu.');
    frist('tuer', s.zeit + ZEITEN.tuerFrist, tuerFrist);
  }
  // Um 22 Uhr und nach einem Rauchalarm zählt eine offene Tür, als ginge sie gerade auf.
  function pruefeOffeneTuer() {
    if (s.tuerOffen && lebt('tuer') && !s.tuerAlarm && !s.rauchAlarm && stufe() >= 2 && imFenster(s.zeit, ZEITEN.tuer)) oeffneTuerAlarm('Die Wohnungstür steht noch offen.');
  }
  function entwarneTuer() {
    const text = 'Entwarnung: Die Wohnungstür ist wieder zu, und in der Wohnung bewegt sich jemand.', { ingrid, zentrale: gerufen } = s.tuerAlarm;
    if (ingrid || !s.tuerOft) meldung('Claudia', 'tuer', `${text} Ist Besuch da, ruf bitte kurz an.`, { ton: 'ohne Ton' });
    if (ingrid) meldung('Ingrid M.', 'tuer', `${text} Ist Besuch da, rufen Sie bitte kurz an.`, { ton: 'ohne Ton' });
    if (gerufen) meldung('Hausnotrufzentrale', 'tuer', `Simulation, kein echter Notruf. Margarete Brenner: ${text} Es kann auch Besuch sein.`, { ton: 'laut' });
    s.tuerAlarm = null;
    loesche('tuer');
    verzichte('tuer');
    protokoll('Das Licht im Flur ist wieder wie vorher.', 'gut');
  }
  // Hat seit dem Öffnen und in den letzten 3 Minuten drinnen ein Sensor reagiert? Der Gang zur Tür zählt nicht.
  const jemandDrinnen = () => Math.max(...Object.values(RAUMSENSOR).map((x) => s.letzte[x] ?? -Infinity)) > Math.max(s.tuerAlarm.beginn + ZEITEN.tuerGang, s.zeit - ZEITEN.tuerFrist - 1);
  // Erkennt gerade jetzt ein Sensor jemanden?
  const jemandDa = () => ['bett', 'bad', 'flur', 'kueche', 'wohnzimmer'].includes(s.ort) && lebt(s.ort) && (s.aktiv || s.ort === 'bett' || s.ort === 'wohnzimmer' || (s.ort === 'bad' && !s.radarVerloren));
  function tuerFrist() {
    const zu = lebt('tuer') && !s.tuerOffen, erste = !s.tuerAlarm.gebeten;
    s.tuerAlarm.gebeten = true;
    if (zu && s.tuerZuSeit + ZEITEN.tuerFrist > s.zeit) { frist('tuer', s.tuerZuSeit + ZEITEN.tuerFrist, tuerFrist); return; } // nach dem Schließen zählen die 3 Minuten ab da
    if (!zu && jemandDrinnen()) { // sie ist da: nur einmal um das Schließen bitten
      if (!imFenster(s.zeit, ZEITEN.tuer)) return; // die Nacht ist vorbei
      if (erste && lebt('tuer')) ansage('Die Wohnungstür ist noch offen. Mach sie bitte wieder zu.');
      frist('tuer', s.zeit + ZEITEN.tuerFrist, tuerFrist);
      return;
    }
    if (zu && jemandDa()) { if (!s.rauchAlarm) entwarneTuer(); return; }
    s.tuerAlarm.phase = 2; s.tuerAlarm.ingrid = true;
    const text = !lebt('tuer') ? 'Die Wohnungstür ging auf, der Türsensor antwortet nicht mehr. Vielleicht ist sie draußen.'
      : s.tuerOffen ? `Die Wohnungstür ist ${s.zeit - s.tuerSeit > 4 * MIN ? 'schon länger als' : 'seit'} 3 Minuten offen, und in der Wohnung bewegt sich niemand. Vielleicht ist sie rausgegangen.`
        : 'Die Wohnungstür ist wieder zu, aber seitdem bewegt sich in der Wohnung niemand. Vielleicht ist sie draußen.';
    meldung('Claudia', 'tuer', `${text} Nicht erreichbar? Dann den Notruf wählen.`, { ton: 'laut' });
    meldung('Ingrid M.', 'tuer', `${text} Nicht erreichbar? Dann den Notruf wählen.`, { ton: 'ohne Ton' });
    // Ohne Internet kommt beides nicht an: zusätzlich die Zentrale. Sie erfährt dann auch das Ende.
    if (!s.internet) {
      s.tuerAlarm.zentrale = true;
      meldung('Hausnotrufzentrale', 'tuer', `Simulation, kein echter Notruf. Margarete Brenner: ${text} Tochter und Nachbarin sind ohne Internet nicht erreichbar.`, { ton: 'laut' });
    }
  }

  // ---------- 7 Rauch ----------
  const melderNamen = () => s.rauchOrte.join(' und im ');
  // Ging die Wohnungstür auf, und danach hat sie drinnen kein Sensor mehr erkannt? Der Gang durch den Flur zählt nicht.
  function vielleichtDraussen() {
    if (s.tuerGingAuf === null || !lebt('tuer')) return false;
    return !s.zuletzt || s.zuletzt.zeit <= s.tuerGingAuf + (s.zuletzt.sensor === 'flur' ? MIN : 0);
  }
  function standort() {
    const ort = zuletztErkannt();
    return vielleichtDraussen() ? `${ort}. Um ${uhr(s.tuerGingAuf)} Uhr ging die Wohnungstür auf, vielleicht ist sie draußen` : ort;
  }
  function zuletztErkannt() {
    if (!s.zuletzt) return 'Standort unbekannt';
    const { sensor, zeit } = s.zuletzt, m = Math.floor((s.zeit - zeit) / 60);
    return `zuletzt ${sensor === 'bettkante' ? 'am Bett' : ORTE[sensor]} erkannt, ${m < 1 ? 'gerade eben' : m === 1 ? 'vor 1 Minute' : `vor ${m} Minuten`} (${uhr(zeit)} Uhr)`;
  }
  function merkeRauchorte() {
    const bekannt = s.rauchOrte;
    s.rauchOrte = Object.keys(MELDERNAMEN).filter((r) => s.rauch.has(r) || bekannt.includes(MELDERNAMEN[r])).map((r) => MELDERNAMEN[r]);
  }
  // sofort: Es piepte schon, bevor die Hilfen wieder angingen. Dann wartet keine Nachricht.
  function starteRauchalarm(sofort = false) {
    const neu = !s.rauchAlarm;
    s.rauchAlarm = true;
    if (neu) {
      wuensche('rauch');
      protokoll('In Schlafzimmer, Flur und Bad geht das Licht an.');
      s.ansageBis = s.zeit + ZEITEN.rauchAnsageEnde;
      const sprich = (wiederholung) => {
        ansage(`Es brennt, der Rauchmelder im ${melderNamen()} ist an. Versuch, die Wohnung zu verlassen, oder bleib ruhig.`, { dringend: true, wiederholung });
        if (s.zeit + ZEITEN.rauchWiederholung < s.ansageBis) frist('rauchAnsage', s.zeit + ZEITEN.rauchWiederholung, () => sprich(true), 'still');
      };
      sprich(false);
      s.herdVorher = s.herdAn; s.rauchGemeldet = false; s.rauchReagiert = false;
      nimmStrom();
      // Eine Minute Zeit, den Melder auszumachen. Kam gerade erst ein Fehlalarm, wartet nichts mehr.
      if (!sofort && s.rauchOrte.length < 2 && (s.fehlalarmUm === null || s.zeit - s.fehlalarmUm >= ZEITEN.rauchErneut)) {
        protokoll('Bleibt der Melder an, bekommen Claudia und Ingrid M. in einer Minute eine Nachricht.');
        frist('rauchNachricht', s.zeit + ZEITEN.rauchNachricht, meldeRauch);
        return;
      }
    }
    meldeRauch();
  }
  function meldeRauch() {
    loesche('rauchNachricht');
    const vor = s.rauchGemeldet ? 'Neuer Stand: ' : '';
    // Reagiert 5 Minuten lang weder Claudia noch Ingrid, erfährt es die Zentrale.
    if (!s.rauchGemeldet) frist('rauchZentrale', s.zeit + ZEITEN.rauchZentrale, () => { if (!s.rauchReagiert && !s.rauchZentrale) rufeZentrale('Tochter und Nachbarin haben nicht reagiert.'); });
    s.rauchGemeldet = true;
    sperreHerd('Der Herd ist wegen des Rauchalarms aus und gesperrt.');
    meldung('Claudia', 'rauch', `${vor}Es brennt, Rauchmelder im ${melderNamen()}. Deine Mutter: ${standort()}. Nicht selbst reingehen, sofort den Notruf wählen. Ingrid weiß auch Bescheid.`, { ton: 'laut', karte: true });
    meldung('Ingrid M.', 'rauch', `${vor}Es brennt nebenan, Rauchmelder im ${melderNamen()}. Frau Brenner: ${standort()}. Bitte nicht in die Wohnung gehen. Wählen Sie den Notruf.`, { ton: 'laut', karte: true });
    // Ohne Internet zusätzlich die Zentrale. Sie erfährt dann auch das Ende.
    if (!s.internet) rufeZentrale('Tochter und Nachbarin sind ohne Internet nicht erreichbar.');
  }
  function rufeZentrale(warum) {
    const wo = standort();
    s.rauchZentrale = true;
    meldung('Hausnotrufzentrale', 'rauch', `Simulation, kein echter Notruf. Margarete Brenner: Es brennt, Rauchmelder im ${melderNamen()}. ${wo[0].toUpperCase()}${wo.slice(1)}. ${warum}`, { ton: 'laut' });
  }

  // In der ersten Minute war der Rauch wieder weg oder der Melder aus: Niemand erfährt vom Rauch.
  function fehlalarm() {
    s.fehlalarmUm = s.zeit;
    beendeRauchalarm('Fehlalarm, der Melder ist in der ersten Minute ausgegangen.', s.herdVorher && 'Fehlalarm');
  }

  // Der Alarm bleibt an, bis Claudia Entwarnung gibt oder 10 Minuten lang kein Melder mehr piept.
  // sperre: 'Fehlalarm' oder 'Entwarnung', wenn der Herd lief und deshalb gesperrt bleibt
  function beendeRauchalarm(grund, sperre = false) {
    loesche('rauchAnsage', 'rauchEnde', 'rauchRuhe', 'rauchNachricht', 'rauchZentrale');
    s.rauchAlarm = false; s.rauchOrte = [];
    if (s.rauchZentrale) meldung('Hausnotrufzentrale', 'rauch', 'Simulation, kein echter Notruf. Margarete Brenner: Entwarnung, der Rauchalarm ist beendet.', { ton: 'laut' });
    s.rauchZentrale = false;
    verzichte('rauch');
    // Danach vergisst das System, wo sie zuletzt war, außer ein Sensor erkennt sie gerade.
    const da = RAUMSENSOR[s.ort];
    if (!da || !lebt(da) || s.zuletzt?.sensor !== da || s.zuletzt.zeit < s.zeit) s.zuletzt = null;
    protokoll(`Rauchalarm vorbei. ${grund} Das Licht ist wieder wie vorher.`, 'gut');
    if (sperre) sperreHerd(`${sperre}. Der Herd ist noch gesperrt.`);
    else if (s.sperreBis === null && !s.herdStrom) gibHerdFrei('Der Rauchalarm ist vorbei.');
    if (s.sperreBis !== null && s.sperreBis <= s.zeit) gibHerdFrei('Die 5 Stunden sind um.');
    pruefeOffeneTuer();
  }

  // ---------- Sensorausfall ----------
  // Eine Minute sammeln, dann eine Nachricht für alle. Fällt inzwischen noch einer aus, beginnt die Minute neu.
  function sammleAusfall(alle) {
    if (stufe() < 1) return;
    frist('ausfall-meldung', s.zeit + ZEITEN.ausfallSammeln, () => {
      const fehlen = Object.keys(SENSOREN).filter((x) => s.ausfall.has(x) && (alle || s.ausfallSeit[x] <= s.zeit - ZEITEN.sensorausfall));
      if (!fehlen.length || stufe() < 1) return;
      const schutzlos = Object.entries({ bad: 'Bad', bett: 'Bett', tuer: 'Wohnungstür' }).filter(([x]) => fehlen.includes(x)).map(([, ort]) => ort);
      meldung('Claudia', 'geraet', fehlen.length >= 5
        ? `In der Wohnung antworten viele Sensoren nicht. ${schutzlos.length ? `Nicht überwacht: ${schutzlos.join(', ')}. ` : ''}Ruf deine Mutter bitte an.`
        : `Ausgefallen: ${fehlen.map((x) => SENSOREN[x]).join(', ')}. Der Schutz dort ist eingeschränkt.`);
    });
  }

  // ---------- Wasser ----------
  // Flattert der Melder, laufen die 2 Minuten weiter und beginnen nicht jedes Mal von vorn.
  function starteWasser() {
    s.wasserPhase = 'frage';
    ansage('Achtung, im Bad läuft das Wasser über.');
    // Erst wenn es nach 2 Minuten noch nass ist, erfährt es Claudia.
    frist('wasser', s.zeit + ZEITEN.wasser, () => {
      if (!s.wasser || stufe() === 0) { s.wasserPhase = null; return; }
      s.wasserPhase = 'gemeldet';
      ansage('Bitte geh nicht ins Bad, da ist es rutschig.');
      meldung('Claudia', 'wasser', 'Im Bad läuft seit 2 Minuten das Wasser über. Kannst du vorbeifahren und es abdrehen?');
      s.wasserGefragt = s.zeit;
    });
  }

  // ---------- 8 Morgenansage ----------
  function morgenansage() {
    const tag = Math.floor(s.zeit / TAG);
    if (s.morgenTag === tag || stufe() < 2 || !imFenster(s.zeit, ZEITEN.morgen)) return;
    s.morgenTag = tag;
    ansage(`Guten Morgen. Heute ist ${WOCHENTAGE[(s.wochentag + tag) % 7]}.${s.termin ? ` Heute steht an: ${s.termin}.` : ''}`);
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
    if (war) { protokoll(`Alle Hilfen sind wieder an. ${grund}`, 'gut'); melde('aktor', { was: 'kamera' }); }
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
  const neuerTag = () => { s.tabletten = 'offen'; s.genommenUm = null; s.fach = 'voll'; s.tablettenWarten = false; s.tablettenNochmal = null; s.falschGemeldet = false; };
  taeglich('tab10', ZEITEN.tablettenAnsage, () => tablettenZeit(false), 'uhr');
  taeglich('tab1130', ZEITEN.tablettenMeldung, () => tablettenZeit(true), 'uhr');
  taeglich('mitternacht', 0, neuerTag, 'still');
  // Nach jeder Frist wird geprüft, ob das geliehene Licht noch gebraucht wird.
  taeglich('nachtEnde', ZEITEN.nachtlicht[1], () => {}, 'still');
  taeglich('hell', 8 * STD, () => {}, 'still');

  taeglich('tuerAbend', ZEITEN.tuer[0], () => {
    pruefeOffeneTuer();
    // Stand sie kurz vor 22 Uhr auf, und die Wohnungstür blieb seitdem zu, zählt die Nacht ab jetzt.
    if (s.nachtAb === null && s.ort !== 'bett' && lebt('bett') && !s.tuerOffen && s.bettVerlassen !== null && s.bettVerlassen >= s.zeit - 4 * STD && Math.max(s.tuerGingAuf ?? 0, s.tuerZuSeit) < s.bettVerlassen) beginneNachtpruefung();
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
        s.bettVerlassen = s.zeit;
        if ((lebt('bettkante') || lebt('bett')) && imFenster(s.zeit, ZEITEN.nachtlicht) && stufe() >= 2 && s.nachtAb === null) beginneNachtpruefung();
        if ((lebt('bettkante') || lebt('bett')) && imFenster(s.zeit, ZEITEN.nachtlicht) && stufe() >= 2) {
          if (dunkel) { wuensche('nacht'); protokoll('Margarete steht auf, die drei Lichter gehen an.'); } else protokoll('Es ist schon hell genug, das Licht bleibt aus.');
        }
      }
      const durchFlur = von !== 'flur' && ziel !== 'flur' && (BEREICH[von] ?? von) !== (BEREICH[ziel] ?? ziel);
      const durchWohnzimmer = (von === 'balkon' || ziel === 'balkon') && von !== 'wohnzimmer' && ziel !== 'wohnzimmer';
      if (durchWohnzimmer && von === 'balkon') reagiert('wohnzimmer');
      if (durchFlur) reagiert('flur');
      if (durchWohnzimmer && ziel === 'balkon') reagiert('wohnzimmer');
      if (ziel === 'balkon' && lebt('balkon')) { melde('sensor', { sensor: 'balkon' }); s.balkonSeit = s.zeit; s.balkonGemeldet = false; s.balkonGefragt = null; }
      if (ziel === 'draussen') { pruefe(); return; }
      if (RAUMSENSOR[ziel]) reagiert(RAUMSENSOR[ziel]);
      if (ziel === 'bett') {
        s.aktiv = false;
        if (lebt('bett')) endeNachtpruefung();
        if (lebt('bett') && wuenscht('nacht')) { verzichte('nacht'); protokoll('Margarete liegt wieder im Bett. Das Licht ist wieder wie vorher.', 'gut'); }
      }
      pruefe();
    },
    bewegt(an) {
      if (an && s.ort !== 'draussen') { s.aktiv = true; if (RAUMSENSOR[s.ort]) reagiert(RAUMSENSOR[s.ort]); }
      if (!an) { auffrischen(); s.aktiv = false; }
      pruefe();
    },
    radarVerliert() { s.radarVerloren = true; s.aktiv = false; protokoll('Das Radar sieht niemanden mehr. Kein anderer Sensor hat reagiert, also ist sie wohl noch im Bad.', 'warn'); pruefe(); },
    taster() {
      melde('sensor', { sensor: 'taster' });
      // Dreimal gedrückt, ohne dass sich im Bad jemand bewegte: Dann klemmt der Knopf vermutlich und zählt nicht mehr.
      const klemmt = s.knopfFolge >= 3;
      s.knopfFolge = Math.min(3, s.knopfFolge + 1);
      if (s.badBelegt && !klemmt) s.letzte.bad = s.zeit; // die 10 Minuten beginnen neu
      if (klemmt && (s.notfall?.klemmt ?? true)) protokoll('Der Knopf meldet sich dauernd, aber im Bad bewegt sich niemand. Er klemmt vermutlich und zählt nicht.', 'warn');
      else if (s.notfall?.stufe === 1) beendeNotfall('Margarete hat den Knopf gedrückt.');
      else protokoll('Margarete hat den Knopf gedrückt. Es hatte aber niemand gefragt.');
      pruefe();
    },

    // Ein Knopf für alles, was gerade auf Claudia wartet
    claudiaKuemmert() {
      const notfall = s.notfall?.stufe >= 2 && !s.notfall.wer, rauch = s.rauchAlarm && s.rauchGemeldet && !s.rauchReagiert;
      if (!notfall && !rauch && s.wasserGefragt === null && s.balkonGefragt === null) return;
      if (notfall) { loesche('notfall'); s.notfall.wer = 'Claudia'; s.notfall.um = s.zeit; }
      if (rauch) { s.rauchReagiert = true; loesche('rauchZentrale'); }
      s.wasserGefragt = null; s.balkonGefragt = null;
      protokoll('Claudia kümmert sich. Sonst wird niemand mehr gerufen.', 'gut'); pruefe();
    },
    ingridKommt() {
      const notfall = s.notfall?.stufe === 3 && !s.notfall.wer, rauch = s.rauchAlarm && s.rauchGemeldet && !s.rauchReagiert;
      if (!notfall && !rauch) return;
      if (notfall) { loesche('notfall'); s.notfall.wer = 'Ingrid M.'; s.notfall.um = s.zeit; }
      if (rauch) { s.rauchReagiert = true; loesche('rauchZentrale'); }
      protokoll('Ingrid M. geht hin. Sonst wird niemand mehr gerufen.', 'gut'); pruefe();
    },
    ingridKommtNichtRein() { if (s.notfall?.stufe === 3) { protokoll('Ingrid M. kommt nicht rein.', 'warn'); s.notfall.wer = null; zentrale(); pruefe(); } },
    notfallErledigt() {
      if (!s.notfall) return;
      if (s.badBelegt) s.ort = 'bad';
      s.aktiv = true; beendeNotfall('Margarete ist versorgt.');
      if (RAUMSENSOR[s.ort]) reagiert(RAUMSENSOR[s.ort]);
      pruefe();
    },

    // teil: Name einer Kochplatte oder 'ofen'. Ohne Angabe schaltet herdAus alles ab.
    herdEin(teil = 'Zone_1') {
      if (!s.herdStrom) { protokoll('Der Herd geht nicht an, er hat keinen Strom.', 'warn'); return false; }
      // Platten takten: Erst nach 5 Minuten Pause beginnt ein neuer Kochvorgang.
      if (!s.herdAn && (s.herdAusUm === null || s.zeit - s.herdAusUm >= ZEITEN.herdNachlauf)) s.herdStunde = s.zeit + ZEITEN.herdStunde;
      s.herdTeile.add(teil); s.herdAn = true; s.herdRef = s.zeit;
      melde('aktor', { was: 'herd' }); protokoll(`Margarete macht ${HERDTEIL[teil] ?? 'eine Kochplatte'} an.`); pruefe();
      return true;
    },
    herdAus(teil) {
      if (teil) s.herdTeile.delete(teil); else s.herdTeile.clear();
      if (s.herdTeile.size) { melde('aktor', { was: 'herd' }); protokoll(teil === 'ofen' ? 'Der Backofen ist aus.' : 'Eine Kochplatte ist aus.'); pruefe(); return; }
      if (s.herdAn) s.herdAusUm = s.zeit;
      s.herdAn = false; loesche('laenger'); s.laengerBis = null; melde('aktor', { was: 'herd' }); protokoll('Der Herd ist aus.', 'gut'); pruefe();
    },
    herdFreigeben() {
      if (s.sperreBis === null) return;
      if (s.rauchAlarm) { protokoll('Solange der Rauchalarm läuft, bleibt der Herd aus.'); return; }
      gibHerdFrei('Claudia hat ihn freigegeben.'); pruefe();
    },
    ofenLaenger(minuten = 60) {
      if (!s.herdAn) return;
      s.laengerBis = s.laengerEnde = s.zeit + minuten * MIN;
      protokoll(`Claudia lässt den Backofen länger an, bis ${uhr(s.laengerBis)} Uhr.`);
      frist('laenger', s.laengerBis, () => { s.laengerBis = null; s.herdRef = s.zeit; protokoll('Die Zeit für den Backofen ist um. Ab jetzt wird wieder aufgepasst.'); });
      pruefe();
    },

    schrankAuf() {
      s.schrankOffen = true;
      melde('aktor', { was: 'schrank' });
      if (lebt('schrank')) {
        melde('sensor', { sensor: 'schrank' });
        if (kameraStrom()) { melde('sensor', { sensor: 'kamera' }); protokoll('Der Schrank ist offen, die Kamera nimmt auf.'); } else protokoll('Der Schrank ist offen, aber die Kamera hat keinen Strom.');
      }
      pruefe();
    },
    nimmTabletten() { if (s.schrankOffen) { s.fach = 'leer'; melde('aktor', { was: 'fach' }); pruefe(); } },
    // bild: was die Kamera erkennt, 'voll', 'leer', 'unklar' oder 'falsches Fach leer'
    schrankZu(bild = s.fach) {
      if (!s.schrankOffen) return;
      s.schrankOffen = false;
      melde('aktor', { was: 'schrank' });
      if (lebt('schrank') && kameraStrom() && s.tabletten !== 'genommen') {
        if (bild === 'unklar') { s.tabletten = 'unbekannt'; protokoll('Das Bild ist unklar.'); }
        else if (bild === 'falsches Fach leer') { s.tabletten = 'unbekannt'; if (!s.falschGemeldet) { s.falschGemeldet = true; meldung('Claudia', 'tabletten', 'Tabletten: Auf dem Bild ist ein falsches Fach leer. Ruf bitte kurz an.'); } }
        else if (bild === 'leer') { s.tabletten = 'genommen'; s.genommenUm = s.zeit; protokoll(`Das Fach für ${WOCHENTAGE[(s.wochentag + Math.floor(s.zeit / TAG)) % 7]} ist leer.`, 'gut'); }
        else { s.tabletten = 'offen'; protokoll('Das Fach von heute ist noch voll.'); }
      }
      if (s.tablettenWarten) { s.tablettenWarten = false; if (s.tabletten === 'offen' && s.zeit % TAG < ZEITEN.tablettenMeldung) tablettenZeit(false); }
      pruefe();
    },

    // Margaretes eigene Wahl geht vor.
    lichtschalter(welches) {
      const an = lichtAn(welches);
      s.licht[welches].wuensche.clear();
      s.licht[welches].selbst = !an;
      melde('aktor', { was: 'licht' });
      protokoll(`Margarete macht das Licht im ${welches === 'flur' ? 'Flur' : welches === 'bad' ? 'Bad' : 'Schlafzimmer'} selbst ${an ? 'aus' : 'an'}.`);
      pruefe();
    },
    setzeHell(an) { s.hellVorgabe = an; pruefe(); },

    // Stellt die Uhr vor, ohne dass dazwischen etwas passiert. Laufende Fristen behalten ihre Restzeit.
    stelleUhr(uhrzeit, neuerOrt = s.ort) {
      const tag = Math.floor(s.zeit / TAG), ziel = tag * TAG + uhrzeit + (uhrzeit <= s.zeit % TAG ? TAG : 0), um = ziel - s.zeit;
      for (const [name, f] of [...fristen]) if (!taegliche.has(name)) f.wann += um;
      for (const k in s.letzte) s.letzte[k] += um;
      if (s.zuletzt) s.zuletzt.zeit += um;
      if (s.tuerAlarm) s.tuerAlarm.beginn += um;
      if (s.notfall?.um) s.notfall.um += um;
      for (const k in s.ausfallSeit) s.ausfallSeit[k] += um;
      s.tuerZeiten = s.tuerZeiten.map((z) => z + um);
      for (const k of ['balkonSeit', 'balkonGefragt', 'tuerZuSeit', 'herdStunde', 'herdAusUm', 'laengerEnde', 'wasserTrockenSeit', 'neinUm', 'bettVerlassen', 'nachtAb', 'tuerSeit', 'tuerGingAuf', 'herdRef', 'sperreBis', 'laengerBis', 'stufeBis', 'kameraAusBis', 'ansageBis', 'wasserGefragt']) if (s[k] !== null) s[k] += um;
      s.zeit = ziel;
      if (Math.floor(ziel / TAG) !== tag) neuerTag();
      for (const f of taegliche.values()) f();
      if (!imFenster(ziel, ZEITEN.nachtlicht) && wuenscht('nacht')) verzichte('nacht');
      s.ort = neuerOrt; s.aktiv = neuerOrt !== 'bett'; s.radarVerloren = false;
      s.badBelegt = neuerOrt === 'bad';
      if (neuerOrt !== 'balkon') { s.balkonSeit = null; s.balkonGefragt = null; }
      if (neuerOrt === 'bett' || !imFenster(ziel, ZEITEN.nachtlicht)) endeNachtpruefung();
      if (RAUMSENSOR[neuerOrt]) { s.letzte[RAUMSENSOR[neuerOrt]] = ziel; s.zuletzt = { sensor: RAUMSENSOR[neuerOrt], zeit: ziel }; }
      pruefe();
    },

    tuerAuf() {
      if (s.tuerOffen) return;
      s.tuerOffen = true; s.tuerSeit = s.zeit;
      melde('aktor', { was: 'tuer' });
      if (lebt('tuer')) {
        const bekannt = vielleichtDraussen();
        s.tuerGingAuf = s.zeit;
        melde('sensor', { sensor: 'tuer' });
        if (s.rauchAlarm) {
          protokoll('Die Wohnungstür ist offen. Wegen des Rauchalarms kommt dazu keine Ansage.');
          // Kennen Claudia und Ingrid schon einen Ort, gilt der nicht mehr.
          if (s.rauchGemeldet) { if (!bekannt) meldeRauch(); }
          else if (imFenster(s.zeit, ZEITEN.tuer) && stufe() >= 2 && !s.tuerAlarm) meldung('Claudia', 'tuer', 'Die Wohnungstür ist während des Rauchalarms aufgegangen.', { ton: 'laut' });
        }
        else if (!imFenster(s.zeit, ZEITEN.tuer)) {
          protokoll('Die Wohnungstür ist offen. Tagsüber passiert da nichts.');
          // Sie geht früh aus dem Haus: Das Nachtlicht bleibt nur noch an, bis die Tür wieder zu ist, höchstens 10 Minuten.
          if (s.nachtAb !== null && imFenster(s.zeit, ZEITEN.nachtlicht)) { endeNachtpruefung(); frist('fruehLicht', s.zeit + 10 * MIN, () => verzichte('nacht'), 'still'); }
        }
        else if (s.tuerAlarm) protokoll('Die Wohnungstür ist offen.');
        else oeffneTuerAlarm('Die Wohnungstür ist gerade aufgegangen.');
      }
      pruefe();
    },
    tuerZu() {
      if (!s.tuerOffen) return;
      s.tuerOffen = false; s.tuerZuSeit = s.zeit;
      melde('aktor', { was: 'tuer' });
      if (lebt('tuer')) { melde('sensor', { sensor: 'tuer' }); protokoll('Die Wohnungstür ist zu.'); if (fristen.has('fruehLicht')) { loesche('fruehLicht'); verzichte('nacht'); } }
      pruefe();
    },

    sensorAus(sensor) {
      if (!lebt(sensor)) return;
      s.ausfall.add(sensor); s.ausfallSeit[sensor] = s.zeit;
      if (sensor === 'kueche') protokoll('Bewegungsmelder Küche antwortet nicht. Das Radar in der Küche springt ein.', 'warn');
      else if (sensor === 'bad') protokoll(`${SENSOREN[sensor]} antwortet nicht. Dort sieht das System gerade nichts.`, 'warn');
      else protokoll(`${SENSOREN[sensor]} antwortet nicht.`, 'warn');
      frist(`ausfall-${sensor}`, s.zeit + ZEITEN.sensorausfall, () => sammleAusfall(false));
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
      loesche('rauchEnde', 'rauchRuhe');
      melde('sensor', { sensor: `rauch${raum}` });
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} piept.`, 'alarm');
      if (stufe() === 0) { protokoll('Alle Hilfen sind aus. Der Rauchmelder piept, mehr passiert nicht.', 'warn'); pruefe(); return; }
      if (!s.rauchOrte.includes(MELDERNAMEN[raum])) {
        merkeRauchorte();
        starteRauchalarm();
      }
      pruefe();
    },
    rauchAus(raum) {
      if (!s.rauch.delete(raum)) return;
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} meldet keinen Rauch mehr.`);
      if (!s.rauch.size) { loesche('rauchAnsage'); if (s.rauchAlarm) { if (!s.rauchGemeldet) fehlalarm(); else frist('rauchRuhe', s.zeit + ZEITEN.rauchEnde, () => beendeRauchalarm('Seit 10 Minuten kam kein neuer Rauch.')); } }
      pruefe();
    },

    // Claudias Knopf in der App
    rauchEntwarnung() { if (s.rauchAlarm) { beendeRauchalarm('Entwarnung von Claudia.', !s.rauchGemeldet && s.herdVorher && 'Entwarnung'); pruefe(); } },
    // Jemand macht die Rauchmelder am Gerät aus. Nach 10 Minuten ohne neuen Rauch ist der Alarm vorbei.
    melderAusmachen() {
      if (!s.rauchAlarm) return;
      s.rauch.clear(); loesche('rauchAnsage', 'rauchRuhe');
      protokoll('Jemand hat den Rauchmelder ausgemacht.', 'gut');
      if (!s.rauchGemeldet) { fehlalarm(); pruefe(); return; }
      frist('rauchEnde', s.zeit + ZEITEN.rauchEnde, () => beendeRauchalarm('Der Melder ist aus, und seit 10 Minuten kam kein neuer Rauch.'));
      pruefe();
    },
    setzeInternet(an) { s.internet = an; protokoll(an ? 'Das Internet ist wieder da.' : 'Das Internet ist ausgefallen. Nachrichten kommen nicht an.', an ? 'gut' : 'warn'); pruefe(); },

    // Wassermelder auf dem Boden im Bad
    wasserAn() {
      if (s.wasser || !lebt('wasser')) return;
      s.wasser = true;
      melde('sensor', { sensor: 'wasser' });
      protokoll('Im Bad steht Wasser auf dem Boden.', 'alarm');
      if (stufe() === 0) protokoll('Alle Hilfen sind aus, es passiert nichts.', 'warn');
      pruefe();
    },
    wasserAus() {
      if (!s.wasser) return;
      s.wasser = false; s.wasserTrockenSeit = s.zeit; s.wasserGefragt = null;
      protokoll('Der Wassermelder ist wieder trocken.', 'gut');
      pruefe();
    },

    besuchsknopf() {
      melde('sensor', { sensor: 'knopf' });
      if (nachts()) { protokoll('Zwischen 21 und 8 Uhr macht der Besuchsknopf nichts.'); return; }
      if (stufe() < 2) { protokoll('Der Besuchsknopf macht gerade nichts, die Hilfen sind schon aus.'); return; }
      const hatteStrom = kameraStrom();
      // Nach einem Nein fragt das System 10 Minuten lang nicht noch einmal. Die Kamera geht trotzdem aus.
      const neu = !s.anfrage && (s.neinUm === null || s.zeit - s.neinUm >= ZEITEN.besuchNein);
      if (neu || s.kameraAusBis === null) {
        if (neu || s.stufe === 3) s.kameraAusBis = spaetestens();
        if (s.kameraAusBis !== null) frist('stufe', s.kameraAusBis, () => aufDrei(`${s.anfrage ? 'Claudia hat nicht geantwortet' : 'Die Zeit ist abgelaufen'}, die Kamera bekommt wieder Strom.`));
      }
      if (hatteStrom) { melde('aktor', { was: 'kamera' }); protokoll('Die Kamera im Schrank hat sofort keinen Strom mehr.', 'gut'); }
      if (neu) {
        s.anfrage = true;
        meldung('Claudia', 'besuch', 'Deine Mutter hat Besuch. Die Kamera im Schrank ist schon aus. Sollen die Erinnerungen auch aus sein?');
      }
      pruefe();
    },
    besuchBestaetigen() {
      if (!s.anfrage) return;
      if (nachts()) { aufDrei('Die Anfrage ist verfallen.'); return; }
      s.anfrage = false; s.stufe = 1; s.stufeBis = s.kameraAusBis; // die 6 Stunden zählen ab dem Knopf
      frist('stufe', s.stufeBis, () => aufDrei('Die Zeit ist abgelaufen.'));
      protokoll(`Claudia sagt ja. Bis ${uhr(s.stufeBis)} Uhr laufen nur noch die wichtigsten Hilfen.`, 'gut');
      pruefe();
    },
    besuchAblehnen() {
      if (!s.anfrage) return;
      s.anfrage = false; s.neinUm = s.zeit;
      protokoll(`Claudia sagt nein. Alles andere bleibt an, nur die Kamera ist bis ${uhr(s.kameraAusBis)} Uhr aus.`);
      pruefe();
    },
    setzeStufe(n) {
      if (n === s.stufe && !(n === 3 && s.kameraAusBis !== null)) return;
      if (nachts() && n !== 3) { protokoll('Zwischen 21 und 8 Uhr ist immer alles an. Das lässt sich nicht ausschalten.', 'warn'); pruefe(); return; }
      if (n === 3) aufDrei('Claudia hat sie angemacht.');
      else {
        s.stufe = n; s.stufeBis = spaetestens(); s.anfrage = false; s.kameraAusBis = null;
        frist('stufe', s.stufeBis, () => aufDrei('Die Zeit ist abgelaufen.'));
        protokoll(`Claudia stellt um auf „${['Alles aus', 'Besuch ist da', 'Ohne Kamera'][n]}“, bis ${uhr(s.stufeBis)} Uhr.`);
        melde('aktor', { was: 'kamera' });
      }
      pruefe();
    },
  };

  // Wer sich im Raum bewegt, wird laufend erkannt.
  function auffrischen() {
    const sensor = RAUMSENSOR[s.ort];
    if (!sensor || (!lebt(sensor) && sensor !== 'kueche') || (!s.aktiv && s.ort !== 'bett' && s.ort !== 'wohnzimmer') || (s.ort === 'bad' && s.radarVerloren)) return;
    s.letzte[sensor] = s.zeit;
    if (stufe() > 0) s.zuletzt = { sensor, zeit: s.zeit };
    if (sensor === 'kueche') s.herdRef = s.zeit;
  }
  if (RAUMSENSOR[ort]) { s.letzte[RAUMSENSOR[ort]] = start; s.zuletzt = { sensor: RAUMSENSOR[ort], zeit: start }; }
  if (ort === 'bett') s.aktiv = false;
  pruefe(); // Fristen, die schon in der Ausgangslage laufen
  return l;
}
