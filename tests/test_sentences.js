'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sentences.js');

const BASE = 'Raum A 6x5. Raum B 6x5 rechts von A.\nGang von A nach B.\nStart in A. Ausgang in B.\n';
const count = (r, c) => r.parsed.counts[c];
const hasError = (r, re) => { assert.equal(r.ok, false); assert.ok(r.errors.some((e) => re.test(e)), r.errors.join(' | ')); };

test('alle Beispiele sind lösbar und ohne Warnung', () => {
  for (const e of S.EXAMPLES) {
    const r = S.compile(e.text);
    assert.deepEqual([r.ok, r.errors, r.warnings], [true, [], []], e.title);
  }
});

test('Beispiel aus CLAUDE.md mit Turm', () => {
  const r = S.compile(`Raum Eingang 6x5.
Raum Bibliothek 8x6 rechts von Eingang.
Raum Turm 5x5 unter Bibliothek.
Gang von Eingang nach Bibliothek.
Tür von Bibliothek nach Turm.
Start in Eingang. Ausgang in Turm.
In Bibliothek: Schlüssel, 2 Regale, ein Flüsterer.`);
  assert.deepEqual([r.ok, r.errors, r.warnings], [true, [], []]);
  assert.deepEqual([count(r, 'K'), count(r, 'D'), count(r, '1')], [1, 1, 1]);
});

test('Truhen in Sätzen', () => {
  const r = S.compile('Raum A 6x5. Start in A. Ausgang in A. In A: eine Schatztruhe, 2 Truhen.');
  assert.deepEqual([r.ok, r.warnings, r.parsed.counts.T], [true, [], 3]);
});

test('Fundstücke in Sätzen', () => {
  const r = S.compile(BASE + 'In B: 2 Kristalle, eine Leuchtblume, ein Falter und ein Schmetterling.');
  assert.deepEqual([r.ok, r.warnings, ['M', 'L', 'F'].map((c) => count(r, c))], [true, [], [2, 1, 2]]);
});

test('Geheimgang wird zur Geheimwand', () => {
  const r = S.compile('Raum A 4x4. Raum B 4x4 rechts von A. Raum C 3x4 rechts von B. Gang von A nach B. Geheimgang von B nach C. Start in A. Ausgang in B. Stern in C.');
  assert.deepEqual([r.ok, r.errors, r.warnings], [true, [], []]);
  assert.equal((r.ascii.match(/%/g) || []).length, 1);
});

test('gleicher Text ergibt das gleiche Level', () => {
  assert.equal(S.compile(S.EXAMPLES[0].text).ascii, S.compile(S.EXAMPLES[0].text).ascii);
});

test('Mengen als Zahl und Wort, Geister werden gemischt', () => {
  const r = S.compile(BASE + 'In B: drei Geister, 2 Sterne und ein Öl.');
  assert.equal(r.ok, true);
  assert.deepEqual(['1', '2', '3', '*', 'O'].map((c) => count(r, c)), [1, 1, 1, 2, 1]);
});

test('Räume liegen in alle vier Richtungen richtig', () => {
  for (const rel of ['rechts von', 'links von', 'unter', 'über']) {
    const r = S.compile(`Raum A 5x4. Raum B 5x4 ${rel} A. Gang von A nach B. Start in A. Ausgang in B.`);
    assert.equal(r.ok, true, rel + ': ' + r.errors.join(' | '));
    const [s, e] = [r.parsed.start, r.parsed.exit];
    const right = { 'rechts von': e[0] > s[0], 'links von': e[0] < s[0], unter: e[1] > s[1], 'über': e[1] < s[1] };
    assert.ok(right[rel], rel);
  }
});

test('Fehler sagen, was zu tun ist', () => {
  hasError(S.compile(''), /noch keinen Raum/);
  hasError(S.compile('Raum A 1x5.'), /zwischen 2x2 und 20x20/);
  hasError(S.compile('Raum A 5x5. Raum A 5x5.'), /gibt es schon/);
  hasError(S.compile('Raum A 5x5 rechts von Keller.'), /kenne ich noch nicht/);
  hasError(S.compile('Raum A 5x5. Raum B 5x5 rechts von A. Raum C 5x5 rechts von A.'), /überlappt/);
  hasError(S.compile('Raum A 5x5. Raum B 5x5. Start in A. Ausgang in B.'), /Verbinde die Räume/);
  hasError(S.compile('Raum A 5x5. Ausgang in A.'), /Start in Eingang/);
});

test('Tippfehler bekommen einen Vorschlag', () => {
  const r = S.compile(BASE + 'In B: 1 Schlüsel.');
  assert.ok(r.warnings.some((w) => /Meintest du "Schlüssel"/.test(w)), r.warnings.join(' | '));
});

test('describe ohne LLM kompiliert die Sätze', async () => {
  const r = await S.describe(BASE);
  assert.deepEqual([r.ok, r.source], [true, 'saetze']);
});

test('describe mit LLM kompiliert die gelieferten Sätze', async () => {
  S.llm = async () => BASE;
  try {
    const r = await S.describe('Zwei Räume bitte');
    assert.deepEqual([r.ok, r.source, r.errors], [true, 'llm', []]);
  } finally { S.llm = null; }
});
