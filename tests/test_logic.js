'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');

function start(...rows) {
  const parsed = L.parse(rows.join('\n'));
  assert.deepEqual(parsed.errors, []);
  const events = [];
  const G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed);
  return { G, events, has: (t) => events.some((e) => e[0] === t), run: (sec) => { for (let i = 0; i < sec * 60; i++) G.update(1 / 60); } };
}
const put = (G, x, y, ang) => { G.px = x + 0.5; G.py = y + 0.5; if (ang !== undefined) G.ang = ang; };
const lightSecret = (g) => {
  const s = g.G.secret;
  /* Vom Feld direkt vor dem Stein aus anleuchten. */
  put(g.G, Math.floor(s.fx), Math.floor(s.fy), Math.atan2(s.y + 0.5 - Math.floor(s.fy) - 0.5, s.x + 0.5 - Math.floor(s.fx) - 0.5));
  g.run(4);
};

/* Links eine Sackgasse. Wer dort den einzigen Schlüssel braucht, kam früher nicht mehr weiter. */
const TRAP = ['#############', '#.DSK.D.KDKE#', '#.#...#..####', '#############'];

test('Schlüssel öffnet die Tür und wird verbraucht', () => {
  const g = start(...TRAP);
  put(g.G, 4, 1); g.run(0.1);
  assert.equal(g.G.keyCount, 1);
  put(g.G, 5, 1); g.run(0.1);
  assert.equal(g.G.map[1][6], '.');
  assert.equal(g.G.keyCount, 0);
});

test('kein Geheimstein, solange ein Schlüssel erreichbar ist', () => {
  const g = start(...TRAP);
  put(g.G, 3, 2); put(g.G, 3, 1); g.run(0.02);
  g.G.items.forEach((it) => { it.y += it.x < 5 ? 1 : 0; });
  g.run(0.1);
  assert.equal(g.G.secret, null);
  assert.equal(g.G.map[1][2], 'D');
});

test('Sackgasse: Geheimstein erscheint und öffnet beim Anleuchten die Tür', () => {
  const g = start(...TRAP);
  put(g.G, 4, 1); g.run(0.1);
  put(g.G, 3, 1); g.run(0.1);
  assert.equal(g.G.map[1][2], '.', 'Schlüssel an der Sackgasse verbraucht');
  put(g.G, 5, 1); g.run(0.1);
  assert.ok(g.G.secret);
  assert.equal(g.G.map[1][6], 'D');
  lightSecret(g);
  assert.equal(g.G.map[1][6], '.');
  assert.equal(g.G.secret, null);
});

test('Geheimstein geht auch mit leerer Laterne', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  g.G.setLight(1);
  put(g.G, 4, 2); g.run(45);
  assert.equal(g.G.oil, 0);
  put(g.G, 5, 1); g.run(0.1);
  assert.ok(g.G.secret);
  lightSecret(g);
  assert.equal(g.G.map[1][6], '.');
});

test('normales Licht kostet kein Öl, helles schon, und leer geht es normal weiter', () => {
  const g = start('#######', '#S....#', '#....E#', '#######'), G = g.G;
  g.run(60);
  assert.deepEqual([G.lightLvl, G.oil], [0, G.OIL_MAX]);
  const normal = G.lamp.r;
  G.setLight(1); g.run(1);
  assert.ok(G.oil < G.OIL_MAX && G.lamp.r > normal);
  g.run(60);
  assert.deepEqual([G.lightLvl, G.oil, G.lamp.r], [0, 0, normal]);
  g.events.length = 0;
  G.setLight(1);
  assert.equal(G.lightLvl, 0);
  assert.ok(g.has('say'), 'Funki erklärt, warum es nicht heller wird');
});

test('eine Öl-Flasche macht das helle Licht wieder möglich', () => {
  const g = start('#######', '#S..O.#', '#....E#', '#######'), G = g.G;
  G.setLight(1); g.run(45);
  assert.equal(G.oil, 0);
  put(G, 4, 1); g.run(0.1);
  assert.equal(G.oil, 50);
  G.setLight(1);
  assert.equal(G.lightLvl, 1);
});

const HIDDEN = ['########', '#S..%.*#', '#...####', '#E..####', '########'];
test('Geheimwand: dagegenlaufen öffnet sie, vorher ist sie eine Wand', () => {
  const g = start(...HIDDEN), G = g.G, s = G.slabs[0];
  assert.deepEqual([G.slabs.length, s.look, G.isSolid(4, 1)], [1, '#', true]);
  put(G, 3, 1, 0); g.run(3);
  assert.equal(s.moving, false, 'nur davorstehen öffnet nichts');
  assert.ok(g.events.some((e) => e[0] === 'say' && /dagegen/.test(e[1].text)), 'Funki gibt einen Hinweis');
  G.keys.up = true; g.run(1);
  assert.equal(s.moving, true);
  assert.equal(G.isSolid(4, 1), true, 'zu, solange sie sich bewegt');
  g.run(4);
  assert.equal(G.isSolid(4, 1), false);
  assert.equal(G.stars, 1);
});

test('Geheimwand neben einem Regal sieht aus wie ein Regal', () => {
  const g = start('#######', '#S.B..#', '#..%..#', '#E.B..#', '#######');
  assert.equal(g.G.slabs[0].look, 'B');
});

test('liegt der Ausgang hinter einer Geheimwand, führt Funki dorthin', () => {
  const g = start('###########', '#S........#', '#.........#', '########%##', '#E........#', '###########');
  g.run(30);
  assert.ok(g.events.some((e) => e[0] === 'say' && /Luftzug/.test(e[1].text)));
});

test('wegschauen öffnet nichts', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  put(g.G, 5, 1); g.run(0.02);
  const s = g.G.secret;
  g.G.ang = Math.atan2(s.fy - g.G.py, s.fx - g.G.px) + Math.PI;
  g.run(4);
  assert.equal(g.G.map[1][6], 'D');
});

test('Ausgang meldet den Sieg', () => {
  const g = start('#####', '#S.E#', '#...#', '#####');
  put(g.G, 2, 1); g.run(0.02);
  assert.ok(g.has('win'));
});

test('alle Beispiele: an jeder Tür ohne Schlüssel geht es weiter', () => {
  for (const e of L.EXAMPLES) {
    const g = start(...e.text.split('\n'));
    g.G.items.forEach((it) => { it.taken = true; });
    for (let y = 0; y < g.G.MH; y++) for (let x = 0; x < g.G.MW; x++) {
      if (g.G.map[y][x] !== 'D') continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map((d) => [x + d[0], y + d[1]]).find((c) => !g.G.isSolid(c[0], c[1]));
      put(g.G, n[0], n[1]); g.run(0.02);
      assert.ok(g.G.secret, e.id);
      lightSecret(g);
      assert.equal(g.G.map[y][x], '.', e.id + ' Tür ' + x + ',' + y);
    }
  }
});

test('zwei probierte Türen öffnen sich zusammen', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  put(g.G, 5, 1); g.run(0.02);
  put(g.G, 3, 1); g.run(0.02);
  lightSecret(g);
  assert.deepEqual([g.G.map[1][2], g.G.map[1][6]], ['.', '.']);
});

test('die Kamera startet nie in einer Wand', () => {
  for (const e of L.EXAMPLES) {
    const { G } = start(...e.text.split('\n'));
    assert.equal(G.isSolid(Math.floor(G.px - G.dirX * G.camBack), Math.floor(G.py - G.dirY * G.camBack)), false, e.id);
  }
});

test('Funki steckt nie in einer Wand und bleibt beim Kind in Sicht', () => {
  for (const e of L.EXAMPLES) for (const third of [true, false]) {
    const { G } = start(...e.text.split('\n')), label = e.id + (third ? ' Schulterblick' : ' Ego');
    G.third = third; G.keys.up = true;
    let bad = 0, hidden = 0, n = 0;
    const solid = (x, y) => G.isSolid(Math.floor(x), Math.floor(y));
    for (let i = 0; i < 6000; i++) {
      /* Läuft im Zickzack an Wänden und Türen entlang, 100 Sekunden lang. */
      G.ang += Math.sin(i / 47) * 0.05 + 0.006;
      G.update(1 / 60);
      const f = G.funki; n++;
      for (const d of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) if (solid(f.x + d[0], f.y + d[1])) { bad++; break; }
      for (let k = 1; k < 20; k++) if (solid(G.px + (f.x - G.px) * k / 20, G.py + (f.y - G.py) * k / 20)) { hidden++; break; }
    }
    assert.deepEqual([bad, hidden], [0, 0], label + ' von ' + n);
  }
});
