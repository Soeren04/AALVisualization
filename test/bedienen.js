// Hilfen zum Durchklicken der Seite in der Konsole: await import('./test/bedienen.js?v=e773361185')
// Die Bilder werden von Hand weitergezählt, damit es auch in einem verdeckten Fenster läuft.
import * as THREE from 'three';
import { uhr } from '../js/sim/logik.js?v=e773361185';
import { systemstand } from '../js/sim/anzeige.js?v=e773361185';
for (let i = 0; i < 160 && !window.wohnung; i++) await new Promise((r) => setTimeout(r, 250));
wohnung.renderer.setAnimationLoop(null);
let T = performance.now();
const kopf = () => [...document.querySelectorAll('.antworten button')];
export const h = {
  async lauf(n = 60, ms = 33) { for (let i = 0; i < n; i++) { T += ms; wohnung.bildschritt(T); for (let k = 0; k < 4; k++) await 0; } await new Promise((r) => setTimeout(r, 60)); wohnung.zeichne(); T += 16; wohnung.bildschritt(T); }, // die Pause lässt Größenänderungen ankommen
  async klick(wahl, n = 60) { const e = document.querySelector(wahl); if (!e) throw new Error(`fehlt: ${wahl}`); e.click(); await h.lauf(n); },
  async knopf(text, n = 60) {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent === text && !x.closest('[hidden]'));
    if (!b) throw new Error(`Knopf fehlt: ${text}, da sind: ${h.knoepfe().join(' | ')}`);
    b.click(); await h.lauf(n);
  },
  // Beispiel starten wie über die Adresse. zusaetze beim Rauchalarm: 'zu', 'nachts', 'offline'
  async szene(id, zusaetze = []) {
    if (wohnung.zustand.ort !== 'frei') { location.hash = 'umsehen'; await new Promise((r) => setTimeout(r, 60)); await h.lauf(90); }
    wohnung.simulation.starte(id, zusaetze);
    await h.lauf(60);
  },
  // Stelle beim Hinunterscrollen, in Bildschirmhöhen
  async scroll(u) { scrollTo(0, u * innerHeight); await new Promise((r) => setTimeout(r, 30)); await h.lauf(90); },
  // Zeigt und klickt auf einen Punkt der Wohnung (Grundriss: x, y, Höhe). Ergebnis: Text unter der Maus vor und nach dem Klick.
  async tippe(x, y, z, n = 45, klick = true) {
    const c = document.querySelector('#bild'), r = c.getBoundingClientRect(), k = wohnung.kamera, v = k.position.clone().set(x, z, -y).project(k);
    const wo = { clientX: r.left + ((v.x + 1) / 2) * r.width, clientY: r.top + ((1 - v.y) / 2) * r.height, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true };
    const zeige = async () => { c.dispatchEvent(new PointerEvent('pointermove', wo)); await h.lauf(3, 60); const t = document.querySelector('#tipp'); return t.hidden ? '' : t.textContent; };
    const vor = await zeige();
    if (!klick) return vor;
    const fange = c.setPointerCapture; c.setPointerCapture = () => {};
    c.dispatchEvent(new PointerEvent('pointerdown', wo)); c.dispatchEvent(new PointerEvent('pointerup', wo));
    c.setPointerCapture = fange;
    await h.lauf(n);
    return [vor, await zeige()];
  },
  // Mitte eines Gegenstands im Grundriss, passend für tippe(...h.mitte('DETAIL_Telefon'))
  mitte(name) { const c = new THREE.Box3().setFromObject(wohnung.szene.getObjectByName(name)).getCenter(new THREE.Vector3()); return [c.x, -c.z, c.y]; },
  // Stellt die Kamera nah vor einen Gegenstand. azimut 0 von vorne, 90 von rechts
  async nah(name, weit = 1.2, azimut = 0, neigung = 25) {
    const [x, y, z] = h.mitte(name), k = wohnung.kamera, a = (azimut * Math.PI) / 180, n = (neigung * Math.PI) / 180;
    wohnung.zustand.ansicht = null;
    wohnung.orbit.target.set(x, z, -y);
    k.position.set(x + weit * Math.cos(n) * Math.sin(a), z + weit * Math.sin(n), -y + weit * Math.cos(n) * Math.cos(a));
    wohnung.orbit.update();
    await h.lauf(40);
  },
  // Dauer eines Bildes in Millisekunden, mit Warten auf die Grafikkarte
  mess(mal = 5) {
    const gl = wohnung.renderer.getContext(), p = new Uint8Array(4), liste = [];
    for (let i = 0; i < mal; i++) { const t = performance.now(); wohnung.zeichne(); T += 16; wohnung.bildschritt(T); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); liste.push(+(performance.now() - t).toFixed(1)); }
    return liste;
  },
  async weiter(mal = 1) { for (let i = 0; i < mal; i++) { wohnung.simulation.springe(); await h.lauf(70); } },
  protokoll: (ab = 0) => wohnung.simulation.protokoll.slice(ab).map((p) => `${uhr(p.zeit)} ${p.text}`),
  knoepfe: () => kopf().map((b) => b.textContent),
  uhr: () => uhr(wohnung.simulation.logik.s.zeit),
  stand: () => systemstand(wohnung.simulation.logik),
  handy: () => [...document.querySelectorAll('#handys .nachricht')].map((x) => x.innerText.replace(/\n+/g, ' / ')),
};
window.h = h;
