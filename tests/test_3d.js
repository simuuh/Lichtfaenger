'use strict';
/* 3D-Grafik mit Software-WebGL: läuft auch ohne Grafikkarte, darum nur wenige Bilder. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, skip } = require('./browser.js');

/* Läuft in der Seite, nicht in Node. */
async function scenario() {
  const lf = window.__lf, $ = (id) => document.getElementById(id), out = {};
  /* Nur die eigenen Schritte zeichnen, sonst rechnet die Schleife der Seite mit. */
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  const colors = () => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 90;
    const g = c.getContext('2d'); g.drawImage($('screen3d'), 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data, set = new Set();
    for (let i = 0; i < d.length; i += 4) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return set.size;
  };
  const put = (x, y, ang) => lf.set({ px: x + 0.5, py: y + 0.5, ang: ang });

  /* Sackgasse mit Bücherregal, allen Geistern und Gegenständen. */
  LevelTools.EXAMPLES[0].text = ['Thema: keller', '#############', '#.DSK.D.KDKE#', '#1#..2#B.####', '#*#O.3#######', '#############'].join('\n');
  for (const q of ['hoch', 'mittel']) {
    lf.quality(q); lf.start(0);
    lf.step(1 / 60);
    out[q] = { is3d: lf.is3d(), colors: colors(), hidden2d: $('screen').hidden };
  }
  put(4, 1); lf.step(0.02);
  put(3, 1); lf.step(0.02);
  put(5, 1); lf.step(0.02);
  out.secret = !!lf.secret();
  const first = lf.view().info();
  /* Mitten im Spiel umschalten und zurück: Spielstand bleibt, nichts sammelt sich an. */
  const before = JSON.stringify(lf.state());
  lf.quality('niedrig'); out.low = lf.is3d();
  lf.quality('mittel'); out.back = lf.is3d();
  out.sameState = JSON.stringify(lf.state()) === before;
  for (let i = 0; i < 4; i++) lf.quality('mittel');
  lf.view().render();
  out.info = [first, lf.view().info()];
  lf.start(1); lf.step(1 / 60); out.library = { is3d: lf.is3d(), colors: colors() };
  /* Spiegelsaal: echte Spiegel nur auf «Hoch», höchstens zwei. Garten: Himmel und Hecken. */
  out.mirrors = {};
  for (const q of ['hoch', 'mittel']) {
    lf.quality(q); lf.start(2); lf.step(1 / 60);
    let most = 0;
    for (let i = 0; i < 6; i++) { lf.set({ ang: i * 1.05 }); lf.step(1 / 60); most = Math.max(most, lf.view().info().reflecting); }
    out.mirrors[q] = { is3d: lf.is3d(), colors: colors(), planes: lf.view().info().mirrors, most: most };
  }
  lf.start(3); lf.step(1 / 60); out.garden = { is3d: lf.is3d(), colors: colors(), planes: lf.view().info().mirrors };
  /* Geheimwand in jedem Thema und in 2D öffnen */
  out.slabs = [['mittel', 0], ['mittel', 1], ['mittel', 2], ['mittel', 3], ['niedrig', 1]].map(([q, i]) => {
    LevelTools.EXAMPLES[0].text = ['Thema: keller', '########', '#S..%.*#', '#...####', '#E..####', '########'].join('\n');
    lf.quality(q); lf.start(i);
    const s = lf.slabs()[0], flat = i === 0 || i === 1;
    put(s.x - (flat ? 0.8 : 0), s.y - (flat ? 0 : 0.8), flat ? 0 : Math.PI / 2);
    lf.keys.up = true;
    for (let n = 0; n < 7; n++) lf.step(0.5);
    lf.keys.up = false;
    return s.open;
  });
  return out;
}

test('alle Themen in 3D, Umschalten, Spiegel nur auf «Hoch»', { skip }, async () => {
  const { errors, result: r } = await play(scenario, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  for (const q of ['hoch', 'mittel']) {
    assert.equal(r[q].is3d, true, q);
    assert.equal(r[q].hidden2d, true, q);
    assert.ok(r[q].colors > 300, q + ': Bild fast leer, Farben: ' + r[q].colors);
  }
  assert.deepEqual([r.secret, r.low, r.back, r.sameState, r.library.is3d], [true, false, true, true, true]);
  assert.ok(r.mirrors.hoch.most >= 1 && r.mirrors.hoch.most <= 2, JSON.stringify(r.mirrors));
  assert.equal(r.mirrors.mittel.most, 0);
  for (const v of [r.mirrors.hoch, r.mirrors.mittel, r.garden]) { assert.equal(v.is3d, true); assert.ok(v.colors > 300, 'Bild fast leer: ' + JSON.stringify(v)); }
  assert.deepEqual(r.slabs, [1, 1, 1, 1, 1]);
  assert.ok(r.mirrors.hoch.planes > 3); assert.equal(r.garden.planes, 0);
  assert.ok(r.library.colors > 300, 'Bibliothek fast leer, Farben: ' + r.library.colors);
  assert.ok(r.info[1].geometries <= r.info[0].geometries + 5, 'Speicher wächst: ' + JSON.stringify(r.info));
});

/* Läuft auf der echten Grafikkarte, falls es eine gibt. Ungültige Zahlen in einem Shader
   zeigen sich nur dort: Der Leuchteffekt macht daraus ein schwarzes Bild. */
async function brightness() {
  const lf = window.__lf, dark = [];
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  const c = document.createElement('canvas'); c.width = 32; c.height = 18;
  const g = c.getContext('2d', { willReadFrequently: true });
  lf.quality('hoch');
  for (let n = 0; n < 240; n++) {
    if (n % 60 === 0) lf.start(n / 60);
    const at = [[8.5, 6.5], [8.5, 6.5], [10.5, 5.5], [10.5, 6.5]][(n / 60) | 0];
    lf.set({ px: at[0], py: at[1], ang: n * 0.21 - 0.9, light: n % 2 });
    lf.step(1 / 30);
    g.drawImage(document.getElementById('screen3d'), 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    if (sum / (32 * 18 * 3) < 3) dark.push(n);
  }
  return { is3d: lf.is3d(), dark: dark };
}

test('kein schwarzes Bild beim Umsehen auf «Hoch»', { skip }, async () => {
  const { errors, result } = await play(brightness, ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  assert.deepEqual(result, { is3d: true, dark: [] });
});

async function loading() {
  const lf = window.__lf, $ = (id) => document.getElementById(id), out = {};
  const wait = async () => { for (let i = 0; i < 100 && !$('loading').hidden; i++) await new Promise((r) => setTimeout(r, 30)); return $('loading').hidden; };
  lf.quality('mittel'); lf.start(0);
  out.first = !$('loading').hidden;
  out.done = await wait();
  lf.start(0); out.again = !$('loading').hidden;
  lf.quality('niedrig'); lf.start(2); out.flat = !$('loading').hidden;
  return out;
}

test('Ladeanzeige nur beim ersten 3D-Start', { skip }, async () => {
  const { errors, result } = await play(loading, ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  assert.deepEqual(result, { first: true, done: true, again: false, flat: false });
});
