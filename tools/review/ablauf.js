'use strict';
/* Macht Bilder und prüft heikle Abläufe im echten Spiel: node tools/review/ablauf.js <Ordner für die Bilder>
   Urteilt nicht selbst, sondern zeigt Werte. Was sie bedeuten, steht im jeweiligen Bericht docs/review-*.md. */
const fs = require('node:fs'), path = require('node:path');
const out = process.argv[2];
if (!out) { console.error('Gib einen Ordner für die Bilder an, ausserhalb vom Projekt.'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });

/* Läuft in der Seite: ein Bogen mit vier Levels, je Start, ein Geist und ein Gegenstand */
function sheet(from) {
  const lf = window.__lf, G = lf.game, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1440; c.height = 1080; g.font = '20px sans-serif'; g.fillStyle = '#fff';
  const snap = (col, row, text) => { g.drawImage(document.getElementById('screen3d'), col * 480, row * 270, 480, 270); g.fillText(text, col * 480 + 8, row * 270 + 260); };
  const look = function (o, max) {
    let best = [-1, 0];
    for (let a = 0; a < 24; a++) {
      const r = a * Math.PI / 12; let d = 0;
      while (d < max && !G.isSolid(Math.floor(o.x - Math.cos(r) * (d + 0.3)), Math.floor(o.y - Math.sin(r) * (d + 0.3)))) d += 0.05;
      if (d > best[0] + 0.01) best = [d, r];
    }
    return { px: o.x - Math.cos(best[1]) * best[0], py: o.y - Math.sin(best[1]) * best[0], ang: best[1] };
  };
  LevelTools.EXAMPLES.slice(from, from + 4).forEach(function (e, row) {
    lf.start(from + row); for (let n = 0; n < 40; n++) lf.step(0.05);
    snap(0, row, e.id + ' Start');
    const gh = G.ghosts[row % G.ghosts.length], a = look(gh, 2.2);
    for (let n = 0; n < 14; n++) { lf.set(a); lf.step(0.03); }
    snap(1, row, gh.name + ' ' + gh.state);
    lf.start(from + row);
    const it = G.items.find((o) => o.type === 'K') || G.items[0], b = look(it, 2.4);
    for (let n = 0; n < 24; n++) { lf.set(b); lf.step(0.03); }
    snap(2, row, 'Blick auf ' + it.type);
  });
  return c.toDataURL('image/jpeg', 0.85);
}

/* Läuft in der Seite: Speichern, Abbrechen, Schubser, letztes Level */
function flows() {
  const lf = window.__lf, G = lf.game, $ = (id) => document.getElementById(id), r = {};
  const take = (o) => { lf.set({ px: o.x, py: o.y }); lf.step(0.03); };
  const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  const saved = () => (JSON.parse(localStorage.getItem('lf_progress') || '{}')[LevelTools.EXAMPLES[0].id] || {}).stars;
  const stars = () => G.items.filter((o) => o.type === '*');
  lf.start(0); take(stars()[0]); take(G.items.find((o) => o.type === 'K'));
  r.vorEsc = { sterne: G.stars, schluessel: G.keyCount };
  for (let n = 0; n < 130; n++) lf.step(1 / 60);
  esc(); r.escHaeltAnUndFragt = !$('pause').hidden && $('menu').hidden; $('pauseMenu').click();
  $('playBtn').click(); r.nachWeiterspielen = { sterne: G.stars, schluessel: G.keyCount };
  const other = stars().filter((o) => !o.taken).pop(); take(other); esc(); $('pauseMenu').click();
  r.sterneNachZweiVerschiedenen = saved();
  const i = LevelTools.EXAMPLES.findIndex((e) => e.level === 0 && e.id === 'blumenwiese');
  lf.start(i); const h = G.ghosts.find((g) => g.type === 2);
  r.schubserFelderInEinemBild = 0;
  for (let n = 0; n < 60; n++) { lf.set({ px: h.x + 0.6, py: h.y, ang: 0 }); const x = G.px; lf.step(1 / 60); r.schubserFelderInEinemBild = Math.max(r.schubserFelderInEinemBild, +Math.abs(G.px - x).toFixed(2)); }
  r.figurAmStartSichtbar = LevelTools.EXAMPLES.map(function (e, k) { lf.start(k); return e.id + ': ' + (G.camBack > 0.45); });
  lf.start(LevelTools.EXAMPLES.length - 1); lf.set({ px: G.exitPos[0], py: G.exitPos[1] - 1 }); lf.step(0.03);
  if (!$('ask').hidden) $('askLeave').click();
  r.letztesLevel = { titel: $('winTitle').textContent, naechstesLevel: !$('winNext').hidden };
  return r;
}

require('./edge.js').run(async function ({ ev, cmd, shot, size, open, frames }) {
  await frames(40); await shot('menu');
  /* Nur die eigenen Schritte zeichnen */
  await ev(async () => { window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 60)); window.__lf.quality('hoch'); });
  const count = await ev(() => LevelTools.EXAMPLES.length);
  for (let i = 0; i < count; i += 4) fs.writeFileSync(path.join(out, 'levels-' + (i / 4 + 1) + '.jpg'), Buffer.from((await ev(sheet, i)).split(',')[1], 'base64'));
  console.log(JSON.stringify(await ev(flows), null, 2));
  await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await size(844, 390, true); await open(); await frames(40); await shot('handy-menu');
  await ev(async function () {
    const raf = () => new Promise((r) => requestAnimationFrame(r)), $ = (id) => document.getElementById(id);
    window.__lf.start(0);
    while (!$('loading').hidden || $('bubble').hidden) await raf();
  });
  await frames(10); await shot('handy-spiel');
  await size(820, 1180, true); await open(); await frames(40); await shot('tablet-menu');
  console.log('Bilder: ' + path.resolve(out));
}, out).catch((e) => { console.error(e.message); process.exitCode = 1; });
