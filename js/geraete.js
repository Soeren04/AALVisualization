// Texte der Gerätekarten: Name, Aufgabe und die Teile mit Preis und Link.
// Geräte, die hier nicht stehen, zeigt die Seite nicht.

const LICHT = 'Schaltet nachts ein schwaches, warmes Licht knapp über dem Boden, damit Margarete ohne Schalter ins Bad findet. Es geht erst aus, wenn sie wieder im Bett liegt.';
const RAUCH = 'Piept bei Rauch von selbst und meldet den Alarm an Julia und die Nachbarin Ingrid M.';

// [Bezeichnung, Preis, Link]
const MELDER_P1 = ['Aqara Motion Sensor P1', '26,90 €', 'https://www.berrybase.de/aqara-motion-sensor-p1-bewegungsmelder-zigbee'];
const RAUCHMELDER = ['Heiman Zigbee-Rauchmelder, EN 14604', '24,99 €', 'https://www.domadoo.fr/de/geraete/6291-heiman-zigbee-30-smart-smoking-melder-zertifiziert-nach-en14604.html'];
const STECKDOSE = ['Steckdose Sonoff S60ZBTPF', '52,90 € im 4er-Pack', 'https://www.galaxus.de/en/s4/product/sonoff-s60zbtpf-zigbee-smart-outlet-4pak-smart-plugs-66235700'];
const LAUTSPRECHER = ['Home Assistant Voice Preview Edition', '64,90 €', 'https://www.berrybase.de/home-assistant-voice-preview-edition'];
const NACHTLICHT = [STECKDOSE, ['LED-Orientierungslicht, warmweiß']];

export const GERAETE = {
  GERAET_01_Zentrale_Green_ZBT2: {
    name: 'Zentrale mit zwei Funksticks',
    aufgabe: 'Home Assistant Green sammelt alle Meldungen und schaltet die Geräte, auch ohne Internet. Die Funksticks verbinden Sensoren über Zigbee und Thread.',
    teile: [
      ['Home Assistant Green', '189,00 €', 'https://www.berrybase.de/home-assistant-green-smart-home-zentrale'],
      ['2 Funksticks Connect ZBT-2', 'je 49,90 €', 'https://www.berrybase.de/home-assistant-connect-zbt-2-zigbee-3.0-thread-matter-usb-adapter'],
      ['2 USB-Verlängerungen, 1 m'],
    ],
  },
  GERAET_05_Radar_FP1E: {
    name: 'Radar im Bad',
    aufgabe: 'Erkennt ohne Kamerabild, dass Margarete im Bad ist, auch wenn sie still liegt. Nach 10 Minuten ohne Bewegung fragt Julias Stimme nach.',
    teile: [['Aqara Presence Sensor FP1E', '47,99 €', 'https://www.galaxus.de/en/s4/product/aqara-presence-sensor-fp1e-offline-6-m-motion-sensors-47441040']],
  },
  GERAET_06_Taster_Abbruch: {
    name: 'Abbruch-Taster',
    aufgabe: 'Ist alles in Ordnung, beendet Margarete mit einem Druck den Alarm. Julias Ansage erklärt ihr den Knopf.',
    teile: [['Aqara Wireless Mini Switch T1', '20,90 €', 'https://www.berrybase.de/aqara-wireless-mini-switch-t1-mini-schalter-zigbee-3.0-matter-kompatibel']],
  },
  GERAET_07_Unterverteilung_Herd: {
    name: 'Herdabschaltung im Sicherungskasten',
    aufgabe: 'Der Energiezähler erkennt, dass der Herd läuft. Ist 20 Minuten niemand in der Küche, trennt ein Schütz Kochfeld und Backofen vom Strom. Ein Schaltaktor steuert das Schütz.',
    teile: [
      ['Energiezähler NodOn SEM-4-3-20', '59,42 €', 'https://www.domadoo.fr/de/1046-zigbee-stromzaehler-3-phasen'],
      ['Schütz Hager, 25 A, 4 Schließer', '28,95 €', 'https://www.galaxus.de/en/s1/product/hager-contactor-25a-relays-20450903'],
      ['Schaltaktor Sonoff ZBMINIR2', '10,20 €', 'https://www.berrybase.de/sonoff-zbminir2-smart-switch-schaltaktor-zigbee'],
    ],
  },
  GERAET_10_Bewegung_Kueche: { name: 'Bewegungsmelder Küche', aufgabe: 'Erkennt, ob Margarete in der Küche ist, während der Herd läuft.', teile: [MELDER_P1] },
  GERAET_11_Rauch_Schlafzimmer: { name: 'Rauchmelder Schlafzimmer', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_11_Rauch_Flur: { name: 'Rauchmelder Flur', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_X10_Rauch_Gaestezimmer: { name: 'Rauchmelder Gästezimmer', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_12_Wasser_Bad: {
    name: 'Wassermelder',
    aufgabe: 'Meldet Wasser auf dem Boden, zum Beispiel wenn die Wanne überläuft.',
    teile: [['Aqara Water Leak Sensor T1', '22,90 €', 'https://www.berrybase.de/aqara-water-leak-sensor-t1-wassersensor-zigbee-3.0']],
  },
  GERAET_13_Kamera_Medikamente: {
    name: 'Kamera im Medikamentenschrank',
    aufgabe: 'Erkennt, ob das heutige Fach des Wochendosierers leer ist. Sie nimmt nur bei geöffneter Schranktür auf und blickt nie in den Raum.',
    teile: [['Reolink E1 Pro', '59,99 €', 'https://reolink.com/de/product/e1-pro/']],
  },
  GERAET_14_Kontakt_Medikamente: {
    name: 'Türkontakt am Medikamentenschrank',
    aufgabe: 'Merkt, wenn die Schranktür aufgeht, und startet die Aufnahme der Kamera.',
    teile: [['Aqara Door and Window Sensor P2', '28,90 €', 'https://www.berrybase.de/aqara-tuer-und-fenster-sensor-p2-oeffnungsmelder-thread-matter-kompatibel']],
  },
  GERAET_15_Bewegung_Bett: { name: 'Bewegungsmelder an der Bettkante', aufgabe: 'Blickt nur auf den Boden. Setzt Margarete nachts die Füße auf, gehen die Orientierungslichter an.', teile: [MELDER_P1] },
  GERAET_16_Bewegung_Flur: {
    name: 'Bewegungsmelder Flur',
    aufgabe: 'Schaltet nachts den Lichtweg im Flur weiter. Morgens startet er die Ansage mit Wochentag und Terminen.',
    teile: [['IKEA MYGGSPRAY', '7,99 €', 'https://www.ikea.com/de/de/p/myggspray-funk-bewegungsmelder-smart-70604186/']],
  },
  GERAET_17_Orientierungslicht_Schlafzimmer: { name: 'Orientierungslicht Schlafzimmer', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Orientierungslicht_Flur: { name: 'Orientierungslicht Flur', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Orientierungslicht_Bad: { name: 'Orientierungslicht Bad', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Steckdose_Kueche: { name: 'Steckdose als Funkverstärker', aufgabe: 'Leitet die Funksignale der Sensoren in der Küche an die Zentrale weiter. Hier steckt kein Orientierungslicht.', teile: [STECKDOSE] },
  GERAET_19_Kontakt_Wohnungstuer: {
    name: 'Türkontakt Wohnungstür',
    aufgabe: 'Merkt, wenn die Wohnungstür nachts aufgeht. Dann spricht Julias Stimme Margarete an, und Julia wird geweckt. Die Tür wird nie gesperrt.',
    teile: [['Aqara Door and Window Sensor T1', '19,90 €', 'https://www.berrybase.de/aqara-window-door-sensor-t1-matter-kompatibler-tuer-und-fensterkontakt-zigbee-3.0']],
  },
  GERAET_20_Lautsprecher_Flur: { name: 'Lautsprecher Flur', aufgabe: 'Spielt die Ansagen mit Julias Stimme ab. Das Mikrofon ist fest abgeschaltet.', teile: [LAUTSPRECHER] },
  GERAET_21_Lautsprecher_Schlafzimmer: { name: 'Lautsprecher Schlafzimmer', aufgabe: 'Spielt nächtliche Ansagen direkt am Bett ab, auch bei geschlossener Tür. Das Mikrofon ist fest abgeschaltet.', teile: [LAUTSPRECHER] },
  GERAET_X4_Bettsensor: { name: 'Bettsensor', aufgabe: 'Merkt, wenn Margarete wieder im Bett liegt. Erst dann gehen die Orientierungslichter aus.', teile: [] },
  GERAET_X5_Besuchsknopf: {
    name: 'Knopf „Ich habe Besuch“',
    aufgabe: 'Schaltet die Schrankkamera sofort aus und fragt bei Julia an, ob das System heruntergestellt werden darf.',
    teile: [['Aqara Wireless Remote Switch H1', '21,95 €', 'https://www.tink.de/p/aqara-wireless-remote-switch-h1']],
  },
  GERAET_X6_Steckdose_Schrankkamera: { name: 'Schaltbare Steckdose der Schrankkamera', aufgabe: 'Trennt die Schrankkamera vom Strom, sobald Margarete den Besuchsknopf drückt.', teile: [] },
  GERAET_X7_Hausnotruf_Station: {
    name: 'Hausnotruf, Basisstation',
    aufgabe: 'Gehört zum Notrufknopf, den Margarete am Arm trägt. Die Hausnotrufzentrale ist die letzte Stufe, wenn weder Julia noch Ingrid M. reagieren.',
    teile: [],
  },
  GERAET_X8_Kochfeld_Sensortasten: {
    name: 'Kochfeld mit Sensortasten',
    aufgabe: 'Bleibt nach einer Stromtrennung aus, bis es jemand mit den normalen Tasten einschaltet.',
    teile: [],
  },
  GERAET_X9_Backofen_Sensortasten: {
    name: 'Backofen mit Sensortasten',
    aufgabe: 'Wird zusammen mit dem Kochfeld abgeschaltet.',
    teile: [],
  },
};
