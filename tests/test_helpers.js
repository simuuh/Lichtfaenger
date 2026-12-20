'use strict';
/* Freunde als Helfer: Begleiter wählen, Gitter, Spalt, Geheimwand. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const S = require('../sentences.js');
const GameLogic = require('../logic.js');

const DT = 1 / 30;
function start(rows) {
  const parsed = L.parse(rows.join('\n')), events = [];
  assert.deepEqual([parsed.errors, parsed.warnings], [[], []]);
  const G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed, 0);
  const run = (sec, each) => { for (let t = 0; t < sec; t += DT) { G.update(DT); if (each) each(); } };
  const befriend = (type) => { const g = G.ghosts.find((o) => o.type === type); g.prog = 1.1; run(9); assert.equal(g.friend, true); return g; };
  return { G, run, befriend, at: (x, y, a) => { G.px = x; G.py = y; G.ang = a || 0; }, said: (re) => events.some((e) => e[0] === 'say' && re.test(e[1].text)) };
}
const FENCE = ['###########', '#S.2.1.3E.#', '#.........#', '#####G#####', '####*M*####', '###########'];
const GAP = FENCE.map((r) => r.replace('G', 'P'));

test('der erste Freund kommt mit, der Knopf ruft den nächsten', () => {
  const g = start(FENCE), G = g.G;
  g.at(1.5, 1.5, Math.PI); G.nextHelper();
  assert.equal(G.helper, null);
  const a = g.befriend(1), b = g.befriend(3);
  assert.equal(G.helper, a);
  G.nextHelper(); assert.equal(G.helper, b);
  g.run(6); assert.ok(Math.hypot(b.x - G.px, b.y - G.py) < 2, 'er kommt zum Kind');
  G.nextHelper(); assert.equal(G.helper, a);
  G.talk(b); assert.equal(G.helper, b, 'Antippen wählt ihn auch');
});

test('Gitter: versperrt den Weg, aber nicht die Sicht', () => {
  const g = start(FENCE), G = g.G;
  g.at(5.5, 2.5, Math.PI / 2); G.keys.up = true; g.run(3);
  assert.ok(G.py < 3, 'das Kind bleibt davor');
  assert.equal(G.sees(5.5, 4.5), true);
  assert.equal(G.finds, 0);
  assert.ok(g.said(/springt nur ein Hüpfer.*Such einen/));
});

test('Hüpfer: holt alles hinter dem Gitter und kommt zurück', () => {
  const g = start(FENCE), G = g.G;
  g.at(1.5, 1.5);
  const shy = g.befriend(3), hop = g.befriend(2);
  g.at(5.5, 2.5, Math.PI / 2);
  G.choose(shy); g.run(15); assert.deepEqual([G.finds, G.stars], [0, 0], 'nur der Hüpfer hilft hier');
  assert.ok(g.said(/Ruf Hopsi/));
  G.choose(hop);
  let leap = 0, saved = null;
  g.run(40, () => { leap = Math.max(leap, hop.leap); if (!saved && hop.y > 4) saved = JSON.parse(JSON.stringify(G.save())); });
  assert.deepEqual([G.finds, G.stars, hop.job, hop.leap], [1, 2, null, 0]);
  assert.ok(leap > 0.4); assert.ok(hop.y < 3, 'wieder beim Kind');
  /* Mitten in der Hilfe gespeichert: Er steht danach beim Kind, nicht hinter dem Gitter. */
  const b = start(FENCE).G;
  assert.equal(b.restore(saved), true);
  const same = b.ghosts.find((o) => o.type === 2);
  assert.equal(b.helper, same); assert.ok(same.y < 3);
  for (let t = 0; t < 40; t += DT) b.update(DT);
  assert.deepEqual([b.finds, b.stars], [1, 2]);
});

test('Schüchterner: öffnet den Spalt von innen, Dagegenlaufen nützt nichts', () => {
  const g = start(GAP), G = g.G, s = G.slabs[0];
  g.at(5.5, 2.5, Math.PI / 2); G.keys.up = true; g.run(4);
  assert.deepEqual([s.gap, s.moving, G.isSolid(5, 3)], [true, false, true]);
  assert.ok(g.said(/passt nur ein Schüchterner/));
  G.keys.up = false;
  const shy = g.befriend(3); g.run(8);
  assert.deepEqual([s.open, G.isSolid(5, 3), shy.job], [1, false, null]);
  G.keys.up = true; g.run(4); assert.equal(G.finds, 1);
  const b = start(GAP).G; assert.equal(b.restore(JSON.parse(JSON.stringify(G.save()))), true); assert.equal(b.isSolid(5, 3), false);
});

test('Flüsterer: fliegt zur Geheimwand und bleibt davor, bis sie offen ist', () => {
  const g = start(FENCE.map((r) => r.replace('G', '%'))), G = g.G;
  g.at(1.5, 1.5); const w = g.befriend(1); g.run(6);
  assert.equal(w.hears, true); assert.deepEqual([Math.floor(w.x), Math.floor(w.y)], [5, 2]);
  assert.ok(g.said(/Hinter dieser Wand/));
  g.at(5.5, 2.5, Math.PI / 2); G.keys.up = true; g.run(3);
  assert.deepEqual([G.slabs[0].open, w.hears], [1, false]);
});

test('Prüfung: ohne den richtigen Geist gibt es eine Warnung, der Ausgang braucht einen anderen Weg', () => {
  const bad = (rows, re) => { const r = L.parse(rows.join('\n')); assert.match(r.errors.concat(r.warnings).join(' | '), re); return r; };
  assert.equal(bad(FENCE.map((r) => r.replace('2', '.')), /nur ein Hüpfer/).ok, true);
  assert.equal(bad(GAP.map((r) => r.replace('3', '.')), /nur ein Schüchterner/).ok, true);
  for (const c of 'GP') assert.equal(bad(['########', '#S23' + c + '.E#', '########', '########'], /anderen Weg/).ok, false);
  assert.equal(bad(['#########', '#S2.D.E.#', '#G#######', '#K#######', '#########'], /zählen nicht/).ok, false);
});

test('im Garten gibt es ein Gitter, in der Küche Gitter und Spalt', () => {
  const has = (id) => { const c = L.parse(L.EXAMPLES.find((e) => e.id === id).text).counts; return [c.G, c.P]; };
  assert.deepEqual([has('schlossgarten'), has('kueche')], [[1, 0], [1, 1]]);
});

test('Sätze: Gitter und Spalt verbinden Räume', () => {
  const r = S.compile('Raum A 5x4. Raum B 3x4 rechts von A. Raum C 5x3 unter A. Gitter von A nach B. Spalt von A nach C. Start in A. Ausgang in A. Ein Hüpfer in A. Ein Schüchterner in A. Stern in B. Kristall in C.');
  assert.deepEqual([r.ok, r.errors, r.warnings], [true, [], []]);
  assert.deepEqual([r.parsed.counts.G, r.parsed.counts.P], [1, 1]);
});
