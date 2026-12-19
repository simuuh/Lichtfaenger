'use strict';
/* Spielt ohne WebGL: alle Beispiele starten in 2D, dann Menü → Editor → Testen → Gewinnen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, skip } = require('./browser.js');

/* Läuft in der Seite, nicht in Node. */
async function scenario() {
  const out = { examples: [] };
  const $ = (id) => document.getElementById(id);
  const lf = window.__lf;
  for (let i = 0; i < LevelTools.EXAMPLES.length; i++) {
    lf.start(i);
    for (let n = 0; n < 30; n++) lf.step(1 / 60);
    const px = $('screen').getContext('2d').getImageData(0, 0, 320, 180).data;
    const colors = new Set();
    for (let p = 0; p < px.length; p += 4) colors.add((px[p] << 16) | (px[p + 1] << 8) | px[p + 2]);
    out.examples.push({ playing: lf.state().playing, is3d: lf.is3d(), colors: colors.size });
  }
  $('menuBtn').click();
  out.menu = !$('menu').hidden;
  $('toEditor').click();
  out.editor = !$('editor').hidden;
  const text = SentenceLang.EXAMPLES[1].text;
  $('senttext').value = text;
  $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));
  out.game = !$('game').hidden && lf.state().playing;

  /* Kürzester Weg vom Start zum Ausgang, dann wirklich hinlaufen. */
  const lv = SentenceLang.compile(text).parsed;
  const id = (c) => c[0] + ',' + c[1];
  const from = { [id(lv.start)]: null };
  const queue = [lv.start];
  while (queue.length) {
    const c = queue.shift();
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c[0] + d[0], c[1] + d[1]];
      if (id(n) in from || '#B'.includes(lv.rows[n[1]][n[0]])) continue;
      from[id(n)] = c; queue.push(n);
    }
  }
  const way = [];
  for (let c = lv.exit; c; c = from[id(c)]) way.unshift(c);
  lf.keys.up = true;
  let steps = 0;
  for (const c of way) {
    while (lf.state().playing && steps < 6000) {
      const s = lf.state(), dx = c[0] + 0.5 - s.px, dy = c[1] + 0.5 - s.py;
      if (Math.hypot(dx, dy) < 0.15) break;
      lf.set({ ang: Math.atan2(dy, dx) });
      lf.step(1 / 60); steps++;
    }
  }
  lf.keys.up = false;
  out.steps = steps;
  out.won = !$('win').hidden;
  out.winTitle = $('winTitle').textContent;
  $('winEdit').click();
  out.backInEditor = !$('editor').hidden;
  return out;
}

test('Menü → Editor → Testen → Gewinnen, ohne WebGL in 2D', { skip }, async () => {
  const { errors, result: out } = await play(scenario, ['--disable-gpu', '--disable-3d-apis']);
  /* Three.js meldet das fehlende WebGL selbst. Alles andere ist ein Fehler. */
  assert.deepEqual(errors.filter((e) => !/WebGL/.test(e)), []);
  assert.equal(out.examples.length, 3);
  for (const e of out.examples) { assert.equal(e.playing, true); assert.equal(e.is3d, false); assert.ok(e.colors > 50, 'Bild fast leer: ' + e.colors); }
  for (const k of ['menu', 'editor', 'game', 'won', 'backInEditor']) assert.equal(out[k], true, k + ' ' + JSON.stringify(out));
  assert.equal(out.winTitle, 'Geschafft!');
});
