'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');

const lvl = (...rows) => L.parse(rows.join('\n'));
const hasError = (r, re) => { assert.equal(r.ok, false); assert.ok(r.errors.some((e) => re.test(e)), r.errors.join(' | ')); };

test('alle Beispiele und die Vorlage sind lösbar und ohne Warnung', () => {
  assert.equal(L.EXAMPLES.length, 8);
  for (const text of [...L.EXAMPLES.map((e) => e.text), L.TEMPLATE]) {
    const r = L.parse(text);
    assert.deepEqual([r.ok, r.errors, r.warnings], [true, [], []], r.name);
  }
  assert.deepEqual([...new Set(L.EXAMPLES.map((e) => L.parse(e.text).theme))], L.THEMES);
});

test('in jedem Beispiel steht genau eine Truhe, und zwar hinter der Geheimwand', () => {
  for (const e of L.EXAMPLES) {
    assert.equal(L.parse(e.text).counts.T, 1, e.id);
    const open = L.parse(e.text.replace(/%/g, '#'));
    assert.ok(open.warnings.some((w) => /^Truhe \(T\).*eingemauert/.test(w)), e.id);
  }
});

test('Kopfzeilen, Kommentare, Windows-Zeilenenden, Kleinbuchstaben', () => {
  const r = L.parse('Name: Test\r\nThema: Bibliothek\r\n// Notiz\r\n#####\r\n#s.e#\r\n#...#\r\n#####');
  assert.equal(r.ok, true);
  assert.deepEqual([r.name, r.theme, r.w, r.h], ['Test', 'bibliothek', 5, 4]);
  assert.deepEqual([r.start, r.exit], [[1, 1], [3, 1]]);
});

test('kurze Zeilen und Leerzeichen werden zu Wand', () => {
  const r = lvl('#####', '#S.E#', '# .', '#####');
  assert.equal(r.rows[2], '##.##');
});

test('Themen mit Umlaut gehen auch', () => {
  for (const [word, id] of [['Küche', 'kueche'], ['kueche', 'kueche'], ['Kristallhöhle', 'kristallhoehle']]) {
    const r = lvl('Thema: ' + word, '#####', '#S.E#', '#...#', '#####');
    assert.deepEqual([r.theme, r.warnings], [id, []]);
  }
  const ids = L.THEME_LIST.replace(/ü/g, 'ue').replace(/ö/g, 'oe').split(', ');
  assert.deepEqual(ids, L.THEMES);
});

test('unbekanntes Thema gibt eine Warnung', () => {
  const r = lvl('Thema: Mond', '#####', '#S.E#', '#...#', '#####');
  assert.equal(r.ok, true);
  assert.equal(r.theme, 'keller');
  assert.match(r.warnings[0], /Mond/);
});

test('Geheimwände: Durchgang für den Solver, mit Warnungen', () => {
  const only = lvl('######', '#S%.E#', '######', '######');
  assert.equal(only.ok, true);
  assert.match(only.warnings.join(), /nur durch eine Geheimwand/);
  const side = lvl('#######', '#S.E%*#', '#...%.#', '#######');
  assert.deepEqual([side.ok, side.warnings], [true, []]);
  assert.match(lvl('#####', '#S.E%', '#...#', '#####').warnings.join(), /nirgendwohin/);
});

test('Formfehler werden gemeldet', () => {
  hasError(lvl('#####', '#S?E#', '#...#', '#####'), /Zeile 2.*"\?"/);
  hasError(lvl('###', '#S#'), /zu klein/);
  hasError(L.parse(Array(41).fill('#####').join('\n')), /zu gross/);
  hasError(lvl('#####', '#..E#', '#...#', '#####'), /fehlt ein Start/);
  hasError(lvl('#####', '#S..#', '#...#', '#####'), /fehlt ein Ausgang/);
  hasError(lvl('#####', '#SSE#', '#...#', '#####'), /mehrere Starts/);
  hasError(lvl('#####', '#SEE#', '#...#', '#####'), /nur einen Ausgang/);
});

test('Solver: eingemauert, zu wenig Schlüssel, Schlüssel hinter der Tür', () => {
  hasError(lvl('#######', '#S.#.E#', '#..B..#', '#######'), /eingemauert/);
  hasError(lvl('#######', '#S.D.E#', '#..#..#', '#######'), /Zu wenige Schlüssel/);
  hasError(lvl('#######', '#S.DKE#', '#..#..#', '#######'), /hinter seiner eigenen Tür/);
});

test('Solver: ein Schlüssel öffnet die nächste Tür, Reihenfolge wird gesucht', () => {
  assert.equal(lvl('##########', '#SKD.KD.E#', '#..#..#..#', '##########').ok, true);
  // Links ist eine Sackgasse. Nur wer zuerst rechts öffnet, findet die weiteren Schlüssel.
  assert.equal(lvl('#############', '#.DSK.D.KDKE#', '#.#...#..####', '#############').ok, true);
});

test('eingemauerte Gegenstände geben eine Warnung', () => {
  const r = lvl('#######', '#S.E#*#', '#...###', '#######');
  assert.equal(r.ok, true);
  assert.match(r.warnings[0], /Stern.*Reihe 2, Spalte 6/);
});
