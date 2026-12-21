'use strict';
/* Minka, die Katze: kommt zu ruhigen Kindern, lässt sich streicheln und führt zu Fundstücken. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');
const Critters = require('../critters.js');

const DT = 1 / 30;
function load(id) {
  const events = [], G = GameLogic.create((type, data, at) => events.push([type, data, at]));
  G.load(L.parse(L.EXAMPLES.find((e) => e.id === id).text), 1);
  /* Nur Minka zählt hier: Die Geister sollen das Kind nicht schubsen. */
  G.ghosts.length = 0;
  const run = (sec, until) => { for (let t = 0; t < sec; t += DT) { G.update(DT); if (until && until()) return true; } return false; };
  const cat = G.animals.find((a) => a.main);
  return { G, cat, run, events, said: (re) => events.some((e) => e[0] === 'say' && re.test(e[1].text)) };
}
const HOMES = L.EXAMPLES.map((e) => e.id).filter((id) => Critters.LIVES[L.parse(L.EXAMPLES.find((e) => e.id === id).text).theme].includes('katze'));
/* Drei Mal streicheln, mit Pause dazwischen */
const strokes = (g) => { for (let i = 0; i < 3; i++) { g.G.pet(g.cat); g.run(0.8); } };

test('genau eine Minka pro Level, wo Katzen leben, sonst keine', () => {
  assert.ok(HOMES.length >= 4);
  for (const e of L.EXAMPLES) assert.equal(load(e.id).G.animals.filter((a) => a.main).length, HOMES.includes(e.id) ? 1 : 0, e.id);
});

test('wer ruhig steht, bekommt in jedem Level Besuch und wird zu einem Fundstück geführt', () => {
  for (const id of HOMES) {
    const g = load(id), { G, cat } = g;
    /* Im Spiegelsaal liegt am Anfang alles hinter Türen. */
    G.map.forEach((r) => r.forEach((c, x) => { if (c === 'D' || c === 'X') r[x] = '.'; }));
    /* Die Katze läuft frei herum. Das Kind geht zu ihr hin und bleibt dann stehen. */
    G.px = Math.floor(cat.x) + 0.5; G.py = Math.floor(cat.y) + 0.5;
    assert.ok(g.run(30, () => cat.bond === 'nah'), id + ': kommt nicht');
    assert.ok(Math.hypot(cat.x - G.px, cat.y - G.py) <= 1.5, id);
    strokes(g);
    assert.equal(cat.bond, 'zeigt', id);
    assert.deepEqual(g.events.filter((e) => e[0] === 'pet').map((e) => e[1].name), ['Minka']);
    const it = cat.goal;
    assert.ok(it.find && !it.taken);
    /* Das Kind geht ihr nach. */
    const at = () => { const d = Math.hypot(cat.x - G.px, cat.y - G.py); if (d > 1) { G.px = Math.floor(cat.x) + 0.5; G.py = Math.floor(cat.y) + 0.5; } return cat.there || it.taken; };
    assert.ok(g.run(60, at), id + ': kommt nie an');
    /* Blumen blühen im Laternenlicht auf und sind dann schon unterwegs gefunden. */
    assert.ok(it.taken || Math.hypot(cat.x - it.x, cat.y - it.y) < 1.8, id + ': sitzt nicht beim Fundstück');
    it.taken = true; g.run(0.2); assert.equal(cat.bond, 'fremd');
  }
});

test('sie wartet, wenn das Kind stehen bleibt, und gibt irgendwann auf', () => {
  const g = load('bibliothek'), { G, cat } = g;
  G.px = Math.floor(cat.x) + 0.5; G.py = Math.floor(cat.y) + 0.5; g.run(30, () => cat.bond === 'nah'); strokes(g);
  const far = G.items.filter((i) => i.find).sort((a, b) => Math.hypot(b.x - G.px, b.y - G.py) - Math.hypot(a.x - G.px, a.y - G.py))[0];
  assert.ok(far); let most = 0;
  g.run(20, () => { most = Math.max(most, Math.hypot(cat.x - G.px, cat.y - G.py)); });
  if (!cat.there) assert.ok(cat.hold && most < 4.5, String(most));
  G.px = G.exitPos[0]; g.run(60); assert.notEqual(cat.bond, 'zeigt');
});

test('sie setzt sich vor das Kind, aber nicht dorthin, wo es sie verdeckt', () => {
  const G = GameLogic.create(() => {});
  G.load(L.parse(['Thema: bibliothek', '##############', '#S...........#', '#............#', '#............#', '#............#', '#...........E#', '##############'].join('\n')), 1);
  const cat = G.animals.find((a) => a.main);
  for (let i = 0; i < 4; i++) {
    G.px = 6.5; G.py = 3.5; G.ang = i * Math.PI / 2;
    for (let t = 0; t < 30 && cat.bond !== 'nah'; t += DT) G.update(DT);
    for (let t = 0; t < 2; t += DT) G.update(DT);
    const dx = cat.x - G.px, dy = cat.y - G.py;
    assert.equal(cat.bond, 'nah');
    assert.ok(dx * G.dirX + dy * G.dirY > 0.6, 'vor dem Kind'); assert.ok(Math.abs(dy * G.dirX - dx * G.dirY) > 0.3, 'zur Seite');
    G.px = 1.5; G.py = 1.5; for (let t = 0; t < 6; t += DT) { G.px = 1.5 + 0.01 * (Math.round(t / DT) % 2); G.update(DT); }
  }
});

test('Bewegung und helles Licht: dann kommt sie nicht', () => {
  for (const bright of [true, false]) {
    const g = load('kueche'), { G, cat } = g, x = Math.floor(cat.x) + 0.5, y = Math.floor(cat.y) + 0.5;
    G.lightLvl = bright ? 1 : 0;
    let n = 0, came = false;
    g.run(25, () => { G.px = x + (bright ? 0 : 0.02 * (n++ % 2)); G.py = y; came = came || cat.bond !== 'fremd'; });
    assert.equal(came, false, bright ? 'hell' : 'bewegt');
  }
});

test('ohne Fundstück in Reichweite schläft sie beim Kind ein, von weitem lässt sie sich nicht streicheln', () => {
  const g = load('spiegelsaal'), { G, cat } = g;
  G.items.forEach((i) => { i.taken = true; });
  G.px = Math.floor(cat.x) + 0.5; G.py = Math.floor(cat.y) + 0.5; g.run(30, () => cat.bond === 'nah');
  const [x, y] = [G.px, G.py];
  strokes(g); assert.equal(cat.bond, 'schlaeft'); g.run(2); assert.ok(cat.curl > 0.9);
  G.px = G.exitPos[0]; G.py = G.exitPos[1]; g.run(0.2); assert.equal(cat.bond, 'fremd');
  G.pet(cat); assert.equal(cat.pets, 0); assert.ok(g.said(/Bleib ruhig stehen/));
  assert.ok(x && y);
});

test('sie führt nie zu etwas hinter Tür, Geheimwand, Gitter oder Spalt', () => {
  for (const wall of ['D', '%', 'G', 'P']) {
    const G = GameLogic.create(() => {}), rows = ['Thema: bibliothek', '##############', '#S...........#', '#............#', '#............#', '#...........E#', '#####' + wall + '########', '#####M########', '##############'];
    G.load(L.parse(rows.join('\n')), 1);
    const cat = G.animals.find((a) => a.main);
    assert.ok(cat, wall);
    G.px = Math.floor(cat.x) + 0.5; G.py = Math.floor(cat.y) + 0.5;
    for (let t = 0; t < 30 && cat.bond !== 'nah'; t += DT) G.update(DT);
    for (let i = 0; i < 3; i++) { G.pet(cat); for (let t = 0; t < 0.8; t += DT) G.update(DT); }
    assert.equal(cat.bond, 'schlaeft', wall);
  }
});
