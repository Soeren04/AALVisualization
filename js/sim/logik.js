// Ablauflogik der Automatisierungen. Kein Bildschirm, kein 3D: nur Zustand, Uhr und Fristen.
// Die Zeit läuft in Sekunden ab Mitternacht des ersten Tages. "annahme: true" heißt: Der Wert ist frei gewählt.

export const MIN = 60, STD = 3600, TAG = 86400;

export const ZEITEN = {
  bad: 10 * MIN, stufe: 5 * MIN, wasser: 2 * MIN, wasserIngrid: 15 * MIN, balkon: 45 * MIN,
  herdAnsage: 20 * MIN, herdAus: 30 * MIN, herdSperre: 5 * STD,
  tablettenAnsage: 10 * STD, tablettenMeldung: 11.5 * STD,
  nachtlicht: [22 * STD, 6.5 * STD], tuer: [22 * STD, 6 * STD], tuerFrist: 3 * MIN,
  stufenDauer: 6 * STD, stufenNacht: [21 * STD, 8 * STD],
  rauchNachricht: MIN, rauchErneut: 15 * MIN, // so lange warten die Nachrichten, so lange gilt neuer Rauch danach als ernst
  // Annahmen
  sensorausfall: 15 * MIN, rauchWiederholung: 30, rauchAnsageEnde: 10 * MIN, rauchEnde: 10 * MIN, tuerGang: 30, morgen: [6.5 * STD, 10 * STD],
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
    internet: true, rauchZentrale: false,
    notfall: null,              // { stufe: 1..4, wer }
    herdAn: false, herdTeile: new Set(), herdStrom: true, herdRef: start, sperreBis: null, laengerBis: null,
    fach, schrankOffen: false, tabletten: 'offen', genommenUm: null, tablettenWarten: false,
    licht: Object.fromEntries(LICHTER.map((l) => [l, { selbst: false, wuensche: new Set() }])),
    tuerOffen: false, tuerSeit: start, tuerGingAuf: null, tuerAlarm: null, // { phase: 1|2, beginn, gebeten, ingrid }
    stufe: 3, stufeBis: null, kameraAusBis: null, anfrage: false,
    rauch: new Set(), rauchAlarm: false, rauchOrte: [], ansageBis: 0, rauchGemeldet: false, fehlalarmUm: null, herdVorher: false, wasser: false,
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
  function halte(name, gilt, wann, tun) {
    if (!gilt) fristen.delete(name);
    else if (fristen.get(name)?.wann !== wann) frist(name, wann, tun);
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
    if (s.balkonSeit !== null && s.ort !== 'balkon') { s.balkonSeit = null; s.balkonGemeldet = false; }
    if (sensor !== 'bad' && s.badBelegt && s.ort !== 'bad') { s.badBelegt = false; s.radarVerloren = false; if (s.notfall?.stufe === 1) beendeNotfall('Margarete ist nicht mehr im Bad.'); }
    if (sensor === 'bad') {
      s.badBelegt = true; s.radarVerloren = false;
      if (s.notfall?.stufe === 1) beendeNotfall('Im Bad bewegt sich wieder jemand.');
    }
    if (sensor === 'kueche') s.herdRef = s.zeit;
    if (sensor === 'flur') morgenansage();
    if (s.tuerAlarm && !s.tuerOffen && !s.rauchAlarm && sensor !== 'wohnzimmer') entwarneTuer(); // ein Radar kann auf Vorhänge reagieren
  }
  const RAUMSENSOR = { bad: 'bad', kueche: 'kueche', flur: 'flur', bett: 'bett', bettkante: 'bettkante', wohnzimmer: 'wohnzimmer' };

  function pruefe() {
    const st = stufe(), z = s.zeit;
    // Es zählt nur, wie lange sie sich nicht bewegt. Wie lange sie im Bad ist, spielt keine Rolle.
    const badRuhig = s.badBelegt && lebt('bad') && !(s.ort === 'bad' && s.aktiv && !s.radarVerloren);
    halte('bad', badRuhig && st >= 1 && !s.notfall && !s.rauchAlarm, (s.letzte.bad ?? z) + ZEITEN.bad, badAnsage);
    halte('balkon', s.balkonSeit !== null && !s.balkonGemeldet && st >= 2, (s.balkonSeit ?? 0) + ZEITEN.balkon, () => {
      s.balkonGemeldet = true;
      meldung('Claudia', 'balkon', 'Deine Mutter ist vielleicht noch nicht vom Balkon zurück. Drinnen bewegt sich seit 45 Minuten niemand. Ruf am besten kurz an.');
    });
    // Reagiert Claudia nicht und ist es noch nass, bekommt Ingrid eine Nachricht. „Alles aus“ beendet das Warten.
    if (st === 0) s.wasserGefragt = null;
    halte('wasserIngrid', s.wasserGefragt !== null, (s.wasserGefragt ?? 0) + ZEITEN.wasserIngrid, () => {
      s.wasserGefragt = null;
      meldung('Ingrid M.', 'wasser', 'Bei Frau Brenner läuft im Bad das Wasser über. Claudia hat nicht reagiert. Können Sie es bitte abdrehen?');
    });

    const kuecheRuhig = !(s.ort === 'kueche' && s.aktiv);
    const herdWache = s.herdAn && s.herdStrom && kuecheRuhig && st >= 1 && s.laengerBis === null;
    halte('herdAnsage', herdWache && z < s.herdRef + ZEITEN.herdAnsage, s.herdRef + ZEITEN.herdAnsage, () => ansage('Der Herd ist noch an. Schau bitte kurz in die Küche.'));
    halte('herdAus', herdWache, s.herdRef + ZEITEN.herdAus, () => sperreHerd('Der Herd war 30 Minuten unbeaufsichtigt an. Er ist jetzt aus.'));

    // Kamera war heute aus: Das System weiß nicht mehr, ob die Tabletten genommen wurden.
    if (!kameraStrom() && s.tabletten === 'offen' && z % TAG < 23.9 * STD) s.tabletten = 'unbekannt';
    if (s.ausfall.has('schrank') && s.tabletten === 'offen') s.tabletten = 'unbekannt';
    melde('stand', {});
  }

  // ---------- 1 Bad und Notfallkette ----------
  // Als Antwort zählen der Knopf, eine Bewegung und dass sie das Bad verlässt.
  function badAnsage() {
    const text = 'Bad: keine Bewegung und keine Antwort auf die Ansage.';
    s.notfall = { stufe: 1, text, wer: null };
    protokoll('Im Bad hat sich 10 Minuten nichts bewegt.', 'warn');
    ansage('Ist alles okay? Drück bitte kurz den Knopf neben dir.');
    // Ohne Internet käme keine Nachricht an: nach der Durchsage direkt die Zentrale.
    frist('notfall', s.zeit + ZEITEN.stufe, () => {
      if (!s.internet) return zentrale();
      s.notfall.stufe = 2;
      meldung('Claudia', 'notfall', text, { ton: 'laut' });
      frist('notfall', s.zeit + ZEITEN.stufe, () => {
        if (!s.internet) return zentrale();
        s.notfall.stufe = 3;
        meldung('Ingrid M.', 'notfall', `${text} Claudia hat nicht reagiert. Bitte sehen Sie nach.`, { ton: 'laut' });
        frist('notfall', s.zeit + ZEITEN.stufe, zentrale);
      });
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
    s.letzte.bad = s.zeit;
    protokoll(`Alarm vorbei. ${grund}`, 'gut');
  }

  // ---------- 2 Herd ----------
  function nimmStrom() {
    if (!s.herdStrom) return;
    const lief = s.herdAn;
    s.herdAn = false; s.herdTeile.clear(); s.herdStrom = false; s.laengerBis = null;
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
  }

  // ---------- 5 Wohnungstür ----------
  function oeffneTuerAlarm(text) {
    s.tuerAlarm = { phase: 1, beginn: s.zeit, gebeten: false, ingrid: false };
    meldung('Claudia', 'tuer', text, { ton: 'laut' });
    wuensche('tuer', ['flur']);
    ansage('Die Wohnungstür ist offen. Mach sie bitte wieder zu.');
    frist('tuer', s.zeit + ZEITEN.tuerFrist, tuerFrist);
  }
  function entwarneTuer() {
    const text = 'Entwarnung: Die Wohnungstür ist wieder zu, und in der Wohnung bewegt sich jemand.';
    meldung('Claudia', 'tuer', text, { ton: 'ohne Ton' });
    if (s.tuerAlarm.ingrid) meldung('Ingrid M.', 'tuer', text, { ton: 'ohne Ton' });
    s.tuerAlarm = null;
    loesche('tuer');
    verzichte('tuer');
    protokoll('Das Licht im Flur ist wieder wie vorher.', 'gut');
  }
  // Hat seit dem Öffnen und in den letzten 3 Minuten drinnen ein Sensor reagiert? Der Gang zur Tür zählt nicht.
  const jemandDrinnen = () => Math.max(...Object.values(RAUMSENSOR).map((x) => s.letzte[x] ?? -Infinity)) > Math.max(s.tuerAlarm.beginn + ZEITEN.tuerGang, s.zeit - ZEITEN.tuerFrist - 1);
  function tuerFrist() {
    if (s.tuerOffen && lebt('tuer') && jemandDrinnen()) { // sie ist da: nur einmal um das Schließen bitten
      if (!s.tuerAlarm.gebeten) { s.tuerAlarm.gebeten = true; ansage('Die Wohnungstür ist noch offen. Mach sie bitte wieder zu.'); }
      frist('tuer', s.zeit + ZEITEN.tuerFrist, tuerFrist);
      return;
    }
    s.tuerAlarm.phase = 2; s.tuerAlarm.ingrid = true;
    const text = `${!lebt('tuer') ? 'Die Wohnungstür ging auf, der Türsensor antwortet nicht mehr. Vielleicht ist sie draußen.'
      : s.tuerOffen ? `Die Wohnungstür ist ${s.zeit - s.tuerSeit > 4 * MIN ? 'schon länger als' : 'seit'} 3 Minuten offen, und in der Wohnung bewegt sich niemand. Vielleicht ist sie rausgegangen.`
        : 'Die Wohnungstür ist wieder zu, aber seitdem bewegt sich in der Wohnung niemand. Vielleicht ist sie draußen.'} Nicht erreichbar? Dann den Notruf wählen.`;
    meldung('Claudia', 'tuer', text, { ton: 'laut' });
    meldung('Ingrid M.', 'tuer', text, { ton: 'ohne Ton' });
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
  function starteRauchalarm() {
    const neu = !s.rauchAlarm;
    s.rauchAlarm = true;
    if (neu) {
      loesche('notfall');
      if (s.notfall) { protokoll('Der Rauchalarm geht vor, der andere Alarm hört auf.'); s.notfall = null; }
      wuensche('rauch');
      protokoll('In Schlafzimmer, Flur und Bad geht das Licht an.');
      s.ansageBis = s.zeit + ZEITEN.rauchAnsageEnde;
      const sprich = (wiederholung) => {
        ansage(`Es brennt, der Rauchmelder im ${melderNamen()} ist an. Versuch, die Wohnung zu verlassen, oder bleib ruhig.`, { dringend: true, wiederholung });
        if (s.zeit + ZEITEN.rauchWiederholung < s.ansageBis) frist('rauchAnsage', s.zeit + ZEITEN.rauchWiederholung, () => sprich(true), 'still');
      };
      sprich(false);
      s.herdVorher = s.herdAn; s.rauchGemeldet = false;
      nimmStrom();
      // Eine Minute Zeit, den Melder auszumachen. Kam gerade erst ein Fehlalarm, wartet nichts mehr.
      if (s.rauchOrte.length < 2 && (s.fehlalarmUm === null || s.zeit - s.fehlalarmUm >= ZEITEN.rauchErneut)) {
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
    s.rauchGemeldet = true;
    sperreHerd('Der Herd ist wegen des Rauchalarms aus und gesperrt.');
    meldung('Claudia', 'rauch', `${vor}Es brennt, Rauchmelder im ${melderNamen()}. Deine Mutter: ${standort()}. Nicht selbst reingehen, sofort den Notruf wählen. Ingrid weiß auch Bescheid.`, { ton: 'laut', karte: true });
    meldung('Ingrid M.', 'rauch', `${vor}Es brennt nebenan, Rauchmelder im ${melderNamen()}. Frau Brenner: ${standort()}. Bitte nicht in die Wohnung gehen. Wählen Sie den Notruf.`, { ton: 'laut', karte: true });
    // Ohne Internet zusätzlich die Zentrale. Sie erfährt dann auch das Ende.
    if (!s.internet) {
      const wo = standort();
      s.rauchZentrale = true;
      meldung('Hausnotrufzentrale', 'rauch', `Simulation, kein echter Notruf. Margarete Brenner: Es brennt, Rauchmelder im ${melderNamen()}. ${wo[0].toUpperCase()}${wo.slice(1)}. Tochter und Nachbarin sind ohne Internet nicht erreichbar.`, { ton: 'laut' });
    }
  }

  // In der ersten Minute war der Rauch wieder weg oder der Melder aus: Niemand erfährt vom Rauch.
  function fehlalarm() {
    s.fehlalarmUm = s.zeit;
    beendeRauchalarm('Fehlalarm, der Melder ist in der ersten Minute ausgegangen.', s.herdVorher);
  }

  // Der Alarm bleibt an, bis Claudia Entwarnung gibt oder jemand den Melder ausmacht.
  function beendeRauchalarm(grund, sperre = false) {
    loesche('rauchAnsage', 'rauchEnde', 'rauchNachricht');
    s.rauchAlarm = false; s.rauchOrte = [];
    if (s.rauchZentrale) meldung('Hausnotrufzentrale', 'rauch', 'Simulation, kein echter Notruf. Margarete Brenner: Entwarnung, der Rauchalarm ist beendet.', { ton: 'laut' });
    s.rauchZentrale = false;
    verzichte('rauch');
    // Danach vergisst das System, wo sie zuletzt war, außer ein Sensor erkennt sie gerade.
    const da = RAUMSENSOR[s.ort];
    if (!da || !lebt(da) || s.zuletzt?.sensor !== da || s.zuletzt.zeit < s.zeit) s.zuletzt = null;
    protokoll(`Rauchalarm vorbei. ${grund} Das Licht ist wieder wie vorher.`, 'gut');
    if (sperre) sperreHerd('Fehlalarm. Der Herd ist noch gesperrt.');
    else if (s.sperreBis === null && !s.herdStrom) gibHerdFrei('Der Rauchalarm ist vorbei.');
    if (s.sperreBis !== null && s.sperreBis <= s.zeit) gibHerdFrei('Die 5 Stunden sind um.');
  }

  // ---------- 8 Morgenansage ----------
  function morgenansage() {
    const tag = Math.floor(s.zeit / TAG);
    if (s.morgenTag === tag || stufe() < 2 || !imFenster(s.zeit, ZEITEN.morgen) || s.rauchAlarm) return;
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
  const neuerTag = () => { s.tabletten = 'offen'; s.genommenUm = null; s.fach = 'voll'; s.tablettenWarten = false; };
  taeglich('tab10', ZEITEN.tablettenAnsage, () => tablettenZeit(false), 'uhr');
  taeglich('tab1130', ZEITEN.tablettenMeldung, () => tablettenZeit(true), 'uhr');
  taeglich('mitternacht', 0, neuerTag, 'still');
  taeglich('nachtEnde', ZEITEN.nachtlicht[1], () => {
    if (wuenscht('nacht')) { verzichte('nacht'); protokoll('Die Nacht ist vorbei, das Licht ist wieder wie vorher.', 'info', { annahme: true }); }
  }, 'still');

  // Steht die Wohnungstür um 22 Uhr schon offen, zählt das, als ginge sie gerade auf.
  taeglich('tuerAbend', ZEITEN.tuer[0], () => {
    if (s.tuerOffen && lebt('tuer') && !s.tuerAlarm && !s.rauchAlarm && stufe() >= 2) oeffneTuerAlarm('Die Wohnungstür steht noch offen.');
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
          if (dunkel) { wuensche('nacht'); protokoll('Margarete steht auf, die drei Lichter gehen an.'); } else protokoll('Es ist schon hell genug, das Licht bleibt aus.');
        }
      }
      const durchFlur = von !== 'flur' && ziel !== 'flur' && (BEREICH[von] ?? von) !== (BEREICH[ziel] ?? ziel);
      const durchWohnzimmer = (von === 'balkon' || ziel === 'balkon') && von !== 'wohnzimmer' && ziel !== 'wohnzimmer';
      if (durchWohnzimmer && von === 'balkon') reagiert('wohnzimmer');
      if (durchFlur) reagiert('flur');
      if (durchWohnzimmer && ziel === 'balkon') reagiert('wohnzimmer');
      if (ziel === 'balkon' && lebt('balkon')) { melde('sensor', { sensor: 'balkon' }); s.balkonSeit = s.zeit; s.balkonGemeldet = false; }
      if (ziel === 'draussen') { pruefe(); return; }
      if (RAUMSENSOR[ziel]) reagiert(RAUMSENSOR[ziel]);
      if (ziel === 'bett') {
        s.aktiv = false;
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
      if (s.badBelegt) s.letzte.bad = s.zeit; // die 10 Minuten beginnen neu
      if (s.notfall?.stufe === 1) beendeNotfall('Margarete hat den Knopf gedrückt.');
      else protokoll('Margarete hat den Knopf gedrückt. Es hatte aber niemand gefragt.');
      pruefe();
    },

    // Ein Knopf für alles, was gerade auf Claudia wartet
    claudiaKuemmert() {
      const notfall = s.notfall && !s.notfall.wer;
      if (!notfall && s.wasserGefragt === null) return;
      if (notfall) { loesche('notfall'); s.notfall.wer = 'Claudia'; }
      s.wasserGefragt = null;
      protokoll('Claudia kümmert sich. Sonst wird niemand mehr gerufen.', 'gut'); pruefe();
    },
    ingridKommt() { if (s.notfall?.stufe === 3) { loesche('notfall'); s.notfall.wer = 'Ingrid M.'; protokoll('Ingrid M. geht hin. Sonst wird niemand mehr gerufen.', 'gut'); pruefe(); } },
    ingridKommtNichtRein() { if (s.notfall?.stufe === 3) { protokoll('Ingrid M. kommt nicht rein.', 'warn'); s.notfall.wer = null; zentrale(); pruefe(); } },
    notfallErledigt() { if (s.notfall) { s.ort = 'bad'; s.aktiv = true; beendeNotfall('Margarete ist versorgt.'); reagiert('bad'); pruefe(); } },

    // teil: Name einer Kochplatte oder 'ofen'. Ohne Angabe schaltet herdAus alles ab.
    herdEin(teil = 'Zone_1') {
      if (!s.herdStrom) { protokoll('Der Herd geht nicht an, er hat keinen Strom.', 'warn'); return false; }
      s.herdTeile.add(teil); s.herdAn = true; s.herdRef = s.zeit;
      melde('aktor', { was: 'herd' }); protokoll(`Margarete macht ${HERDTEIL[teil] ?? 'eine Kochplatte'} an.`); pruefe();
      return true;
    },
    herdAus(teil) {
      if (teil) s.herdTeile.delete(teil); else s.herdTeile.clear();
      if (s.herdTeile.size) { melde('aktor', { was: 'herd' }); protokoll(teil === 'ofen' ? 'Der Backofen ist aus.' : 'Eine Kochplatte ist aus.'); pruefe(); return; }
      s.herdAn = false; loesche('laenger'); s.laengerBis = null; melde('aktor', { was: 'herd' }); protokoll('Der Herd ist aus.', 'gut'); pruefe();
    },
    herdFreigeben() {
      if (s.sperreBis === null) return;
      if (s.rauchAlarm) { protokoll('Solange der Rauchalarm läuft, bleibt der Herd aus.'); return; }
      gibHerdFrei('Claudia hat ihn freigegeben.'); pruefe();
    },
    ofenLaenger(minuten = 60) {
      if (!s.herdAn) return;
      s.laengerBis = s.zeit + minuten * MIN;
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
        else if (bild === 'falsches Fach leer') { s.tabletten = 'unbekannt'; meldung('Claudia', 'tabletten', 'Tabletten: Auf dem Bild ist ein falsches Fach leer. Ruf bitte kurz an.'); }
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
      for (const k of ['balkonSeit', 'tuerSeit', 'tuerGingAuf', 'herdRef', 'sperreBis', 'laengerBis', 'stufeBis', 'kameraAusBis', 'ansageBis', 'wasserGefragt']) if (s[k] !== null) s[k] += um;
      s.zeit = ziel;
      if (Math.floor(ziel / TAG) !== tag) neuerTag();
      for (const f of taegliche.values()) f();
      if (!imFenster(ziel, ZEITEN.nachtlicht) && wuenscht('nacht')) verzichte('nacht');
      s.ort = neuerOrt; s.aktiv = neuerOrt !== 'bett'; s.radarVerloren = false;
      s.badBelegt = neuerOrt === 'bad';
      if (neuerOrt !== 'balkon') s.balkonSeit = null;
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
        else if (!imFenster(s.zeit, ZEITEN.tuer)) protokoll('Die Wohnungstür ist offen. Tagsüber passiert da nichts.');
        else if (s.tuerAlarm) protokoll('Die Wohnungstür ist offen.');
        else oeffneTuerAlarm('Die Wohnungstür ist gerade aufgegangen.');
      }
      pruefe();
    },
    tuerZu() {
      if (!s.tuerOffen) return;
      s.tuerOffen = false;
      melde('aktor', { was: 'tuer' });
      if (lebt('tuer')) { melde('sensor', { sensor: 'tuer' }); protokoll('Die Wohnungstür ist zu.'); }
      pruefe();
    },

    sensorAus(sensor) {
      if (!lebt(sensor)) return;
      s.ausfall.add(sensor);
      if (sensor === 'kueche') protokoll('Bewegungsmelder Küche antwortet nicht. Das Radar in der Küche springt ein.', 'warn');
      else if (sensor === 'bad') protokoll(`${SENSOREN[sensor]} antwortet nicht. Dort sieht das System gerade nichts.`, 'warn');
      else protokoll(`${SENSOREN[sensor]} antwortet nicht.`, 'warn');
      frist(`ausfall-${sensor}`, s.zeit + ZEITEN.sensorausfall, () => {
        if (stufe() >= 1) meldung('Claudia', 'geraet', `Ausgefallen: ${SENSOREN[sensor]}. Der Schutz dort ist eingeschränkt.`);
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
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} piept.`, 'alarm');
      if (stufe() === 0) { protokoll('Alle Hilfen sind aus. Der Rauchmelder piept, mehr passiert nicht.', 'warn'); pruefe(); return; }
      if (!s.rauchOrte.includes(MELDERNAMEN[raum])) {
        const bekannt = s.rauchOrte;
        s.rauchOrte = Object.keys(MELDERNAMEN).filter((r) => s.rauch.has(r) || bekannt.includes(MELDERNAMEN[r])).map((r) => MELDERNAMEN[r]);
        starteRauchalarm();
      }
      pruefe();
    },
    rauchAus(raum) {
      if (!s.rauch.delete(raum)) return;
      protokoll(`Rauchmelder ${raum === 'Gaestezimmer' ? 'Gästezimmer' : raum} meldet keinen Rauch mehr.`);
      if (!s.rauch.size) { loesche('rauchAnsage'); if (s.rauchAlarm && !s.rauchGemeldet) fehlalarm(); }
      pruefe();
    },

    // Claudias Knopf in der App
    rauchEntwarnung() { if (s.rauchAlarm) { beendeRauchalarm('Entwarnung von Claudia.'); pruefe(); } },
    // Jemand macht die Rauchmelder am Gerät aus. Nach 10 Minuten ohne neuen Rauch ist der Alarm vorbei.
    melderAusmachen() {
      if (!s.rauchAlarm) return;
      s.rauch.clear(); loesche('rauchAnsage');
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
      else {
        ansage('Achtung, im Bad läuft das Wasser über.');
        // Erst wenn es nach 2 Minuten noch nass ist, erfährt es Claudia.
        frist('wasser', s.zeit + ZEITEN.wasser, () => {
          if (stufe() === 0) return;
          ansage('Bitte geh nicht ins Bad, da ist es rutschig.');
          meldung('Claudia', 'wasser', 'Im Bad läuft seit 2 Minuten das Wasser über. Kannst du vorbeifahren und es abdrehen?');
          s.wasserGefragt = s.zeit;
        });
      }
      pruefe();
    },
    wasserAus() {
      if (!s.wasser) return;
      s.wasser = false; s.wasserGefragt = null; loesche('wasser');
      protokoll('Der Wassermelder ist wieder trocken.', 'gut');
      pruefe();
    },

    besuchsknopf() {
      melde('sensor', { sensor: 'knopf' });
      if (nachts()) { protokoll('Zwischen 21 und 8 Uhr macht der Besuchsknopf nichts.'); return; }
      if (stufe() < 2) { protokoll('Der Besuchsknopf macht gerade nichts, die Hilfen sind schon aus.'); return; }
      const hatteStrom = kameraStrom();
      s.kameraAusBis ??= spaetestens();
      if (hatteStrom) { melde('aktor', { was: 'kamera' }); protokoll('Die Kamera im Schrank hat sofort keinen Strom mehr.', 'gut'); }
      if (s.stufe === 3 && !s.anfrage) {
        s.anfrage = true;
        meldung('Claudia', 'besuch', 'Deine Mutter hat Besuch. Die Kamera im Schrank ist schon aus. Sollen die Erinnerungen auch aus sein?');
        frist('stufe', s.kameraAusBis, () => aufDrei(`${s.anfrage ? 'Claudia hat nicht geantwortet' : 'Die Zeit ist abgelaufen'}, die Kamera bekommt wieder Strom.`));
      }
      pruefe();
    },
    besuchBestaetigen() {
      if (!s.anfrage) return;
      if (nachts()) { aufDrei('Die Anfrage ist verfallen.'); return; }
      s.anfrage = false; s.stufe = 1; s.stufeBis = spaetestens();
      frist('stufe', s.stufeBis, () => aufDrei('Die Zeit ist abgelaufen.'));
      protokoll(`Claudia sagt ja. Bis ${uhr(s.stufeBis)} Uhr laufen nur noch die wichtigsten Hilfen.`, 'gut');
      pruefe();
    },
    besuchAblehnen() {
      if (!s.anfrage) return;
      s.anfrage = false;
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
