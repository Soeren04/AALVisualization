// Texte der Gerätekarten: Name, Aufgabe und die Teile mit Preis und Link.
// Geräte, die hier nicht stehen, zeigt die Seite nicht.

const LICHT = 'Leuchtet nachts schwach und warm knapp über dem Boden. So findet Margarete ins Bad, ohne einen Schalter zu suchen. Aus geht es erst, wenn sie wieder im Bett liegt.';
const RAUCH = 'Piept bei Rauch. Bleibt er eine Minute an, bekommen Claudia und die Nachbarin Ingrid M. eine Nachricht. Melden sich zwei, geht sie sofort raus.';

// [Bezeichnung, Preis, Link]
const MELDER = ['Sonoff SNZB-03P', '12,60 €', 'https://www.berrybase.de/sonoff-snzb-03p-motion-sensor-bewegungsmelder-zigbee'];
const RAUCHMELDER = ['Heiman HS1SA-E, EN 14604', '24,99 €', 'https://www.domadoo.fr/de/geraete/6291-heiman-zigbee-30-smart-smoking-melder-zertifiziert-nach-en14604.html'];
const STECKDOSE = ['Schaltbare Steckdose IKEA GRILLPLATS', '8,99 €', 'https://www.ikea.com/de/de/p/grillplats-steckdose-smart-60604238/'];
const KONTAKT = ['IKEA MYGGBETT', '7,99 €', 'https://www.ikea.com/de/de/p/myggbett-tuer-fenstersensor-smart-00603864/'];
const RADAR = ['Sonoff SNZB-06P', '14,30 €', 'https://www.berrybase.de/sonoff-snzb-06p-human-presence-sensor-mikrowellenradar-praesenz-sensor-zigbee'];
const LAUTSPRECHER = ['Home Assistant Voice Preview Edition', '64,90 €', 'https://www.berrybase.de/home-assistant-voice-preview-edition'];
const NACHTLICHT = [STECKDOSE, ['Orientierungslicht Müller-Licht Luna Switch', '5,55 €', 'https://www.reichelt.de/de/de/shop/produkt/led-nachtlicht_luna_switch_6_lm_weiss-368453']];

export const GERAETE = {
  GERAET_01_Zentrale_Green_ZBT2: {
    name: 'Die Zentrale',
    aufgabe: 'Hier läuft alles zusammen. Der kleine Kasten hört auf die Sensoren und schaltet die Geräte, auch wenn das Internet weg ist. Die zwei Funksticks verbinden ihn mit den Sensoren.',
    teile: [
      ['Home Assistant Green', '189,00 €', 'https://www.berrybase.de/home-assistant-green-smart-home-zentrale'],
      ['Funkstick Connect ZBT-2 für Thread', '49,90 €', 'https://www.berrybase.de/home-assistant-connect-zbt-2-zigbee-3.0-thread-matter-usb-adapter'],
      ['Funkstick Sonoff ZBDongle-E für Zigbee', '20,80 €', 'https://www.berrybase.de/sonoff-zbdongle-e-zigbee-3.0-gateway'],
      ['2 USB-Verlängerungen Delock 83881, 1 m', 'je 3,15 €', 'https://www.reichelt.de/de/de/shop/produkt/usb_2_0_kabel_a_stecker_auf_a_buchse_1_m-164843'],
    ],
  },
  GERAET_05_Radar_FP1E: {
    name: 'Radar im Bad',
    aufgabe: 'Merkt, ob jemand im Bad ist, ganz ohne Kamera. Bewegt sich 10 Minuten nichts, fragt Claudias Stimme nach. Wie lange Margarete im Bad ist, spielt keine Rolle.',
    teile: [['Aqara FP400', '69,95 €', 'https://www.tink.de/p/aqara-r-umlicher-multi-sensor-fp400-pr-senzsensor-innen-bis-10-m']],
  },
  GERAET_06_Taster_Abbruch: {
    name: 'Knopf im Bad',
    aufgabe: 'Fragt Claudias Stimme nach und alles ist gut, drückt Margarete einmal drauf. Dann ist Ruhe.',
    teile: [['Aqara Wireless Mini Switch T1', '20,90 €', 'https://www.berrybase.de/aqara-wireless-mini-switch-t1-mini-schalter-zigbee-3.0-matter-kompatibel']],
  },
  GERAET_07_Unterverteilung_Herd: {
    name: 'Der Herd-Schalter im Sicherungskasten',
    aufgabe: 'Ein Zähler merkt am Strom, dass der Herd läuft. Ist 30 Minuten niemand in der Küche, gehen Kochfeld und Backofen aus.',
    teile: [
      ['Energiezähler NodOn SEM-4-3-20', '59,42 €', 'https://www.domadoo.fr/de/smart-home-produkte/10102-nodon-sem-4-3-20-70-a-3ct-energiezaehler-zigbee-kompatibel-home-assistant-und-jeedom.html'],
      ['Schütz Hager, 25 A, 4 Schließer', '28,95 €', 'https://www.galaxus.de/en/s1/product/hager-contactor-25a-relays-20450903'],
      ['Schaltaktor Sonoff ZBMINIR2', '10,20 €', 'https://www.berrybase.de/sonoff-zbminir2-smart-switch-schaltaktor-zigbee'],
    ],
  },
  GERAET_10_Bewegung_Kueche: { name: 'Bewegungsmelder Küche', aufgabe: 'Merkt, ob jemand in der Küche ist, solange der Herd läuft.', teile: [MELDER] },
  GERAET_11_Rauch_Schlafzimmer: { name: 'Rauchmelder Schlafzimmer', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_11_Rauch_Flur: { name: 'Rauchmelder Flur', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_X10_Rauch_Gaestezimmer: { name: 'Rauchmelder Gästezimmer', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_X3_Rauch_Wohnzimmer: { name: 'Rauchmelder Wohnzimmer', aufgabe: RAUCH, teile: [RAUCHMELDER] },
  GERAET_X1_Radar_Wohnzimmer: { name: 'Radar im Wohnzimmer', aufgabe: 'Merkt ohne Kamera, ob jemand im Wohnzimmer ist, auch wenn Margarete still auf dem Sofa sitzt. So weiß das System, ob sie vom Balkon wieder drinnen ist.', teile: [RADAR] },
  GERAET_X2_Radar_Kueche: { name: 'Radar in der Küche', aufgabe: 'Merkt ohne Kamera, ob jemand in der Küche ist. Springt ein, wenn der Bewegungsmelder dort nicht antwortet.', teile: [RADAR] },
  GERAET_12_Wasser_Bad: {
    name: 'Wassermelder',
    aufgabe: 'Meldet sich, sobald Wasser auf dem Boden steht, zum Beispiel wenn die Wanne überläuft.',
    teile: [['IKEA KLIPPBOK', '6,99 €', 'https://www.ikea.com/de/de/p/klippbok-wasserlecksensor-smart-30604193/']],
  },
  GERAET_13_Kamera_Medikamente: {
    name: 'Kamera im Medikamentenschrank',
    aufgabe: 'Schaut, ob das Fach von heute leer ist. Sie nimmt nur auf, wenn der Schrank offen ist, und ist auf die Fächer gerichtet.',
    teile: [['Reolink E1 Pro', '59,99 €', 'https://reolink.com/de/product/e1-pro/']],
  },
  GERAET_14_Kontakt_Medikamente: {
    name: 'Türkontakt am Medikamentenschrank',
    aufgabe: 'Merkt, wenn der Schrank aufgeht. Erst dann nimmt die Kamera auf.',
    teile: [KONTAKT],
  },
  GERAET_15_Bewegung_Bett: { name: 'Bewegungsmelder am Bett', aufgabe: 'Sieht nur den Boden neben dem Bett. Stellt Margarete nachts die Füße hin, gehen die Lichter an.', teile: [MELDER] },
  GERAET_16_Bewegung_Flur: {
    name: 'Bewegungsmelder Flur',
    aufgabe: 'Merkt, wenn Margarete durch den Flur geht. Morgens kommt dann die Ansage mit Wochentag und Terminen.',
    teile: [['IKEA MYGGSPRAY', '7,99 €', 'https://www.ikea.com/de/de/p/myggspray-funk-bewegungsmelder-smart-70604186/']],
  },
  GERAET_17_Orientierungslicht_Schlafzimmer: { name: 'Orientierungslicht Schlafzimmer', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Orientierungslicht_Flur: { name: 'Orientierungslicht Flur', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Orientierungslicht_Bad: { name: 'Orientierungslicht Bad', aufgabe: LICHT, teile: NACHTLICHT },
  GERAET_17_Steckdose_Kueche: { name: 'Schaltbare Steckdose Küche', aufgabe: 'Die Zentrale kann sie an- und ausschalten. Im Moment ist sie Reserve.', teile: [STECKDOSE] },
  GERAET_19_Kontakt_Wohnungstuer: {
    name: 'Türkontakt Wohnungstür',
    aufgabe: 'Merkt, wenn nachts die Wohnungstür aufgeht. Dann sagt Claudias Stimme, dass die Tür wieder zu soll, und Claudia wird geweckt. Abgeschlossen wird die Tür nie.',
    teile: [KONTAKT],
  },
  GERAET_X11_Kontakt_Balkontuer: {
    name: 'Türkontakt Balkontür',
    aufgabe: 'Merkt, wenn die Balkontür aufgeht. Ist danach 45 Minuten lang niemand in der Wohnung zu erkennen, bekommt Claudia eine Nachricht.',
    teile: [KONTAKT],
  },
  GERAET_20_Lautsprecher_Flur: { name: 'Lautsprecher Flur', aufgabe: 'Hier kommen die Ansagen mit Claudias Stimme raus. Das Mikrofon ist fest ausgeschaltet, er hört nicht zu.', teile: [LAUTSPRECHER] },
  GERAET_21_Lautsprecher_Schlafzimmer: { name: 'Lautsprecher Schlafzimmer', aufgabe: 'Damit Margarete die Ansagen auch im Bett hört, wenn die Tür zu ist. Das Mikrofon ist fest ausgeschaltet, er hört nicht zu.', teile: [LAUTSPRECHER] },
  GERAET_X4_Bettsensor: { name: 'Bettsensor', aufgabe: 'Merkt, wenn Margarete wieder im Bett liegt. Erst dann gehen die Lichter aus.', teile: [['Zigbee-Druckstreifen, 80 cm', '39,95 €', 'https://slimhuisje.nl/en/products/zigbee-druksensor']] },
  GERAET_X5_Besuchsknopf: {
    name: 'Knopf „Ich habe Besuch“',
    aufgabe: 'Ein Druck, und die Kamera im Schrank ist aus. Claudia wird gefragt, ob auch die Erinnerungen ausgehen sollen. Zwischen 21 und 8 Uhr macht der Knopf nichts.',
    teile: [['Aqara Wireless Remote Switch H1', '21,95 €', 'https://www.tink.de/p/aqara-wireless-remote-switch-h1']],
  },
  GERAET_X6_Steckdose_Schrankkamera: { name: 'Steckdose für die Kamera im Schrank', aufgabe: 'Nimmt der Kamera den Strom weg, sobald Margarete tagsüber den Besuchsknopf drückt. Aus ist dann wirklich aus.', teile: [STECKDOSE] },
  GERAET_X7_Hausnotruf_Station: {
    name: 'Hausnotruf',
    aufgabe: 'Gehört zum Notrufknopf an Margaretes Arm. Melden sich weder Claudia noch Ingrid M., löst ein Relais den Hausnotruf aus, und der Alarm geht an die Hausnotrufzentrale. Die Station hat Margarete schon, neu sind nur Relais und Netzteil.',
    teile: [
      ['Relais Shelly 1 Gen4', '19,79 €', 'https://www.berrybase.de/shelly-1-gen4-schaltaktor-16a-wlan-zigbee-matter-bluetooth'],
      ['Steckernetzteil 12 V für das Relais', '5,90 €', 'https://www.berrybase.de/steckernetzteil-12v-dc-1a-12w-hohlstecker-5-5x2-1mm'],
    ],
  },
  GERAET_X8_Kochfeld_Sensortasten: {
    name: 'Kochfeld mit Sensortasten',
    aufgabe: 'War der Strom weg, bleibt es aus, bis es jemand ganz normal wieder anmacht.',
    teile: [],
  },
  GERAET_X9_Backofen_Sensortasten: {
    name: 'Backofen mit Sensortasten',
    aufgabe: 'Geht zusammen mit dem Kochfeld aus.',
    teile: [],
  },
};
