'use strict';

/* Geräusche, im Browser erzeugt, ohne Tondateien. Musik macht music.js.
   Ein Geräusch ist eine Liste von Stimmen:
     at Beginn, d Dauer (Sekunden), v Lautstärke, w Wellenform oder 'noise' (Rauschen), f Tonhöhen nacheinander in Hertz,
     a Anschwellen, lp, bp Filter (kein Hochpass: der knackt beim Gleiten) [Beginn, Ende], q Filterschärfe, trem [Tempo, Tiefe] Zittern der Lautstärke.
   SOUNDS, STEPS, AMBIENT und place laufen auch in Node. */
const Sounds = (function () {
  /* Mehrere Töne nacheinander, alle gap Sekunden einer */
  const run = (tones, gap, d, v, w, from) => tones.map((f, i) => ({ at: (from || 0) + i * gap, d: d, v: v, w: w || 'sine', f: [f] }));
  /* Glöckchen: Grundton mit zwei hellen Obertönen */
  const bell = (f, at, d, v) => [{ at: at, d: d, v: v, w: 'sine', f: [f] }, { at: at, d: d * 0.5, v: v * 0.3, w: 'sine', f: [f * 2.76] }, { at: at, d: d * 0.25, v: v * 0.15, w: 'sine', f: [f * 5.4] }];
  const bells = (tones, gap, d, v, from) => [].concat(...tones.map((f, i) => bell(f, (from || 0) + i * gap, d, v)));
  const noise = (at, d, v, more) => Object.assign({ at: at, d: d, v: v, w: 'noise' }, more);

  const SOUNDS = {
    /* Dinge */
    key: bells([2093, 2637, 2349, 3136], 0.07, 0.35, 0.03),
    oil: [0, 0.13, 0.25, 0.36].map((at, i) => ({ at: at, d: 0.12, v: 0.06, w: 'sine', f: [260 + i * 50, 520 + i * 80] })),
    star: bells([1319, 1760, 2637], 0.08, 0.5, 0.04),
    chest: [noise(0, 0.4, 0.05, { bp: [500, 1100], q: 5, trem: [22, 0.8] }), { at: 0.02, d: 0.35, v: 0.03, w: 'sawtooth', f: [90, 150], lp: [700, 900], trem: [17, 0.6] }].concat(bells([784, 988, 1175, 1568], 0.1, 0.7, 0.04, 0.4)),
    find: bells([1047, 1319, 1760], 0.1, 0.8, 0.045),
    /* Tür: Schloss klickt, das Holz knarrt erst langsam, dann schneller, die Angel quietscht, am Schluss ein dumpfer Schlag */
    door: [{ at: 0, d: 0.06, v: 0.06, w: 'square', f: [900, 500], lp: [2500, 1200] },
      { at: 0.1, d: 0.5, v: 0.36, w: 'sawtooth', f: [62, 85, 74], a: 0.12, bp: [650, 950, 800], q: 2.5, trem: [11, 0.9] },
      { at: 0.4, d: 0.5, v: 0.38, w: 'sawtooth', f: [80, 125, 100], a: 0.15, bp: [800, 1300, 1000], q: 2.5, trem: [17, 0.85] },
      { at: 0.7, d: 0.5, v: 0.38, w: 'sawtooth', f: [105, 140, 170], a: 0.2, bp: [1000, 1500, 1300], q: 2.5, trem: [23, 0.8] },
      { at: 0.5, d: 0.65, v: 0.025, w: 'triangle', f: [620, 840, 700, 930], a: 0.3, trem: [27, 0.7] },
      { at: 1.15, d: 0.28, v: 0.12, w: 'sine', f: [110, 55] }, noise(1.15, 0.1, 0.06, { lp: [900, 300] })],
    stone: [noise(0, 1.25, 0.16, { a: 0.12, lp: [280, 420, 240], trem: [13, 0.5] }), { at: 0, d: 1.2, v: 0.05, w: 'triangle', f: [52, 46], a: 0.1 }, { at: 1.2, d: 0.3, v: 0.13, w: 'sine', f: [85, 42] }, noise(1.2, 0.12, 0.06, { lp: [700, 250] })],
    turn: [noise(0, 0.22, 0.05, { bp: [600, 1000], q: 3, trem: [26, 0.8] })].concat(bell(1568, 0.2, 0.5, 0.035)),
    light: [noise(0, 0.7, 0.02, { a: 0.3, bp: [2500, 5000], q: 0.8 })].concat(bells([659, 988, 1319], 0.11, 0.9, 0.04)),
    gate: [{ at: 0, d: 1.2, v: 0.05, w: 'triangle', f: [98, 147], a: 0.3 }].concat(bells([392, 523, 659, 784, 1047], 0.13, 1, 0.04)),
    wrong: [{ at: 0.25, d: 0.22, v: 0.05, w: 'triangle', f: [262, 247] }, { at: 0.48, d: 0.4, v: 0.05, w: 'triangle', f: [208, 175] }],
    note1: bell(1047, 0, 1.3, 0.06), note2: bell(784, 0, 1.4, 0.06), note3: bell(523, 0, 1.6, 0.065),
    bright: [noise(0, 0.4, 0.05, { a: 0.12, bp: [500, 2400], q: 1 }), { at: 0.04, d: 0.35, v: 0.03, w: 'sine', f: [440, 880], a: 0.08 }],
    dim: [noise(0, 0.3, 0.035, { bp: [1800, 400], q: 1 }), { at: 0, d: 0.3, v: 0.025, w: 'sine', f: [700, 350] }],
    win: bells([523, 659, 784, 1047], 0.15, 0.9, 0.05).concat(run([262, 330, 392], 0, 1.4, 0.025, 'triangle', 0.6)),

    /* Geister. Die Zahl ist der Typ: 1 haucht, 2 gluckst. */
    giggle: run([880, 1040, 930], 0.11, 0.11, 0.035),
    giggle1: [0, 0.16, 0.3, 0.46].map((at, i) => noise(at, 0.13, 0.11, { a: 0.03, bp: [1500 + (i % 2) * 500, 2100 + (i % 2) * 300], q: 5 })).concat([0, 0.16, 0.3].map((at, i) => ({ at: at, d: 0.12, v: 0.016, w: 'sine', f: [620 + i * 60, 700 + i * 60], a: 0.02 }))),
    giggle2: [0, 0.1, 0.2, 0.32].map((at, i) => ({ at: at, d: 0.1, v: 0.05, w: 'sine', f: [420 + i * 70, 760 + i * 70] })),
    startle: [{ at: 0, d: 0.16, v: 0.045, w: 'sine', f: [480, 980] }, noise(0.12, 0.45, 0.06, { a: 0.1, bp: [900, 2600, 700], q: 2 })],
    boing: [{ at: 0, d: 0.35, v: 0.07, w: 'sine', f: [170, 420, 300, 480] }, { at: 0, d: 0.3, v: 0.018, w: 'triangle', f: [340, 840, 600, 960] }],
    hop: [{ at: 0, d: 0.1, v: 0.06, w: 'sine', f: [300, 130] }],
    friend: bells([523, 659, 784, 1047], 0.12, 0.7, 0.045).concat(bells([1319, 1568, 2093], 0.1, 0.7, 0.022, 0.6), run([262, 330, 392], 0, 1.3, 0.02, 'triangle', 0.5)),
    call: [{ at: 0, d: 0.14, v: 0.045, w: 'sine', f: [1180, 1570], a: 0.02 }, { at: 0.18, d: 0.26, v: 0.045, w: 'sine', f: [1570, 1180, 1760], a: 0.02 }],
    huch: [{ at: 0, d: 0.1, v: 0.035, w: 'triangle', f: [980, 1500] }, { at: 0.11, d: 0.14, v: 0.03, w: 'triangle', f: [1300, 900] }],

    /* Tiere */
    'tier:ente': [0, 0.2].map((at) => ({ at: at, d: 0.16, v: 0.16, w: 'sawtooth', f: [330, 350, 230], a: 0.01, bp: [1300, 900], q: 3 })),
    'tier:gans': [{ at: 0, d: 0.2, v: 0.14, w: 'sawtooth', f: [260, 440], a: 0.02, bp: [900, 1200], q: 2.5 }, { at: 0.24, d: 0.28, v: 0.14, w: 'sawtooth', f: [430, 290], a: 0.02, bp: [1200, 800], q: 2.5 }],
    'tier:katze': [0, 0.75].map((at) => ({ at: at, d: 0.72, v: 0.1, w: 'sawtooth', f: [54, 60, 54], a: 0.2, lp: [420, 520, 380], trem: [24, 0.8] })),
    'tier:maus': [{ at: 0, d: 0.07, v: 0.035, w: 'sine', f: [2700, 3400] }, { at: 0.1, d: 0.09, v: 0.035, w: 'sine', f: [3300, 2600] }],
    'tier:hamster': [0, 0.11, 0.22, 0.33].map((at) => noise(at, 0.06, 0.1, { bp: [1500, 900], q: 3 })),
    'tier:vogel': [{ at: 0, d: 0.08, v: 0.035, w: 'sine', f: [2300, 3200] }, { at: 0.11, d: 0.1, v: 0.035, w: 'sine', f: [3000, 2200] }, { at: 0.24, d: 0.16, v: 0.035, w: 'sine', f: [2500, 3400], trem: [30, 0.6] }],
    'tier:taube': [{ at: 0, d: 0.22, v: 0.055, w: 'sine', f: [390, 450], a: 0.05, trem: [24, 0.6] }, { at: 0.26, d: 0.5, v: 0.06, w: 'sine', f: [480, 520, 380], a: 0.08, trem: [24, 0.6] }],
    'tier:eichhoernchen': [0, 0.1, 0.22].map((at) => ({ at: at, d: 0.06, v: 0.06, w: 'triangle', f: [1500, 800] })),
    'tier:igel': [0, 0.14, 0.32, 0.46].map((at, i) => noise(at, 0.1, 0.07, { a: 0.03, bp: [i % 2 ? 700 : 1100, i % 2 ? 1000 : 800], q: 2.5 })),
    'tier:fledermaus': [0, 0.11, 0.22, 0.33].map((at) => noise(at, 0.08, 0.08, { a: 0.02, lp: [900, 400] })).concat([{ at: 0.05, d: 0.05, v: 0.018, w: 'sine', f: [4200, 5200] }, { at: 0.26, d: 0.05, v: 0.018, w: 'sine', f: [4800, 4000] }]),
    'tier:spinne': run([700, 900, 800, 1000], 0.06, 0.05, 0.03, 'triangle'),
    'tier:schmetterling': bells([2637, 3136], 0.09, 0.3, 0.02),

    /* Umgebung: leise, kommt von irgendwo */
    drip: [{ at: 0, d: 0.07, v: 0.045, w: 'sine', f: [900, 1900] }, { at: 0.09, d: 0.05, v: 0.018, w: 'sine', f: [1500, 2300] }],
    draught: [noise(0, 2.6, 0.06, { a: 1.1, bp: [280, 520, 300], q: 4 })],
    creak: [{ at: 0, d: 0.8, v: 0.03, w: 'sawtooth', f: [95, 140, 110], a: 0.15, bp: [600, 900, 650], q: 5, trem: [15, 0.8] }],
    paper: [0, 0.14, 0.3].map((at, i) => noise(at, 0.16, 0.03, { a: 0.05, bp: [2800 + i * 500, 4200], q: 0.8 })),
    clock: bells([440, 349], 0.9, 1.6, 0.016),
    glass: bells([2093, 1568, 2349], 0.35, 1.5, 0.009),
    cricket: [0, 0.35, 0.7].map((at) => ({ at: at, d: 0.24, v: 0.012, w: 'sine', f: [4300, 4350], a: 0.04, trem: [32, 1] })),
    owl: [{ at: 0, d: 0.3, v: 0.03, w: 'sine', f: [390, 410], a: 0.08 }, { at: 0.5, d: 0.75, v: 0.035, w: 'sine', f: [400, 420, 350], a: 0.12, trem: [7, 0.3] }],
    leaves: [noise(0, 2, 0.025, { a: 0.8, bp: [2200, 3400, 2200], q: 0.7, trem: [5, 0.5] })],
    bubble: [0, 0.12, 0.31, 0.4, 0.62].map((at, i) => ({ at: at, d: 0.09, v: 0.03, w: 'sine', f: [180 + (i % 3) * 60, 380 + (i % 3) * 90] })),
    crackle: [0, 0.07, 0.21, 0.26, 0.5].map((at, i) => noise(at, 0.03, 0.05 - (i % 2) * 0.02, { bp: [2200 + (i % 3) * 700, 1800], q: 2 })),
    clink: bells([1865, 2217], 0.14, 0.5, 0.012),
    glimmer: bells([1976, 2637, 2349, 3136], 0.22, 1.3, 0.009),
    rumble: [noise(0, 2.8, 0.14, { a: 1.2, lp: [110, 170, 100] })]
  };

  /* Nachgemessen gegen die Musik: Diese Geräusche gingen sonst unter. */
  const louder = (list, k) => list.map((n) => Object.assign({}, n, { v: n.v * k }));
  const BOOST = {
    dim: 1.5, giggle: 1.6, giggle1: 2.2, startle: 1.8, hop: 1.2, huch: 1.9, draught: 2.5, creak: 4, cricket: 1.5, crackle: 2.8,
    'tier:ente': 1.3, 'tier:maus': 1.3, 'tier:hamster': 3.5, 'tier:igel': 3.2, 'tier:fledermaus': 1.7, 'tier:spinne': 2
  };
  Object.keys(BOOST).forEach((k) => { SOUNDS[k] = louder(SOUNDS[k], BOOST[k]); });

  /* Schritte pro Thema: dumpfer Tritt und das Geräusch vom Boden */
  const tread = (f, v, ground) => louder([{ at: 0, d: 0.09, v: v, w: 'sine', f: [f, f * 0.5] }].concat(ground), 1.3);
  const STEPS = {
    keller: tread(120, 0.045, [noise(0, 0.06, 0.035, { bp: [1100, 700], q: 1.2 })]),
    bibliothek: tread(150, 0.06, [noise(0, 0.05, 0.02, { lp: [700, 400] })]),
    spiegelsaal: tread(170, 0.035, [noise(0, 0.035, 0.04, { bp: [2300, 1700], q: 1.5 })]),
    schlossgarten: tread(90, 0.025, [noise(0, 0.14, 0.032, { a: 0.03, bp: [2400, 1500], q: 0.8 })]),
    kueche: tread(150, 0.04, [noise(0, 0.04, 0.035, { bp: [1700, 1100], q: 1.5 })]),
    kristallhoehle: tread(110, 0.04, [noise(0, 0.05, 0.035, { bp: [1500, 900], q: 1 }), noise(0.05, 0.06, 0.018, { bp: [3000, 2200], q: 2 })])
  };

  /* Umgebung pro Thema. bed: leises Rauschen im Hintergrund, calls: Geräusch und Pause dazwischen in Sekunden,
     room: Nachhall, hall ist sein Anteil und sec seine Länge. */
  const AMBIENT = {
    keller: { bed: { lp: 260, v: 0.045 }, room: { hall: 0.35, sec: 1.3 }, calls: { drip: [4, 11], draught: [14, 30], creak: [20, 45] } },
    bibliothek: { bed: { lp: 180, v: 0.04 }, room: { hall: 0.12, sec: 0.6 }, calls: { paper: [8, 20], creak: [15, 35], clock: [35, 70] } },
    spiegelsaal: { bed: { lp: 420, v: 0.028 }, room: { hall: 0.5, sec: 2.2 }, calls: { glass: [8, 20], draught: [20, 40] } },
    schlossgarten: { bed: { lp: 620, v: 0.032 }, room: { hall: 0.06, sec: 0.5 }, calls: { cricket: [2.5, 7], leaves: [7, 18], owl: [18, 40] } },
    kueche: { bed: { lp: 240, v: 0.04 }, room: { hall: 0.16, sec: 0.7 }, calls: { bubble: [3, 8], crackle: [2.5, 7], clink: [14, 30] } },
    kristallhoehle: { bed: { lp: 140, v: 0.065 }, room: { hall: 0.6, sec: 2.8 }, calls: { drip: [3, 9], glimmer: [10, 24], rumble: [25, 50] } }
  };
  const ambientOf = (theme) => AMBIENT[theme] || AMBIENT.keller;

  /* Woher klingt es? dx, dy: Lage gegenüber dem Kind, dirX, dirY: sein Blick, walled: Wand dazwischen.
     pan von -1 (links) bis 1 (rechts), vol von 0 bis 1, cut: höchste Frequenz oder 0 für klar. */
  function place(dx, dy, dirX, dirY, walled) {
    const d = Math.hypot(dx, dy);
    if (d < 0.05) return { pan: 0, vol: 1, cut: 0 };
    const side = (dy * dirX - dx * dirY) / d, ahead = (dx * dirX + dy * dirY) / d;
    return { pan: Math.max(-1, Math.min(1, side * Math.min(1, d / 1.2))) * 0.85, vol: Math.pow(Math.min(1, 1.5 / d), 0.8) * (walled ? 0.7 : 1), cut: walled ? 900 : ahead < -0.3 ? 2800 : 0 };
  }

  /* ---------- Klang ---------- */

  /* Immer dasselbe Rauschen und derselbe Nachhall, damit es überall gleich klingt */
  function hiss(ctx, sec, shape) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), data = b.getChannelData(0);
    let s = 4711;
    for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; data[i] = ((s >> 8) / 0x400000 - 1) * (shape ? shape(i / n) : 1); }
    return b;
  }
  /* Läuft in gleichen Abständen durch alle Werte */
  function sweep(param, list, t, d, k) {
    param.setValueAtTime(list[0] * k, t);
    for (let i = 1; i < list.length; i++) param.exponentialRampToValueAtTime(list[i] * k, t + d * i / (list.length - 1));
  }
  /* Plant alle Stimmen ab t0. tune verändert die Tonhöhe ein wenig. Liefert das Ende. */
  function schedule(ctx, out, voices, t0, noiseBuffer, tune) {
    const k = tune || 1;
    let end = t0;
    voices.forEach(function (n) {
      const t = t0 + n.at, stop = t + n.d, g = ctx.createGain(), nodes = [g];
      let src, last;
      if (n.w === 'noise') { src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true; }
      else { src = ctx.createOscillator(); src.type = n.w; sweep(src.frequency, n.f, t, n.d, k); }
      last = src;
      [['lp', 'lowpass'], ['bp', 'bandpass']].forEach(function (f) {
        if (!n[f[0]]) return;
        const b = ctx.createBiquadFilter(); b.type = f[1]; b.Q.value = n.q || 0.7; sweep(b.frequency, n[f[0]], t, n.d, k);
        last.connect(b); last = b; nodes.push(b);
      });
      if (n.trem) {
        const a = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
        a.gain.value = 1 - n.trem[1] / 2; depth.gain.value = n.trem[1] / 2; lfo.frequency.value = n.trem[0];
        lfo.connect(depth); depth.connect(a.gain); lfo.start(t); lfo.stop(stop); last.connect(a); last = a; nodes.push(a, depth);
      }
      const attack = Math.min(n.a || 0.004, n.d * 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(n.v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, stop);
      last.connect(g); g.connect(out);
      if (n.w === 'noise') src.start(t, (n.at * 0.37 + n.d) % 1); else src.start(t);
      src.stop(stop);
      src.onended = function () { nodes.forEach((x) => x.disconnect()); };
      end = Math.max(end, stop);
    });
    return end;
  }
  /* Ausgang eines Themas: direkt und mit Nachhall, dahinter ein Begrenzer gegen Übersteuern */
  function desk(ctx, theme) {
    const A = ambientOf(theme), input = ctx.createGain(), wet = ctx.createGain(), hall = ctx.createConvolver(), limit = ctx.createDynamicsCompressor();
    hall.buffer = hiss(ctx, A.room.sec, (x) => Math.pow(1 - x, 3)); wet.gain.value = A.room.hall;
    limit.threshold.value = -12; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.2;
    input.connect(limit); input.connect(wet); wet.connect(hall); hall.connect(limit); limit.connect(ctx.destination);
    return { input: input, close: function () { [input, wet, hall, limit].forEach((x) => x.disconnect()); } };
  }
  /* Rauschen im Hintergrund, schwillt ganz langsam an und ab */
  function bed(ctx, out, theme, noiseBuffer) {
    const b = ambientOf(theme).bed, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), now = ctx.currentTime;
    src.buffer = noiseBuffer; src.loop = true; f.type = 'lowpass'; f.frequency.value = b.lp;
    g.gain.setValueAtTime(0, now); g.gain.setTargetAtTime(b.v, now, 0.8);
    lfo.frequency.value = 0.09; depth.gain.value = b.lp * 0.35; lfo.connect(depth); depth.connect(f.frequency);
    src.connect(f); f.connect(g); g.connect(out); src.start(); lfo.start();
    return function () {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.2); src.stop(t + 1); lfo.stop(t + 1);
      src.onended = function () { [f, g, depth].forEach((x) => x.disconnect()); };
    };
  }

  /* getContext liefert den AudioContext. play(name, ort) spielt ein Geräusch, ort kommt aus place oder fehlt.
     enter(theme) betritt eine Welt, leave() verlässt sie, tick(dt) lässt die Umgebung klingen. */
  function create(getContext) {
    let ctx = null, grain = null, theme = 'keller', out = null, hush = null, inside = false, waits = {};
    function open() {
      const c = getContext();
      if (!c) return false;
      if (c !== ctx) { ctx = c; grain = hiss(ctx, 2); out = null; }
      if (!out) out = desk(ctx, theme);
      return true;
    }
    function emit(voices, where, vol, tune) {
      try {
        if (!open()) return;
        const p = where || { pan: 0, vol: 1, cut: 0 }, g = ctx.createGain(), nodes = [g];
        let last = g;
        g.gain.value = p.vol * (vol || 1);
        if (p.cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.cut; last.connect(f); last = f; nodes.push(f); }
        if (p.pan && ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = p.pan; last.connect(s); last = s; nodes.push(s); }
        last.connect(out.input);
        const end = schedule(ctx, g, voices, ctx.currentTime + 0.005, grain, tune);
        setTimeout(function () { nodes.forEach((x) => x.disconnect()); }, (end - ctx.currentTime) * 1000 + 300);
      } catch (e) { /* kein Ton */ }
    }
    const around = () => 0.95 + Math.random() * 0.1;
    function play(name, where, vol) {
      if (name === 'step') { emit(STEPS[theme] || STEPS.keller, null, 0.85 + Math.random() * 0.3, around()); return; }
      /* Melodien und Klangkristalle bleiben genau gestimmt. */
      if (SOUNDS[name]) emit(SOUNDS[name], where, vol, /^(tier:|giggle|hop|drip|bubble|boing)/.test(name) ? around() : 1);
    }
    function leave() { if (hush) { hush(); hush = null; } inside = false; }
    function enter(t) {
      if (inside && t === theme) return;
      leave();
      if (t !== theme && out) { const old = out; out = null; setTimeout(old.close, 3000); }
      theme = t; inside = true; waits = {};
      const calls = ambientOf(theme).calls;
      Object.keys(calls).forEach((k) => { waits[k] = calls[k][0] * (0.3 + Math.random()); });
      try { if (open()) hush = bed(ctx, out.input, theme, grain); } catch (e) { /* kein Ton */ }
    }
    function tick(dt) {
      if (!inside || !ctx || ctx.state !== 'running') return;
      const calls = ambientOf(theme).calls;
      for (const k in waits) {
        if ((waits[k] -= dt) > 0) continue;
        waits[k] = calls[k][0] + Math.random() * (calls[k][1] - calls[k][0]);
        play(k, { pan: Math.random() * 1.4 - 0.7, vol: 0.6 + Math.random() * 0.4, cut: 0 });
      }
    }
    return { play: play, enter: enter, leave: leave, tick: tick, inside: () => (inside ? theme : null) };
  }

  return { SOUNDS: SOUNDS, STEPS: STEPS, AMBIENT: AMBIENT, place: place, hiss: hiss, schedule: schedule, desk: desk, bed: bed, create: create };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Sounds;
