'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Music = require('../music.js');
const LevelTools = require('../levels.js');

test('Jedes Thema hat ein eigenes Lied', () => {
  assert.deepEqual(Object.keys(Music.SONGS).sort(), LevelTools.THEMES.slice().sort());
});

for (const theme of LevelTools.THEMES) {
  test('Lied ' + theme + ': Takte gehen auf, alle Töne sind brauchbar', () => {
    const s = Music.SONGS[theme];
    assert.equal(s.chords.length, s.bars.length);
    assert.equal(s.pattern.length, s.steps);
    s.bars.forEach((b, i) => assert.equal(b.reduce((n, t) => n + t.len, 0), s.steps, 'Takt ' + (i + 1)));
    for (let n = 0; n < s.bars.length * 2; n++) {
      const notes = Music.bar(theme, n);
      for (const t of notes) {
        assert.ok(t.midi >= 36 && t.midi <= 88 && t.vol > 0 && t.vol <= 0.06, JSON.stringify(t));
        assert.ok(t.at >= 0 && t.at < Music.barTime(theme) && t.dur > 0, JSON.stringify(t));
      }
      /* Der erste Melodieton im Takt reibt sich nicht mit dem Akkord. */
      const lead = notes.find((t) => t.vol === 0.034 && t.at === 0), c = s.chords[n % s.bars.length];
      if (lead) for (const tone of [0, c.third, 7]) {
        const gap = (lead.midi - c.root - tone + 120) % 12;
        assert.ok(gap !== 1, theme + ' Takt ' + (n + 1));
      }
    }
  });
}

test('In der zweiten Runde macht die Melodie zuerst Pause', () => {
  assert.ok(Music.bar('keller', 16).length < Music.bar('keller', 0).length);
  assert.equal(Music.bar('keller', 24).length, Music.bar('keller', 8).length);
});
