# Margaretes Wohnung

**[aal.soerentodenhagen.de](https://aal.soerentodenhagen.de/)**

Margarete ist 81 und wohnt allein. Diese Seite zeigt ihre Wohnung in 3D und wie Sensoren, Ansagen und Meldungen ihr im Alltag helfen. Man scrollt durch sechs Situationen oder geht selbst hinein, öffnet Schränke, dreht Hähne auf und löst Szenarien aus.

*An interactive 3D apartment that shows how a smart home can support an older person living alone. Built with three.js and plain JavaScript modules, without a framework or build step. Interface and comments are in German.*

[![Startansicht: die Wohnung von schräg oben](doku/start.jpg)](https://aal.soerentodenhagen.de/)

## Was man sehen kann

| Tabletten | Rauch | Szenarien |
|---|---|---|
| ![Margarete am offenen Medikamentenschrank](doku/tabletten.jpg) | ![Rauch zieht aus der Küche in den Flur, der Melder schlägt an](doku/rauch.jpg) | ![Liste der Szenarien in der begehbaren Wohnung](doku/szenarien.jpg) |

- **Sechs Situationen zum Scrollen:** Sturz im Bad, vergessener Herd, Tabletten, Nachtlicht, nächtliches Verlassen der Wohnung und Rauch
- **Begehbare Wohnung:** Türen, Schränke, Schubladen, Lampen und Wasserhähne lassen sich bedienen
- **Margarete als Figur:** Sie sucht sich Wege um Möbel herum, greift nach Griffen und beschäftigt sich selbst, wenn niemand sie steuert
- **Ablauflogik:** Fristen, Rückfragen und Meldungen laufen nach festen Regeln und sind von der Darstellung getrennt
- **Brand und Wasser:** Feuer breitet sich über Möbel aus, Becken laufen über und der Boden wird nass
- **Tablettenerkennung:** Ein kleines neuronales Netz wertet das Bild der Schrankkamera direkt im Browser aus. Modell, Messwerte und ein Skript zum Nachtrainieren stehen in [PillTracker](https://github.com/Soeren04/PillTracker)

## Lokal starten

Es gibt nichts zu installieren und nichts zu bauen. Nötig sind Python oder ein anderer Webserver, ein aktueller Browser mit WebGL 2 und Internet, weil three.js von einem CDN kommt.

```bash
git clone --depth 1 https://github.com/Soeren04/AALVisualization.git
cd AALVisualization
python -m http.server 8000
```

Danach <http://localhost:8000/> öffnen. Beim ersten Mal lädt der Browser rund 30 MB.

## Aufbau

```mermaid
flowchart LR
  S[Scrollfilm] --> L[Ablauflogik]
  A[Anfassen und Szenarien] --> L
  F[Margarete] --> L
  L --> M[Ansagen und Meldungen]
  L --> W[Licht, Herd, Sensoren]
  W --> D[3D-Darstellung]
  F --> D
  B[Brand und Wasser] --> D
  B --> L
```

| Ordner | Inhalt |
|---|---|
| `js/main.js` | Startpunkt, Bildschleife und Ansichten |
| `js/sim/` | Ablauflogik, Szenarien, Margarete und Scrollfilm. `logik.js` kennt weder Bildschirm noch 3D |
| `js/brand/` | Ausbreitung, Flammen, Rauch und einstürzende Möbel |
| `js/wasser/` | Hähne, Becken und Wasser auf dem Boden |
| `js/ki/` | Schrankkamera und Auswertung mit ONNX Runtime Web |
| `js/` | Kamera, Licht, Schatten, Klang, Kollision und bewegliche Teile |
| `daten/` | Grundriss als JSON, Grundlage für Modell, Kollision und Wege |
| `modell/` | Wohnung, Figur und ihre Gegenstände als glTF |
| `test/` | Prüfseiten, die im Browser laufen |
| `funk/` | Eigene Seite: Reichweite und Laufzeit des Funknetzes in der Wohnung |

Drei Entscheidungen prägen den Code:

- **Logik ohne Darstellung.** Die Abläufe rechnen nur mit Zustand, Uhr und Fristen. So lassen sie sich ohne 3D prüfen.
- **Wenige Zeichenaufrufe.** `buendeln.js` fasst rund 1.800 Teile zu gemeinsamen Netzen zusammen, einzeln beweglich bleiben sie trotzdem.
- **Shader vorher übersetzen.** Das geschieht nach dem Laden im Hintergrund, damit beim Scrollen nichts hängt.

## Prüfen

Mit laufendem Webserver zum Beispiel <http://localhost:8000/test/index.html> öffnen. Die Seite spielt die Abläufe durch und zeigt, welche Prüfungen bestehen. Weitere Seiten prüfen Bewegungen, Griffe, Szenarien und die Tablettenerkennung.

## Grenzen

Die Seite ist eine Darstellung und steuert keine Geräte. Brand, Rauch und Wasser sind vereinfacht und keine Sicherheitsberechnung. Margarete und ihre Familie sind erfunden.

## Rechte

© 2026 Soeren04. Alle Rechte vorbehalten, siehe [LICENSE](LICENSE). Für three.js, ONNX Runtime Web und die Schrift Hanken Grotesk gelten eigene Lizenzen, sie stehen in [LIZENZEN.txt](LIZENZEN.txt).
