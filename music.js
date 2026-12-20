'use strict';

/* Musik: ein eigenes Lied pro Thema, im Browser erzeugt, ohne Tondateien.
   Music.bar(theme, n) rechnet Takt n ohne Ton aus (läuft in Node), Music.create(getContext) spielt ab.
   Notation der Melodie: «A4:2» ist ein A, zwei Achtel lang, «-:4» eine Pause. Striche trennen die Takte. */
const Music = (function () {
  const SONGS = {
    /* Auf Zehenspitzen durch den Keller */
    keller: {
      bpm: 84, steps: 8, lead: 'pluck', echo: 0.25, pattern: [0, null, 2, null, 1, null, 2, null],
      chords: 'Am Am F E Am Dm E Am C G Am E F C Dm E',
      melody: 'A4:2 C5:2 E5:3 D5:1 | C5:2 A4:2 -:4 | F4:2 A4:2 C5:3 A4:1 | B4:2 G#4:2 -:4 |' +
        'A4:2 C5:2 E5:2 A5:2 | F5:3 E5:1 D5:4 | E5:2 D5:2 B4:2 G#4:2 | A4:6 -:2 |' +
        'E5:3 D5:1 C5:2 G4:2 | D5:3 C5:1 B4:4 | C5:3 B4:1 A4:2 E5:2 | B4:6 -:2 |' +
        'A4:2 C5:2 F5:2 E5:2 | E5:3 D5:1 C5:4 | D5:2 F5:2 E5:2 D5:2 | B4:4 G#4:2 -:2'
    },
    /* Gemütlicher Walzer zwischen den Büchern */
    bibliothek: {
      bpm: 96, steps: 6, lead: 'bell', echo: 0.2, pattern: [0, null, 1, 2, 1, null],
      chords: 'F Dm Bb C F Am Bb C Dm Am Bb F Gm C F F',
      melody: 'C5:2 F5:2 A5:2 | A5:3 G5:1 F5:2 | D5:2 F5:2 Bb5:2 | G5:4 -:2 |' +
        'C5:2 F5:2 A5:2 | C6:3 Bb5:1 A5:2 | Bb5:2 A5:2 F5:2 | G5:4 E5:2 |' +
        'F5:3 E5:1 D5:2 | C5:2 E5:2 A5:2 | F5:3 D5:1 Bb4:2 | C5:4 -:2 |' +
        'D5:2 G5:2 Bb5:2 | A5:2 G5:2 E5:2 | F5:6 | -:6'
    },
    /* Langsame Glocken mit viel Echo */
    spiegelsaal: {
      bpm: 72, steps: 8, lead: 'bell', echo: 0.42, pattern: [0, 1, 2, 3, 2, 1, 2, 1],
      chords: 'C D Bm Em C D G G Am Bm C D Em C D G',
      melody: 'E5:4 G5:4 | F#5:6 A5:2 | B5:4 F#5:4 | G5:6 -:2 |' +
        'E5:2 G5:2 C6:4 | A5:4 F#5:4 | G5:2 B5:2 D6:4 | B5:4 -:4 |' +
        'C6:4 A5:4 | B5:4 F#5:4 | G5:4 E5:4 | F#5:4 A5:4 |' +
        'B5:4 G5:4 | E5:2 G5:2 C6:4 | A5:4 F#5:4 | G5:6 -:2'
    },
    /* Flöte unter den Sternen */
    schlossgarten: {
      bpm: 92, steps: 8, lead: 'flute', echo: 0.25, pattern: [0, 2, 1, 2, 3, 2, 1, 2],
      chords: 'D A Bm G D G A A G D Em A Bm G A D',
      melody: 'F#5:3 E5:1 D5:2 A4:2 | C#5:2 E5:2 A5:4 | B5:3 A5:1 F#5:2 D5:2 | G5:2 B5:2 -:4 |' +
        'A5:2 F#5:2 D5:2 F#5:2 | G5:3 F#5:1 E5:2 D5:2 | E5:6 C#5:2 | A4:4 -:4 |' +
        'B4:2 D5:2 G5:4 | F#5:3 E5:1 D5:4 | E5:2 G5:2 B5:2 G5:2 | A5:6 -:2 |' +
        'F#5:2 B5:2 D6:2 B5:2 | B5:3 A5:1 G5:4 | E5:2 A5:2 G5:2 E5:2 | D5:6 -:2'
    },
    /* Fröhliches Klappern mit Töpfen und Löffeln */
    kueche: {
      bpm: 108, steps: 8, lead: 'pluck', echo: 0.15, pattern: [0, 2, null, 1, 0, 2, null, 3],
      chords: 'C F G C Am F G G F C G Am F G C C',
      melody: 'C5:1 E5:1 G5:2 E5:2 C5:2 | A5:2 F5:2 C5:2 F5:2 | B4:1 D5:1 G5:2 F5:2 D5:2 | E5:4 C5:2 -:2 |' +
        'C5:1 E5:1 A5:2 E5:2 C5:2 | F5:2 A5:2 C6:2 A5:2 | G5:3 F5:1 D5:2 B4:2 | G4:4 -:4 |' +
        'A5:2 C6:1 A5:1 F5:2 A5:2 | G5:2 E5:2 C5:4 | D5:1 D5:1 G5:2 B5:2 G5:2 | A5:4 E5:4 |' +
        'F5:2 A5:1 F5:1 C5:2 F5:2 | D5:2 G5:2 F5:2 D5:2 | E5:2 G5:1 E5:1 C5:4 | C5:4 -:4'
    },
    /* Tropfen und Funkeln tief unter dem Schloss */
    kristallhoehle: {
      bpm: 66, steps: 8, lead: 'bell', echo: 0.45, pattern: [0, null, 2, 3, null, 1, 2, null],
      chords: 'Em C G D Em Am Bm Bm C G Am Em C D Em Em',
      melody: 'B4:4 E5:4 | G5:6 E5:2 | D5:4 B5:4 | A5:6 -:2 |' +
        'G5:4 B5:4 | C6:4 A5:4 | F#5:4 D5:4 | B4:4 -:4 |' +
        'E5:4 G5:4 | B5:4 D5:4 | C5:2 E5:2 A5:4 | G5:6 -:2 |' +
        'E5:2 G5:2 C6:4 | A5:4 F#5:4 | E5:8 | -:8'
    }
  };

  const TONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitch = (s) => TONE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
  const midi = (s) => pitch(s) + 12 * (Number(s.slice(-1)) + 1);
  const songOf = (theme) => SONGS[theme] || SONGS.keller;
  const eighth = (song) => 30 / song.bpm;
  Object.keys(SONGS).forEach(function (k) {
    const s = SONGS[k];
    s.chords = s.chords.split(' ').map((c) => ({ root: pitch(c), third: c.endsWith('m') ? 3 : 4 }));
    s.bars = s.melody.split('|').map((b) => b.trim().split(/\s+/).map(function (t) {
      const p = t.split(':');
      return { midi: p[0] === '-' ? null : midi(p[0]), len: Number(p[1]) };
    }));
  });

  /* Takt n als Liste { at, dur (Sekunden), midi, inst, vol }. In jeder zweiten Runde macht die Melodie
     in der ersten Hälfte Pause, damit das Lied nicht ermüdet. */
  function bar(theme, n) {
    const s = songOf(theme), count = s.bars.length, i = n % count, round = Math.floor(n / count);
    const c = s.chords[i], e = eighth(s), full = s.steps * e, list = [];
    const low = 36 + c.root, mid = 43 + (c.root + 5) % 12;
    const tones = [0, c.third, 7, 12].map((t) => mid + t);
    const add = (at, len, m, inst, vol) => list.push({ at: at * e, dur: len * e, midi: m, inst: inst, vol: vol });
    tones.slice(0, 3).forEach((m) => list.push({ at: 0, dur: full, midi: m, inst: 'pad', vol: 0.011 }));
    add(0, s.steps / 2, low, 'bass', 0.05);
    if (s.steps === 8) add(4, 4, low + 7, 'bass', 0.035);
    s.pattern.forEach((t, k) => { if (t !== null) add(k, 2, tones[t] + 12, 'pluck', 0.013); });
    if (round % 2 === 0 || i >= count / 2) {
      let at = 0;
      s.bars[i].forEach(function (t) { if (t.midi !== null) add(at, t.len, t.midi, s.lead, 0.034); at += t.len; });
    }
    return list;
  }
  const barTime = (theme) => { const s = songOf(theme); return s.steps * eighth(s); };

  /* ---------- Klang ---------- */

  /* parts: Wellenform, Vielfaches der Grundfrequenz, Anteil */
  const INST = {
    pad: { parts: [['triangle', 0.997, 1], ['triangle', 1.003, 1]], attack: 0.5, ring: 0.6 },
    bass: { parts: [['sine', 1, 1], ['triangle', 2, 0.15]], attack: 0.03, decay: 1.6 },
    pluck: { parts: [['triangle', 1, 1]], attack: 0.008, decay: 0.9 },
    bell: { parts: [['sine', 1, 1], ['sine', 3, 0.18], ['sine', 5.4, 0.06]], attack: 0.005, decay: 1.8 },
    flute: { parts: [['sine', 1, 1], ['sine', 2, 0.12]], attack: 0.07, ring: 0.15 }
  };
  function tone(ctx, out, n, t0) {
    const ins = INST[n.inst], f = 440 * Math.pow(2, (n.midi - 69) / 12), g = ctx.createGain(), t = t0 + n.at;
    const end = ins.decay ? t + Math.max(n.dur, ins.decay) : t + n.dur + ins.ring;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(n.vol, t + ins.attack);
    if (!ins.decay) g.gain.setValueAtTime(n.vol, Math.max(t + ins.attack, t + n.dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(out);
    ins.parts.forEach(function (p, i) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = p[0]; o.frequency.value = f * p[1]; a.gain.value = p[2];
      o.connect(a); a.connect(g); o.start(t); o.stop(end);
      if (i === 0) o.onended = function () { g.disconnect(); };
    });
  }
  /* Ausgang eines Liedes: leiser Tiefpass und Echo im Takt */
  function desk(ctx, theme) {
    const s = songOf(theme), input = ctx.createGain(), soft = ctx.createBiquadFilter(), echo = ctx.createDelay(2), back = ctx.createGain(), out = ctx.createGain();
    soft.type = 'lowpass'; soft.frequency.value = 3200;
    echo.delayTime.value = 3 * eighth(s); back.gain.value = s.echo;
    input.connect(soft); soft.connect(out); soft.connect(echo); echo.connect(back); back.connect(echo); back.connect(out);
    out.connect(ctx.destination);
    return { input: input, out: out, close: function () { [input, soft, echo, back, out].forEach((x) => x.disconnect()); } };
  }

  /* getContext liefert den AudioContext oder null. Geplant wird immer etwa eine Sekunde im Voraus. */
  function create(getContext) {
    let cur = null;
    function fade(to, sec) {
      const g = cur.desk.out.gain, now = cur.ctx.currentTime;
      g.cancelScheduledValues(now); g.setTargetAtTime(to, now, sec / 3);
    }
    function plan() {
      const c = cur, now = c.ctx.currentTime;
      if (c.next < now) c.next = now + 0.1;
      while (c.next < now + 1) {
        bar(c.theme, c.n++).forEach((n) => tone(c.ctx, c.desk.input, n, c.next));
        c.next += barTime(c.theme);
      }
    }
    function stop() {
      if (!cur) return;
      const c = cur;
      clearInterval(c.timer); fade(0, 0.6); cur = null;
      setTimeout(c.desk.close, 1200);
    }
    function play(theme) {
      if (cur && cur.theme === theme) { fade(1, 0.6); return; }
      stop();
      try {
        const ctx = getContext();
        if (!ctx) return;
        cur = { theme: theme, ctx: ctx, desk: desk(ctx, theme), n: 0, next: ctx.currentTime + 0.3, timer: 0 };
        cur.desk.out.gain.setValueAtTime(0, ctx.currentTime); cur.desk.out.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
        cur.timer = setInterval(plan, 250);
        plan();
      } catch (e) { if (cur) clearInterval(cur.timer); cur = null; /* kein Ton */ }
    }
    return { play: play, stop: stop, quiet: function () { if (cur) fade(0.3, 0.4); }, playing: () => (cur ? cur.theme : null) };
  }

  return { SONGS: SONGS, bar: bar, barTime: barTime, desk: desk, tone: tone, create: create };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Music;
