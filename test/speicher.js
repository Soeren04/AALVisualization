// Zählt in MB: ausgepackte Bilder im Arbeitsspeicher und alles, was auf der Grafikkarte liegt. Schätzwerte aus Größe und Format.
const handy = !new URLSearchParams(location.search).has('rechner');

// Läuft in der Seite, bevor dort irgendetwas anderes läuft.
function zaehle(handy) {
  if (handy) { const alt = matchMedia.bind(window); window.matchMedia = (q) => (q.includes('pointer: coarse') ? { matches: true, addEventListener() {}, addListener() {} } : alt(q)); }
  const s = window.speicher = { bilder: 0, bilderHoechst: 0, dekodiert: 0, textur: 0, ziel: 0, puffer: 0, hoechst: 0, programme: 0, offenHoechst: 0, offen: () => offen.size, fehler: [], groesste: [], texturen: new Map() };
  const merke = () => { s.bilderHoechst = Math.max(s.bilderHoechst, s.bilder); s.hoechst = Math.max(s.hoechst, s.bilder + s.textur + s.ziel + s.puffer); };
  const machBild = window.createImageBitmap.bind(window), zu = ImageBitmap.prototype.close, offen = new Map();
  window.createImageBitmap = async (...a) => { const b = await machBild(...a), n = b.width * b.height * 4; offen.set(b, n); s.offenHoechst = Math.max(s.offenHoechst, offen.size); s.bilder += n; s.dekodiert += n; merke(); return b; };
  ImageBitmap.prototype.close = function close() { s.bilder -= offen.get(this) ?? 0; offen.delete(this); zu.call(this); };
  const P = WebGL2RenderingContext.prototype, G = WebGL2RenderingContext;
  const breit = { [G.RGBA8]: 4, [G.SRGB8_ALPHA8]: 4, [G.RGBA16F]: 8, [G.RGBA32F]: 16, [G.R8]: 1, [G.RG8]: 2, [G.R16F]: 2, [G.RG16F]: 4, [G.R32F]: 4, [G.R32UI]: 4, [G.DEPTH_COMPONENT16]: 2, [G.DEPTH_COMPONENT24]: 4, [G.DEPTH_COMPONENT32F]: 4, [G.DEPTH24_STENCIL8]: 4, [G.R11F_G11F_B10F]: 4 };
  const text = new Map(), rend = new Map(), puff = new Map(), welche = { [G.TEXTURE_2D]: G.TEXTURE_BINDING_2D, [G.TEXTURE_2D_ARRAY]: G.TEXTURE_BINDING_2D_ARRAY, [G.TEXTURE_CUBE_MAP]: G.TEXTURE_BINDING_CUBE_MAP, [G.TEXTURE_3D]: G.TEXTURE_BINDING_3D };
  const setze = (karte, feld, o, n, name) => { s[feld] += n - (karte.get(o)?.n ?? 0); karte.set(o, { n, name }); merke(); };
  const huelle = (name, danach) => { const alt = P[name]; P[name] = function neu(...a) { const r = alt.apply(this, a); danach(this, a, r); return r; }; };
  huelle('texStorage2D', (gl, [z, l, f, b, h]) => setze(text, 'textur', gl.getParameter(welche[z]), b * h * (breit[f] ?? 4) * (z === G.TEXTURE_CUBE_MAP ? 6 : 1) * (l > 1 ? 4 / 3 : 1), `${b}x${h} ${f}`));
  huelle('texStorage3D', (gl, [z, l, f, b, h, t]) => setze(text, 'textur', gl.getParameter(welche[z]), b * h * t * (breit[f] ?? 4) * (l > 1 ? 4 / 3 : 1), `${b}x${h}x${t} ${f}`));
  huelle('texImage2D', (gl, a) => {
    if (a.length < 9) return;
    const wuerfel = a[0] >= G.TEXTURE_CUBE_MAP_POSITIVE_X && a[0] <= G.TEXTURE_CUBE_MAP_NEGATIVE_Z, o = gl.getParameter(wuerfel ? G.TEXTURE_BINDING_CUBE_MAP : G.TEXTURE_BINDING_2D), n = a[3] * a[4] * (breit[a[2]] ?? 4);
    if (a[1] === 0 && (!wuerfel || a[0] === G.TEXTURE_CUBE_MAP_POSITIVE_X)) setze(text, 'textur', o, n * (wuerfel ? 6 : 1), `${a[3]}x${a[4]} ${a[2]} Bild`);
  });
  huelle('texImage3D', (gl, a) => { if (a[1] === 0) setze(text, 'textur', gl.getParameter(welche[a[0]]), a[3] * a[4] * a[5] * (breit[a[2]] ?? 4), `${a[3]}x${a[4]}x${a[5]} ${a[2]} Bild`); });
  huelle('deleteTexture', (gl, [o]) => { if (text.has(o)) { s.textur -= text.get(o).n; text.delete(o); } });
  huelle('renderbufferStorage', (gl, [, f, b, h]) => setze(rend, 'ziel', gl.getParameter(G.RENDERBUFFER_BINDING), b * h * (breit[f] ?? 4)));
  huelle('renderbufferStorageMultisample', (gl, [, m, f, b, h]) => setze(rend, 'ziel', gl.getParameter(G.RENDERBUFFER_BINDING), b * h * (breit[f] ?? 4) * Math.max(1, m)));
  huelle('deleteRenderbuffer', (gl, [o]) => { if (rend.has(o)) { s.ziel -= rend.get(o).n; rend.delete(o); } });
  huelle('bufferData', (gl, [z, d]) => { const b = gl.getParameter(z === G.ELEMENT_ARRAY_BUFFER ? G.ELEMENT_ARRAY_BUFFER_BINDING : z === G.UNIFORM_BUFFER ? G.UNIFORM_BUFFER_BINDING : G.ARRAY_BUFFER_BINDING); if (b) setze(puff, 'puffer', b, typeof d === 'number' ? d : d?.byteLength ?? 0); });
  huelle('deleteBuffer', (gl, [o]) => { if (puff.has(o)) { s.puffer -= puff.get(o).n; puff.delete(o); } });
  huelle('linkProgram', () => { s.programme++; });
  s.liste = (n = 15) => [...text.values()].sort((a, b) => b.n - a.n).slice(0, n).map((x) => `${(x.n / 1e6).toFixed(1)} MB  ${x.name}`);
  addEventListener('error', (e) => { if (e.message) s.fehler.push(e.message); });
  addEventListener('unhandledrejection', (e) => s.fehler.push(String(e.reason)));
}

const rahmen = Object.assign(document.createElement('iframe'), { width: handy ? 390 : 1280, height: handy ? 760 : 760 });
const seite = await (await fetch('../index.html', { cache: 'no-store' })).text();
rahmen.srcdoc = seite.replace('<head>', `<head><base href="${new URL('../', location.href).href}"><script>(${zaehle})(${handy})</scr` + 'ipt>');
document.body.append(rahmen);
window.rahmen = rahmen;
const start = performance.now(), verlauf = window.verlauf = [], mb = (n) => (n / 1e6).toFixed(0).padStart(4);
window.heap = 0;
setInterval(() => { window.heap = Math.max(window.heap, performance.memory?.usedJSHeapSize ?? 0); }, 20);
const uhr = setInterval(() => {
  const s = rahmen.contentWindow?.speicher;
  if (!s) return;
  verlauf.push(`${((performance.now() - start) / 1000).toFixed(0).padStart(3)} s  Bilder ${mb(s.bilder)}  Texturen ${mb(s.textur)}  Ziele ${mb(s.ziel)}  Puffer ${mb(s.puffer)}  höchstens zugleich ${mb(s.hoechst)}  Programme ${s.programme}  Programmspeicher ${mb(performance.memory?.usedJSHeapSize ?? 0)}  höchstens ${mb(window.heap)}  Bilder offen ${s.offen()}  höchstens ${s.offenHoechst}`);
  document.querySelector('#stand').textContent = [...verlauf.slice(-25), '', ...s.liste(), ...s.fehler].join('\n');
  if (verlauf.length > 90) clearInterval(uhr);
}, 1000);
