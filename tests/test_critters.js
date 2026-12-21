'use strict';
/* Tiere: drinnen andere als draussen, immer auf freiem Boden, ohne Einfluss auf das Spiel. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');
const Critters = require('../critters.js');

function load(i) {
  const G = GameLogic.create(() => {});
  G.load(L.parse(L.EXAMPLES[i].text), 1);
  return G;
}

test('drinnen und draussen leben verschiedene Tiere', () => {
  const outside = new Set(['schmetterling', ...Critters.LIVES.schlossgarten]);
  for (const t of L.THEMES) {
    assert.ok(Critters.LIVES[t].length >= 4, t);
    for (const k of Critters.LIVES[t]) { assert.ok(Critters.KINDS[k], k); if (t !== 'schlossgarten') assert.ok(!outside.has(k), k); }
  }
  L.EXAMPLES.forEach((ex, i) => {
    const G = load(i), garden = /Thema: schlossgarten/.test(ex.text);
    assert.ok(G.animals.length >= 4 && G.animals.length <= 13, ex.id + ': ' + G.animals.length);
    for (const a of G.animals) assert.equal(outside.has(a.kind), garden, ex.id + ': ' + a.kind);
  });
});

test('Tiere laufen nie durch Wände, auch wenn das Kind sie stört', () => {
  L.EXAMPLES.forEach((ex, i) => {
    const G = load(i), from = G.animals.map((a) => [a.x, a.y]);
    let walked = 0;
    for (let n = 0; n < 60 * 60; n++) {
      /* Alle drei Sekunden steht das Kind neben einem anderen Tier. */
      if (n % 180 === 0) { const a = G.animals[(n / 180) % G.animals.length]; G.px = Math.floor(a.x) + 0.5; G.py = Math.floor(a.y) + 0.5; }
      G.update(1 / 60);
      for (const a of G.animals) {
        assert.ok(Number.isFinite(a.x + a.y + a.h + a.dir), a.kind);
        assert.equal(G.isSolid(Math.floor(a.x), Math.floor(a.y)), false, ex.id + ': ' + a.kind + ' steckt in der Wand');
        assert.ok(a.h >= 0 && a.h < 1.5, a.kind + ' Höhe ' + a.h);
        if (a.moving) walked++;
      }
    }
    assert.ok(walked > 1000 && G.animals.some((a, k) => Math.hypot(a.x - from[k][0], a.y - from[k][1]) > 1), ex.id + ': nichts bewegt sich');
  });
});

test('scheue Tiere weichen aus, der Igel rollt sich ein', () => {
  const G = load(4);
  const near = (kind, sec) => {
    const a = G.animals.find((o) => o.kind === kind);
    G.px = a.x - 0.9; G.py = a.y; for (let i = 0; i < sec * 60; i++) G.update(1 / 60);
    return { a, d: Math.hypot(a.x - G.px, a.y - G.py) };
  };
  assert.ok(near('eichhoernchen', 1.5).d > 1.5);
  const igel = near('igel', 1.5);
  assert.ok(igel.a.curl > 0.9); assert.ok(igel.d < 1.2);
});

test('Funki: sitzt auf dem Kopf, schläft ein und wacht beim Laufen auf', () => {
  const G = GameLogic.create(() => {}), run = (sec) => { for (let i = 0; i < sec * 60; i++) G.update(1 / 60); };
  G.load(L.parse('########\n#S.....#\n#.....E#\n########'));
  run(3); assert.equal(G.funki.mood, 'bei');
  run(4); assert.equal(G.funki.mood, 'kopf');
  assert.ok(Math.hypot(G.funki.x - G.px, G.funki.y - G.py) < 0.05);
  run(7); assert.equal(G.funki.mood, 'schlaeft');
  G.keys.up = true; run(0.5); assert.equal(G.funki.mood, 'bei');
  G.keys.up = false; G.third = false; run(7);
  assert.ok(Math.hypot(G.funki.x - G.px, G.funki.y - G.py) > 0.3, 'in der Ego-Sicht sitzt er auf der Laterne');
});

test('Funki: hilft lieber, als zu schlafen', () => {
  const G = load(1);
  let woke = false;
  for (let i = 0; i < 40 * 60; i++) { G.update(1 / 60); if (i > 24 * 60 && G.funki.mood === 'bei') woke = true; }
  assert.equal(woke, true);
});

test('Funki: jagt Schmetterlinge und erschrickt vor Tieren', () => {
  const G = load(4), moods = new Set(), put = (kind, dx) => { const a = G.animals.find((o) => o.kind === kind); a.x = a.cx = G.funki.x + dx; a.y = a.cy = G.funki.y; a.path = []; a.wait = 9; };
  G.animals.forEach((a) => { a.x = a.cx = 13.5; a.y = a.cy = 7.5; a.path = []; a.wait = 99; });
  G.px = 5.5; G.py = 2.5;
  const run = (sec) => { for (let i = 0; i < sec * 60; i++) { G.ang += 0.001; G.update(1 / 60); moods.add(G.funki.mood); } };
  run(3.2); assert.deepEqual([...moods], ['bei']);
  put('ente', 0.3); run(0.2); assert.ok(moods.has('schreck'));
  G.animals.find((o) => o.kind === 'ente').cx = 13.5; run(1.5);
  put('schmetterling', 0.8); run(0.2); assert.ok(moods.has('jagt'));
  run(6); assert.equal(G.funki.mood, 'bei');
});

test('winziges Level ohne Platz für Tiere', () => {
  const G = GameLogic.create(() => {});
  G.load(L.parse('#####\n#S.E#\n#####\n#####'));
  assert.deepEqual(G.animals, []);
  G.update(0.1);
});

test('Tiere gehen nicht übereinander denselben Weg und ruhen nie auf demselben Feld', () => {
  const layer = (a) => { const K = Critters.KINDS[a.kind]; return K.hangs ? null : K.air ? 'luft' : 'boden'; };
  L.EXAMPLES.forEach((ex, i) => {
    const G = load(i), run = new Map();
    for (let n = 0; n < 120 * 60; n++) {
      /* Das Kind scheucht sie auf: Auf der Flucht nahmen früher alle denselben Weg. */
      if (n % 180 === 0) { const a = G.animals[(n / 180) % G.animals.length]; G.px = Math.floor(a.x) + 0.5; G.py = Math.floor(a.y) + 0.5; }
      G.update(1 / 60);
      /* Sich kurz zu kreuzen ist in Ordnung, zusammen in dieselbe Richtung gehen oder zusammen sitzen nicht. */
      G.animals.forEach((a, p) => G.animals.slice(0, p).forEach((b, q) => {
        if (!layer(a) || layer(a) !== layer(b)) return;
        const key = p + ':' + q, together = a.path.length && b.path.length ? Math.cos(a.dir - b.dir) > 0.5 : !a.path.length && !b.path.length,
          close = together && Math.hypot(a.cx - b.cx, a.cy - b.cy) < 0.3;
        run.set(key, close ? (run.get(key) || 0) + 1 : 0);
        assert.ok(run.get(key) < 30, ex.id + ': ' + a.kind + ' und ' + b.kind + ' eine halbe Sekunde lang übereinander');
      }));
    }
  });
});
