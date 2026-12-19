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
  lf.start(1); out.library3d = lf.is3d();
  return out;
}

test('Keller in 3D, Umschalten, andere Themen in 2D', { skip }, async () => {
  const { errors, result: r } = await play(scenario, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
  assert.deepEqual(errors, []);
  for (const q of ['hoch', 'mittel']) {
    assert.equal(r[q].is3d, true, q);
    assert.equal(r[q].hidden2d, true, q);
    assert.ok(r[q].colors > 300, q + ': Bild fast leer, Farben: ' + r[q].colors);
  }
  assert.deepEqual([r.secret, r.low, r.back, r.sameState, r.library3d], [true, false, true, true, false]);
  assert.ok(r.info[1].geometries <= r.info[0].geometries + 5, 'Speicher wächst: ' + JSON.stringify(r.info));
});
