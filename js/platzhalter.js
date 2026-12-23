// Einfache Wohnung aus Quadern. Springt ein, wenn modell/wohnung.glb nicht geladen werden kann.
import * as THREE from 'three';

const farbe = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...extra });

export function platzhalter(d) {
  const m = {
    wand: farbe(0xf2f0ea), holz: farbe(0xc9a27a), fliese: farbe(0xd5dedd), moebel: farbe(0xa87b54), stoff: farbe(0x6f9a98),
    keramik: farbe(0xffffff, { roughness: 0.4 }), metall: farbe(0x9aa5a6), geraet: farbe(0xffffff),
    glas: farbe(0xbfdde4, { transparent: true, opacity: 0.25, roughness: 0.1 }), licht: farbe(0xfff1d0),
  };
  m.licht.name = 'MAT_Licht';
  const wurzel = new THREE.Group();
  const teile = {};
  const quader = (name, [x0, y0, x1, y1], z0, z1, mat) => {
    const g = teile[name] ??= wurzel.add(Object.assign(new THREE.Group(), { name })).children.at(-1);
    const netz = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0), mat);
    netz.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
    g.add(netz);
  };
  const H = d.raumhoehe, T = d.tuerhoehe;

  for (const [n, r] of Object.entries(d.raeume)) {
    quader(`BODEN_${n}`, [r[0] - 0.06, r[1] - 0.06, r[2] + 0.06, r[3] + 0.06], -0.1, 0, n === 'Bad' || n === 'Kueche' ? m.fliese : m.holz);
  }
  quader('BODEN_Balkon', d.balkon, -0.12, -0.02, m.metall);
  quader('DECKE_01', [-0.3, -0.3, d.innenmass[0] + 0.3, d.innenmass[1] + 0.3], H, H + 0.1, m.wand);
  d.waende.forEach((r, i) => quader(`WAND_${String(i + 1).padStart(2, '0')}`, r, 0, H, m.wand));
  for (const [n, ...r] of d.tueren) {
    quader(`STURZ_${n}`, r, T, H, m.wand);
    if (n === 'Wohnungstuer') quader(`TUER_${n}`, [-0.12, r[1], -0.06, r[3]], 0, T, m.moebel);
  }
  for (const f of d.fenster) {
    const r = f.rechteck;
    quader(`FENSTER_${f.name}`, r, 0, f.bruestung, m.wand);
    quader(`FENSTER_${f.name}`, r, f.sturz, H, m.wand);
    quader(`FENSTER_${f.name}`, [r[0], (r[1] + r[3]) / 2 - 0.02, r[2], (r[1] + r[3]) / 2 + 0.02], f.bruestung, f.sturz, m.glas);
  }
  const [bx0, by0, bx1, by1] = d.balkon;
  for (const r of [[bx0, by0, bx0 + 0.04, by1], [bx1 - 0.04, by0, bx1, by1], [bx0, by1 - 0.04, bx1, by1]]) quader('WAND_Balkongelaender', r, 0, 1, m.metall);
  for (const [n, , x0, y0, x1, y1, h] of d.moebel) {
    const mat = /Wanne|WC|Wasch|Kuehl/.test(n) ? m.keramik : /ett|Sofa/.test(n) ? m.stoff : n === 'Herd' ? m.metall : m.moebel;
    quader(`MOEBEL_${n}`, [x0, y0, x1, y1], n === 'Medikamentenschrank' ? 1.3 : 0, h, mat);
  }
  for (const [n, , x, y, z] of d.geraete) {
    const a = 0.05;
    quader(n, [x - a, y - a, x + a, y + a], z - a, z + a, /licht/.test(n) ? m.licht : m.geraet);
  }
  return wurzel;
}
