// Bilder am Handy: gepackt lassen, eins nach dem anderen auspacken, hochladen und gleich wieder wegwerfen.
// GLTFLoader packt sonst alle rund 480 Bilder auf einmal aus und hält sie offen. Daran scheitert Safari auf dem iPhone.
//
//   sparlader(new GLTFLoader())        lädt Modelle, deren Bilder gepackt bleiben. Ihre Maße schreibt werkzeug/handymodell.py ins Modell.
//   await mitBild(t, () => …)          t ist währenddessen ausgepackt und danach wieder leer
//   await ladeBild(renderer, t)        bringt t auf die Grafikkarte
import * as THREE from 'three';

export function sparlader(lader) {
  // Tritt an die Stelle der eingebauten Erweiterung gleichen Namens.
  return lader.register((parser) => ({
    name: 'EXT_texture_webp',
    loadTexture(nr) {
      const def = parser.json.textures[nr], quelle = def.extensions?.EXT_texture_webp?.source ?? def.source, { mimeType, extras } = parser.json.images[quelle];
      return parser.loadTextureImage(nr, quelle, {
        isKTX2Loader: true, // so gibt der Lader die Bytes her, statt sie auszupacken
        parse(daten, fertig) {
          const t = new THREE.Texture();
          t.source.data = leer(...extras.masse);
          t.source.gepackt = { blob: new Blob([daten], { type: mimeType }), masse: extras.masse };
          fertig(t);
        },
      });
    },
  }));
}

const leer = (width, height) => ({ width, height });
export const gepackt = (t) => !!t?.isTexture && !!t.source.gepackt;
let reihe = Promise.resolve(); // nie zwei zugleich

export function mitBild(t, tu) {
  const { blob, masse } = t.source.gepackt;
  return (reihe = reihe.catch(() => {}).then(async () => {
    const bild = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    t.source.data = bild; t.needsUpdate = true;
    try { return tu(); } finally { t.source.data = leer(...masse); bild.close(); }
  }));
}

export async function ladeBild(renderer, t) {
  if (!gepackt(t)) { renderer.initTexture(t); return; }
  if (t.oben) return;
  t.oben = true;
  await mitBild(t, () => renderer.initTexture(t));
}

export function bilderVon(wurzel) {
  const bilder = new Set();
  wurzel.traverse((o) => { for (const m of [o.material ?? []].flat()) for (const x of Object.values(m)) if (x?.isTexture) bilder.add(x); });
  return bilder;
}
