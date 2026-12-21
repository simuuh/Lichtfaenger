'use strict';
/* Lichträtsel, Schubs, Antippen von Tieren, Spielstand mitten im Level und Schlossfest. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');
const Progress = require('../progress.js');

const DT = 1 / 60;
function start(parsed, i) {
  assert.deepEqual(parsed.errors, []);
  const events = [], G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed, 1, i);
  return { G, events, run: (sec) => { for (let t = 0; t < sec; t += DT) G.update(DT); } };
}
const lvl = (...rows) => L.parse(rows.join('\n'));
const example = (id) => { const i = L.EXAMPLES.findIndex((e) => e.id === id); return start(L.parse(L.EXAMPLES[i].text), i); };
const stand = (G, o, dx, dy) => { G.px = o.x + 0.5 + dx; G.py = o.y + 0.5 + dy; G.ang = Math.atan2(-dy, -dx); };
const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const beside = (G, o) => { const d = SIDES.find((s) => !G.isSolid(o.x + s[0], o.y + s[1])); stand(G, o, d[0], d[1]); };
const fail = (r, re) => { assert.ok(r.errors.length > 0); assert.match(r.errors.join(' '), re); };

test('Prüfung: Lichttor braucht ein Rätsel, der Strahl muss treffen, alle Teile sind erreichbar', () => {
  fail(lvl('######', '#S.XE#', '#..###', '######'), /geht nie auf/);
  fail(lvl('#######', '#S.4XE#', '#...###', '#######'), /zu dritt/);
  fail(lvl('########', '#S.Q.XE#', '#...####', '########'), /genau eine Mondlampe/);
  fail(lvl('########', '#S.Q.XE#', '#....###', '#.Z..###', '########'), /kann den Lichtkristall/);
  fail(lvl('#########', '#S.4.XE5#', '#...###6#', '#########'), /Nicht alle Teile/);
  fail(lvl('########', '#S.4#E.#', '#..5#..#', '#..6#X##', '########'), /eingemauert/);
  const ok = lvl('########', '#S...XE#', '#Q..R###', '#...Z###', '########');
  assert.deepEqual([ok.errors, ok.light], [[], { dir: 0, turns: { '4,2': 1 } }]);
});

test('ohne gelöstes Rätsel kommt man in beiden Levels nicht zum Ausgang', () => {
  for (const id of ['spiegelsaal', 'kristallhoehle']) {
    const p = L.parse(L.EXAMPLES.find((e) => e.id === id).text);
    const shut = L.parse(p.rows.join('\n').replace(/X/g, '#').replace(/[QRZ456]/g, '.'));
    assert.match(shut.errors.join(), /Ausgang.*eingemauert/, id);
  }
});

test('Spiegelsaal: Lampe anleuchten, Spiegel drehen, Kristall leuchtet, Tor geht auf', () => {
  const { G, run, events } = example('spiegelsaal'), l = G.light;
  assert.ok(l.mirrors.length === 2 && l.mirrors.every((m) => m.dir !== m.goal));
  assert.equal(G.isSolid(l.gates[0].x, l.gates[0].y), true);
  run(2); assert.deepEqual([l.lamp.on, l.beams.length], [false, 0]);
  beside(G, l.lamp); run(2); assert.equal(l.lamp.on, true); assert.ok(l.beams.length >= 1);
  for (const m of l.mirrors) for (let n = 0; n < 4 && m.dir !== m.goal; n++) {
    const was = m.dir; beside(G, m); G.keys.up = true; run(0.6); G.keys.up = false; run(0.5);
    assert.equal(m.dir, (was + 1) % 4, 'einmal dagegenlaufen dreht einmal');
  }
  run(2);
  assert.deepEqual([l.crystal.on, l.solved, G.isSolid(l.gates[0].x, l.gates[0].y)], [true, true, false]);
  assert.ok(events.some((e) => e[0] === 'sound' && e[1] === 'gate'));
});

test('Klangkristalle: falsche Reihenfolge löscht, richtige öffnet', () => {
  const { G, run } = example('kristallhoehle'), l = G.light, on = () => l.chimes.map((o) => o.on);
  const shine = (i) => { beside(G, l.chimes[i]); run(1.2); G.ang += Math.PI; run(0.3); };
  shine(2); assert.deepEqual(on(), [false, false, false]);
  shine(0); assert.deepEqual(on(), [true, false, false]);
  shine(2); assert.deepEqual(on(), [false, false, false]);
  shine(0); shine(1); assert.equal(l.solved, false);
  shine(2); assert.equal(l.solved, true);
});

test('wer nicht weiterkommt, bekommt einen Tipp, und Funki dreht den Spiegel', () => {
  const { G, run, events } = example('spiegelsaal'), l = G.light;
  beside(G, l.lamp); run(2); G.ang += Math.PI;
  for (let t = 0; t < 240 && !l.solved; t += 1) run(1);
  assert.ok(events.some((e) => e[0] === 'say' && /goldene Pfeil/.test(e[1].text)));
  assert.ok(l.mirrors.every((m) => m.dir === m.goal)); assert.equal(l.solved, true);
});

test('der Schubs vom Hüpfer gleitet, ohne Sprung und nie in eine Wand', () => {
  const { G, events } = start(lvl('#########', '#S......#', '#...2...#', '#.......#', '#......E#', '#########'));
  const h = G.ghosts[0]; let jump = 0, way = 0;
  h.state = 'neugierig'; G.px = h.x - 0.6; G.py = h.y; G.ang = Math.PI;
  for (let n = 0; n < 40; n++) { const x = G.px, y = G.py; G.update(DT); const m = Math.hypot(G.px - x, G.py - y); jump = Math.max(jump, m); way += m; }
  assert.ok(events.some((e) => e[1] === 'boing'));
  assert.ok(jump < 0.12, 'Sprung ' + jump); assert.ok(way > 0.7, 'Weg ' + way);
  assert.equal(G.isSolid(Math.floor(G.px), Math.floor(G.py)), false);
});

test('am Start sieht man in jedem Level die Figur', () => {
  for (const e of L.EXAMPLES) assert.ok(start(L.parse(e.text)).G.camBack > 1.5, e.id);
});

test('Tiere antippen: Laut und Meldung, die Ente läuft weg, die Katze bleibt', () => {
  const garden = example('schlossgarten'), duck = garden.G.animals.find((a) => a.kind === 'ente'), seen = garden.events;
  garden.G.pet(duck); assert.ok(seen.some((e) => e[1] === 'tier:ente') && seen.some((e) => e[0] === 'say' && /Quak/.test(e[1].text)));
  const n = seen.length; garden.G.pet(duck); assert.equal(seen.length, n, 'nicht doppelt');
  garden.run(0.2); assert.ok(duck.h > 0);
  const lib = example('bibliothek'), cat = lib.G.animals.find((a) => a.kind === 'katze' && !a.main); cat.path = [[1, 1]];
  lib.G.pet(cat); assert.deepEqual(cat.path, []);
});

test('Spielstand: sichern und wiederherstellen in jedem Level', () => {
  L.EXAMPLES.forEach((e, i) => {
    const a = start(L.parse(e.text), i), G = a.G;
    const take = (o) => { G.px = o.x; G.py = o.y; G.update(DT); };
    take(G.items.find((o) => o.type === '*'));
    const key = G.items.find((o) => o.type === 'K'); if (key) take(key);
    const g = G.ghosts[0]; g.prog = 1.1; G.update(DT);
    const door = G.map.flatMap((r, y) => r.map((c, x) => (c === 'D' ? [x, y] : 0))).filter(Boolean)[0];
    if (door) { const s = SIDES.find((d) => !G.isSolid(door[0] + d[0], door[1] + d[1])); G.px = door[0] + 0.5 + s[0]; G.py = door[1] + 0.5 + s[1]; G.update(DT); assert.equal(G.map[door[1]][door[0]], '.', e.id); }
    if (G.light && G.light.mirrors.length) { G.light.lamp.on = true; G.light.mirrors[0].dir = 2; }
    const saved = JSON.parse(JSON.stringify(G.save())), b = start(L.parse(e.text), i).G;
    assert.equal(b.restore(saved), true, e.id);
    for (const k of ['px', 'py', 'stars', 'friends', 'keyCount', 'oil', 'finds', 'chests']) assert.equal(b[k], G[k], e.id + ' ' + k);
    assert.deepEqual([b.map, b.got], [G.map, G.got]);
    assert.deepEqual(JSON.parse(JSON.stringify(b.save())), saved, e.id);
    b.update(DT);
  });
});

test('kaputter oder fremder Spielstand: das Level beginnt einfach von vorn', () => {
  const { G } = example('keller'), good = G.save(), at = [G.px, G.py];
  for (const bad of [null, {}, { rows: 'x' }, Object.assign({}, good, { at: [1, null, 2] }), Object.assign({}, good, { items: [1] }), Object.assign({}, good, { doors: [[1, 1]] }), Object.assign({}, good, { ghosts: [['a', 1], 0, 0] })]) assert.equal(G.restore(bad), false);
  assert.deepEqual([G.px, G.py, G.stars], [at[0], at[1], 0]);
});

test('Fortschritt: einzelne Funde aus mehreren Besuchen zählen zusammen, alte Zahlen bleiben', () => {
  const total = { friends: 3, stars: 2, chests: 1, finds: 3 };
  const e = Progress.merge({ done: true, stars: 1, friends: 1, got: ['s:0', 'g:Wisper'] }, { stars: 1, friends: 1, got: ['s:1', 'g:Wisper'] });
  assert.deepEqual([e.stars, e.friends, e.got.slice().sort()], [2, 1, ['g:Wisper', 's:0', 's:1']]);
  assert.deepEqual(Progress.lacking(e, total), { friends: 2, stars: 0, chests: 1, finds: 3 });
  assert.equal(Progress.merge({ friends: 3 }, { friends: 1, got: ['g:Mimo'] }).friends, 3);
});

test('Schlossfest: nur bekannte Geister tanzen, der Leuchter brennt erst in der Mitte', () => {
  const p = L.parse(L.FEAST.text), { G, run, events } = start(p);
  assert.equal(G.ghosts.length, GameLogic.FRIENDS.length);
  assert.deepEqual(G.ghosts.map((g) => g.name).sort(), GameLogic.FRIENDS.map((f) => f.name).sort());
  const two = GameLogic.FRIENDS.slice(0, 2).map((f) => f.name);
  G.startFeast(two, L.FEAST.middle);
  run(10); assert.deepEqual([G.ghosts.length, G.feast.light], [2, 0]);
  const exit = () => { G.px = G.exitPos[0] - 1; G.py = G.exitPos[1]; run(0.1); return events.some((e) => e[0] === 'win'); };
  assert.equal(exit(), false);
  G.px = G.feast.x; G.py = G.feast.y;
  for (let t = 0; t < 12; t += DT) { G.update(DT); for (const g of G.ghosts) assert.equal(G.isSolid(Math.floor(g.x), Math.floor(g.y)), false); }
  assert.equal(G.feast.light, 1); assert.ok(G.funki.h > 1.5); assert.ok(events.some((e) => e[0] === 'feast'));
  assert.equal(exit(), true);
});
