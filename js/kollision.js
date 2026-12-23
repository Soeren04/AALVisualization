// Kollision im Grundriss: ein Kreis gegen achsparallele Rechtecke [x0, y0, x1, y1].

const RADIUS = 0.2;

// Möbel kommen beim Laden des Modells dazu, damit die Kollision immer zum sichtbaren Stand passt.
export function hindernisse(d) {
  const [bx0, by0, bx1, by1] = d.balkon;
  return [
    ...d.waende,
    ...d.fenster.map((f) => f.rechteck),
    ...d.tueren.filter((t) => t[0] === 'Wohnungstuer').map((t) => t.slice(1, 5)),
    // Balkongeländer
    [bx0 - 0.1, by0, bx0 + 0.05, by1], [bx1 - 0.05, by0, bx1 + 0.1, by1], [bx0, by1 - 0.05, bx1, by1 + 0.1],
  ];
}

export function schiebe(p, rechtecke, r = RADIUS) {
  for (let runde = 0; runde < 4; runde++) {
    let frei = true;
    for (const [x0, y0, x1, y1] of rechtecke) {
      const nx = Math.max(x0, Math.min(p.x, x1));
      const ny = Math.max(y0, Math.min(p.y, y1));
      const dx = p.x - nx, dy = p.y - ny;
      const q = dx * dx + dy * dy;
      if (q >= r * r - 1e-9) continue;
      frei = false;
      if (q > 1e-9) {
        const a = Math.sqrt(q);
        p.x = nx + (dx / a) * r;
        p.y = ny + (dy / a) * r;
      } else {
        const wege = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.y - y0, 0, -1], [y1 - p.y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        p.x += wege[1] * (wege[0] + r);
        p.y += wege[2] * (wege[0] + r);
      }
    }
    if (frei) return true;
  }
  return false;
}

// Kleine Teilschritte, damit man auch bei langsamem Bildaufbau nicht durch dünne Wände springt.
export function gehe(p, dx, dy, rechtecke) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
  for (let i = 0; i < n; i++) {
    const q = { x: p.x + dx / n, y: p.y + dy / n };
    if (!schiebe(q, rechtecke)) return;
    p.x = q.x; p.y = q.y;
  }
}

export function raumBei(x, y, d) {
  for (const [name, [x0, y0, x1, y1]] of Object.entries(d.raeume)) {
    if (x >= x0 - 0.06 && x <= x1 + 0.06 && y >= y0 - 0.06 && y <= y1 + 0.06) return name;
  }
  const [x0, y0, x1, y1] = d.balkon;
  return x >= x0 && x <= x1 && y >= y0 - 0.3 && y <= y1 ? 'Balkon' : null;
}
