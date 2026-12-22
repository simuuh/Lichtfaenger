'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Progress = require('../progress.js');
const L = require('../levels.js');

const total = { friends: 3, stars: 2, chests: 1, finds: 3 };
const full = Object.assign({ done: true }, total);
const list = (...entries) => entries.map((entry) => ({ entry, total }));

test('zählt, was es in einem Level gibt', () => {
  for (const e of L.EXAMPLES) {
    const t = Progress.totals(L.parse(e.text));
    assert.deepEqual([t.friends, t.chests, t.finds], [e.id === 'riesengarten' ? 9 : 3, 1, 3], e.id);
    assert.ok(t.stars >= 1, e.id);
  }
});

test('behält immer den besten Wert, auch bei kaputtem Speicher', () => {
  assert.deepEqual(Progress.merge({ done: true, friends: 3, stars: 0 }, { friends: 1, stars: 2, finds: 1 }), { done: true, friends: 3, stars: 2, chests: 0, finds: 1 });
  assert.deepEqual(Progress.merge({ done: 'ja', friends: -4, stars: 'x', finds: NaN }, null), { done: false, friends: 0, stars: 0, chests: 0, finds: 0 });
});

test('Zustand: neu, angefangen, geschafft, alles gefunden', () => {
  assert.deepEqual(Progress.state(undefined, total), { id: 'neu', missing: 9 });
  assert.equal(Progress.state({ stars: 1 }, total).id, 'angefangen');
  assert.deepEqual(Progress.state({ done: true, friends: 3, stars: 2 }, total), { id: 'geschafft', missing: 4 });
  assert.equal(Progress.state(full, total).id, 'alles');
  assert.equal(Progress.state(Object.assign({}, full, { done: false }), total).id, 'angefangen');
});

test('«Weiterspielen» führt zum richtigen Level', () => {
  const done = { done: true };
  assert.deepEqual(Progress.next(list(null, null)), { index: 0, why: 'start' });
  assert.deepEqual(Progress.next(list(done, null, null)), { index: 1, why: 'weiter' });
  assert.deepEqual(Progress.next(list({ stars: 1 }, done)), { index: 0, why: 'weiter' });
  assert.deepEqual(Progress.next(list(full, done, done)), { index: 1, why: 'suchen' });
  assert.deepEqual(Progress.next(list(full, full)), { index: 0, why: 'fertig' });
});

test('jedes Beispiel hat für sein Bild einen Standort auf freiem Boden', () => {
  for (const e of L.EXAMPLES) {
    const row = L.parse(e.text).rows[Math.floor(e.photo[1])];
    assert.ok(!'#BD%E'.includes(row[Math.floor(e.photo[0])]), e.id);
  }
});
