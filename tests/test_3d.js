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
  lf.start(3); lf.step(1 / 60); out.animals = [lf.view().info().animals, lf.game.animals.length];
  out.garden = { is3d: lf.is3d(), colors: colors(), planes: lf.view().info().mirrors };
  out.more = [5, 6].map((i) => { lf.start(i); lf.step(1 / 60); return { is3d: lf.is3d(), colors: colors(), torches: lf.view().info().torches }; });
  /* Ein Tipp auf einen Geist lässt ihn reden, daneben passiert nichts. Ein Tipp auf den Text schliesst ihn. */
  const tapGhost = function (cv) {
    const gh = lf.game.ghosts[0];
    lf.set({ px: gh.x - 1.6, py: gh.y, ang: 0 }); lf.game.hush(); lf.step(1 / 60);
    const p = lf.view().project(gh.x, gh.y, 0.35), r = cv.getBoundingClientRect(), res = [];
    const hit = (nx, ny) => ['pointerdown', 'pointerup'].forEach((t) => cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + nx * r.width, clientY: r.top + ny * r.height, pointerId: 9, pointerType: 'touch', bubbles: true })));
    lf.game.hush(); hit(0.02, 0.05); res.push($('bubble').hidden);
    hit(p.x, p.y); res.push(!$('bubble').hidden && $('bubbleText').textContent.includes(gh.name));
    const b = $('bubble').getBoundingClientRect();
    hit((b.left + 5 - r.left) / r.width, (b.top + 5 - r.top) / r.height); res.push($('bubble').hidden);
    return res;
  };
  lf.start(4); lf.step(0.1); out.tap = tapGhost($('screen3d'));
  /* Geheimwand in jedem Thema und in 2D öffnen */
  out.slabs = [['mittel', 0], ['mittel', 1], ['mittel', 2], ['mittel', 3], ['mittel', 5], ['mittel', 6], ['niedrig', 1]].map(([q, i]) => {
    LevelTools.EXAMPLES[0].text = ['Thema: keller', '########', '#S..%.*#', '#...####', '#E..####', '########'].join('\n');
    lf.quality(q); lf.start(i);
    const s = lf.slabs().find((o) => !o.gap), flat = i === 0 || i === 1;
    put(s.x - (flat ? 0.8 : 0), s.y - (flat ? 0 : 0.8), flat ? 0 : Math.PI / 2);
    lf.keys.up = true;
    for (let n = 0; n < 7; n++) lf.step(0.5);
    lf.keys.up = false;
    return s.open;
  });
  /* Ein Fehler beim Zeichnen: Das Spiel läuft in 2D weiter, auch im nächsten Level. Ganz am Schluss, 3D ist danach aus. */
  lf.quality('mittel'); lf.start(0);
  const log = console.error; let seen = 0; console.error = () => { seen++; };
  lf.view().render = lf.view().warm = () => { throw new Error('Probe'); };
  for (let i = 1; i < 6; i++) lf.frame(i * 20);
  console.error = log;
  out.crash = [seen, lf.is3d(), lf.state().playing, $('loading').hidden, $('screen').hidden];
  lf.start(1); lf.frame(200); out.crash.push(lf.is3d(), lf.state().playing);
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
  assert.ok(r.animals[0] >= 4); assert.equal(r.animals[0], r.animals[1]);
  for (const v of [r.mirrors.hoch, r.mirrors.mittel, r.garden, ...r.more]) { assert.equal(v.is3d, true); assert.ok(v.colors > 300, 'Bild fast leer: ' + JSON.stringify(v)); }
  assert.deepEqual(r.tap, [true, true, true]);
  assert.deepEqual(r.crash, [1, false, true, true, false, false, true]);
  assert.deepEqual(r.slabs, [1, 1, 1, 1, 1, 1, 1]);
  assert.ok(r.more.every((v) => v.torches >= 4), JSON.stringify(r.more));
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
  for (let n = 0; n < 360; n++) {
    if (n % 60 === 0) lf.start([0, 1, 2, 3, 5, 6][n / 60]);
    const at = [[8.5, 6.5], [8.5, 6.5], [10.5, 5.5], [10.5, 6.5], [9.5, 3.5], [3.5, 7.5]][(n / 60) | 0];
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

/* Laterne, Wandlicht und Truhe zusammen: Vor der Truhe darf das Bild nicht weiss werden. */
async function glare() {
  const lf = window.__lf, out = {};
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  const c = document.createElement('canvas'); c.width = 160; c.height = 90;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (const q of ['hoch', 'mittel']) {
    lf.quality(q);
    LevelTools.EXAMPLES.forEach(function (e, i) {
      lf.start(i);
      const G = lf.game, it = G.items.find((o) => o.type === 'T');
      /* Aus der Richtung mit dem meisten Platz auf die Truhe schauen */
      let far = -1, ang = 0;
      for (let a = 0; a < 16; a++) {
        const r = a * Math.PI / 8; let d = 0;
        while (d < 1.3 && !G.isSolid(Math.floor(it.x - Math.cos(r) * (d + 0.25)), Math.floor(it.y - Math.sin(r) * (d + 0.25)))) d += 0.05;
        if (d > far + 0.01) { far = d; ang = r; }
      }
      out[q + ' ' + e.id] = [0, 1].map(function (light) {
        for (let n = 0; n < 40; n++) { G.oil = 100; lf.set({ px: it.x - Math.cos(ang) * far, py: it.y - Math.sin(ang) * far, ang: ang, third: false, light: light }); lf.step(0.05); }
        g.drawImage(document.getElementById('screen3d'), 0, 0, 160, 90);
        const d = g.getImageData(0, 0, 160, 90).data;
        let white = 0, sum = 0;
        for (let k = 0; k < d.length; k += 4) { const l = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]; sum += l; if (l > 225) white++; }
        return { white: white / (160 * 90), mean: sum / (160 * 90) };
      });
    });
  }
  return out;
}

test('vor der Truhe ist das Bild nicht überstrahlt, hell bleibt heller als normal', { skip }, async () => {
  const { errors, result } = await play(glare, ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  for (const k in result) {
    const [normal, hell] = result[k];
    assert.ok(normal.white < 0.1 && hell.white < 0.1, k + ': zu viel Weiss ' + JSON.stringify(result[k]));
    assert.ok(hell.mean > normal.mean + 4, k + ': hell nicht heller ' + JSON.stringify(result[k]));
  }
});

async function loading() {
  const lf = window.__lf, $ = (id) => document.getElementById(id), out = {};
  /* Die Bilder selbst auslösen: Im Testbrowser läuft die Zeit schneller als die Grafikkarte. */
  window.requestAnimationFrame = () => 0;
  const wait = () => { for (let i = 1; i <= 5; i++) lf.frame(i * 16); return $('loading').hidden; };
  lf.quality('mittel'); lf.start(0);
  out.first = !$('loading').hidden;
  out.done = wait();
  lf.start(0); out.again = !$('loading').hidden;
  lf.quality('niedrig'); lf.start(2); out.flat = !$('loading').hidden;
  return out;
}

test('Ladeanzeige nur beim ersten 3D-Start', { skip }, async () => {
  const { errors, result } = await play(loading, ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  assert.deepEqual(result, { first: true, done: true, again: false, flat: false });
});
