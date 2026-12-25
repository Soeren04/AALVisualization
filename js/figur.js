// Die kleine Figur unten rechts. Man zieht sie in die Wohnung und steht dann dort. Antippen oder Eingabetaste geht auch.
export function neueFigur({ knopf, landung, betritt, ruhig }) {
  const geist = knopf.querySelector('svg').cloneNode(true);
  geist.id = 'gezogen'; geist.style.visibility = 'hidden';
  document.body.append(geist);
  let zug = null, gezogen = false;
  const stelle = (x, y) => { geist.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; };
  // Am Handy steht sie über dem Finger, sonst sieht man die Landestelle nicht.
  const fuesse = (e) => [e.clientX, e.clientY - (e.pointerType === 'mouse' ? 0 : 46)];

  knopf.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    knopf.setPointerCapture(e.pointerId);
    zug = { id: e.pointerId, x: e.clientX, y: e.clientY, ort: null }; gezogen = false;
  });
  knopf.addEventListener('pointermove', (e) => {
    if (!zug || e.pointerId !== zug.id) return;
    if (!gezogen && Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 6) return;
    if (!gezogen) { gezogen = true; document.body.classList.add('zieht'); geist.style.visibility = ''; }
    const [x, y] = fuesse(e);
    stelle(x, y);
    zug.ort = landung(x, y);
    geist.classList.toggle('daneben', !zug.ort);
  });
  function ende(e, ab) {
    if (!zug || e.pointerId !== zug.id) return;
    const { ort } = zug, [x, y] = fuesse(e);
    zug = null;
    landung(null);
    if (!gezogen) return;
    if (!ab && ort) { fertig(); betritt(ort); return; }
    // Daneben: Sie geht zurück an ihren Platz.
    const r = knopf.getBoundingClientRect();
    if (ruhig.matches) { fertig(); return; }
    geist.animate([{ transform: `translate(${x}px, ${y}px) translate(-50%, -100%)` }, { transform: `translate(${r.x + r.width / 2}px, ${r.y + r.height * 0.8}px) translate(-50%, -100%)` }], { duration: 260, easing: 'ease-out' }).finished.finally(fertig);
  }
  const fertig = () => { geist.style.visibility = 'hidden'; document.body.classList.remove('zieht'); };
  knopf.addEventListener('pointerup', (e) => ende(e, false));
  knopf.addEventListener('pointercancel', (e) => ende(e, true));
  knopf.addEventListener('click', () => { if (gezogen) { gezogen = false; return; } betritt(null); });
}
