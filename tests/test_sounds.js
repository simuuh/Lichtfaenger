'use strict';
/* Geräusche als Daten: vollständig, brauchbare Werte, richtige Richtung. Den Klang selbst hört nur ein Mensch. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Sounds = require('../sounds.js');
const L = require('../levels.js');
const Critters = require('../critters.js');
const GameLogic = require('../logic.js');

test('jedes Geräusch aus der Logik gibt es', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'logic.js'), 'utf8');
  const names = [...src.matchAll(/emit\('sound', '([a-z0-9]+)'[,)]/gi)].map((m) => m[1]);
  assert.ok(names.length > 15);
  for (const n of names.concat('key', 'oil', 'star', 'bright', 'dim', 'note1', 'note2', 'note3', 'win', Object.keys(Critters.KINDS).map((k) => 'tier:' + k))) assert.ok(n === 'step' || Sounds.SOUNDS[n], n);
});

test('jedes Thema hat Schritte und Umgebung', () => {
  for (const o of [Sounds.STEPS, Sounds.AMBIENT]) assert.deepEqual(Object.keys(o).sort(), L.THEMES.slice().sort());
  for (const t of L.THEMES) for (const [k, pause] of Object.entries(Sounds.AMBIENT[t].calls)) { assert.ok(Sounds.SOUNDS[k], k); assert.ok(pause[0] >= 2 && pause[1] > pause[0], k); }
});

test('alle Stimmen haben brauchbare Werte', () => {
  const all = Object.entries(Sounds.SOUNDS).concat(Object.entries(Sounds.STEPS));
  for (const [name, voices] of all) for (const n of voices) {
    const text = name + ' ' + JSON.stringify(n);
    assert.ok(n.at >= 0 && n.d > 0.02 && n.at + n.d <= 3 && n.v > 0 && n.v <= 0.4, text);
    assert.ok(n.w === 'noise' ? n.lp || n.bp : n.f.length && ['sine', 'triangle', 'square', 'sawtooth'].includes(n.w), text);
    for (const f of [].concat(n.f || [], n.lp || [], n.bp || [])) assert.ok(f >= 40 && f <= 18000, text);
  }
});

test('Richtung und Entfernung', () => {
  const p = Sounds.place;
  assert.ok(p(0, 2, 1, 0, false).pan > 0.8, 'Blick nach Osten: Süden ist rechts');
  assert.ok(p(0, -2, 1, 0, false).pan < -0.8);
  assert.equal(p(3, 0, 1, 0, false).pan, 0);
  assert.ok(p(1, 0, 1, 0, false).vol > p(5, 0, 1, 0, false).vol && p(6, 0, 1, 0, false).vol > 0.2);
  assert.ok(p(3, 0, 1, 0, true).cut < p(-3, 0, 1, 0, false).cut, 'durch die Wand dumpfer als von hinten');
  assert.deepEqual(p(0, 0, 1, 0, false), { pan: 0, vol: 1, cut: 0 });
});

test('Schritte nur beim Laufen, nicht beim Drücken gegen die Wand', () => {
  const events = [], G = GameLogic.create((type, data, at) => events.push([type, data, at]));
  G.load(L.parse('##########\n#S.......#\n########E#\n##########'), 0);
  const steps = (sec) => { events.length = 0; for (let t = 0; t < sec; t += 1 / 30) G.update(1 / 30); return events.filter((e) => e[1] === 'step').length; };
  G.px = 1.5; G.py = 1.5; G.ang = 0;
  assert.equal(steps(1), 0);
  G.keys.up = true; const n = steps(2); assert.ok(n >= 2 && n <= 5, String(n));
  G.ang = -Math.PI / 2; steps(1); assert.equal(steps(2), 0);
});

test('ein Hüpfer ist beim Landen zu hören, mit Ort', () => {
  const events = [], G = GameLogic.create((type, data, at) => events.push([type, data, at]));
  G.load(L.parse('##########\n#S...2...#\n########E#\n##########'), 0);
  G.ang = Math.PI;
  for (let t = 0; t < 6; t += 1 / 30) G.update(1 / 30);
  const hops = events.filter((e) => e[1] === 'hop');
  assert.ok(hops.length >= 2 && hops.length <= 4); assert.equal(hops[0][2], G.ghosts[0]);
});
