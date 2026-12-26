// Was der Brand frei lässt: Margaretes Platz, das Möbel, auf dem sie liegt oder sitzt, und ihr Weg bis zur Wohnungstür. Dort brennt nichts und dort liegt nichts.
import { Z, X0, Y0, NX, NY } from './feld.js?v=b622c64f30';

const WEG = 0.55, PLATZ = 0.6, LIEGT = 1, MOEBEL = 0.12, WEIT = 9, NAH = 1.5, RUHT = 1;   // Meter: so weit reicht der freie Streifen um Weg, Platz und Möbel. NAH: so weit weg von ihr bleiben Flammen, wenn sie geht oder steht, RUHT: wenn sie liegt oder sitzt

// einheiten: Teile der Wohnung mit ihrer Ruhelage
export function neueZone(einheiten) {
  const rand = new Float32Array(NX * NY).fill(WEIT), sitze = einheiten.filter((e) => e.art === 'MOEBEL');
  let da = false, stand = '', orte = [];
  const zone = {
    get da() { return da; },
    // Meter bis zum Rand des freien Bereichs, darin negativ
    zelle: (i) => rand[i],
    bei(x, y) {
      if (!da) return WEIT;
      const a = Math.max(0, Math.min(NX - 1.001, (x - X0) / Z - 0.5)), b = Math.max(0, Math.min(NY - 1.001, (y - Y0) / Z - 0.5)), i = a | 0, j = b | 0, f = a - i, g = b - j, c = i + j * NX;
      return (rand[c] * (1 - f) + rand[c + 1] * f) * (1 - g) + (rand[c + NX] * (1 - f) + rand[c + NX + 1] * f) * g;
    },
    beiIhr(x, y) { for (const [a, b, r] of orte) if ((x - a) ** 2 + (y - b) ** 2 < r * r) return true; return false; },
    // Ragt der Kasten hinein? Weltkoordinaten
    trifft({ min, max }) {
      if (!da) return false;
      for (let x = min.x; ; x = Math.min(max.x, x + Z)) { for (let z = min.z; ; z = Math.min(max.z, z + Z)) { if (zone.bei(x, -z) < 0) return true; if (z >= max.z) break; } if (x >= max.x) break; }
      return false;
    },
    // sie: { x, y, traegt, weg: [[x, y], …] } im Grundriss oder null. traegt: Sie liegt oder sitzt. stehtAuf: Gleich steht sie am ersten Punkt des Wegs. Ergebnis: Hat sich etwas geändert?
    setze(sie) {
      orte = sie ? [[sie.x, sie.y, sie.traegt ? RUHT : NAH]] : [];
      if (sie?.stehtAuf && sie.weg?.length) orte.push([...sie.weg[0], NAH]);
      const neu = sie ? [sie.x, sie.y, ...(sie.weg ?? []).flat()].map((v) => v.toFixed(1)).join() + !!sie.traegt : '';
      if (neu === stand) return false;
      stand = neu; da = !!sie; rand.fill(WEIT);
      if (!da) return true;
      const { x, y, traegt } = sie, strecken = [], kasten = [];
      let von = [x, y];
      for (const p of sie.weg ?? []) { strecken.push([...von, ...p, WEG]); von = p; }
      if (traegt) for (const { box: { min, max } } of sitze) if (min.y < 0.5 && max.y < 1.6 && x > min.x - 0.1 && x < max.x + 0.1 && -y > min.z - 0.1 && -y < max.z + 0.1) kasten.push([min.x, -max.z, max.x, -min.z]);
      strecken.push([x, y, x, y, traegt && !kasten.length ? LIEGT : PLATZ]);   // am Boden liegend braucht sie mehr Platz
      for (let j = 0, c = 0; j < NY; j++) for (let i = 0; i < NX; i++, c++) {
        const px = X0 + (i + 0.5) * Z, py = Y0 + (j + 0.5) * Z;
        let best = WEIT;
        for (const [ax, ay, bx, by, r] of strecken) {
          const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
          best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy) - r);
        }
        for (const [x0, y0, x1, y1] of kasten) best = Math.min(best, Math.hypot(Math.max(0, x0 - px, px - x1), Math.max(0, y0 - py, py - y1)) - MOEBEL);
        rand[c] = best;
      }
      return true;
    },
  };
  return zone;
}
