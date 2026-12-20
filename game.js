'use strict';

/* Oberfläche: verbindet Logik (logic.js) und Renderer (render2d.js, render3d.js) mit Menü, Editor, Eingabe und Ton. */
(function () {
  const $ = (id) => document.getElementById(id);
  const canvas = $('screen'), canvas3d = $('screen3d');
  let playing = false, source = 'example', sourceIndex = 0;

  /* ---------- Ton ---------- */

  /* Knopf und Taste M: alles, nur Geräusche, nichts */
  const SOUND = { alles: 'Ton an', geraeusche: 'Ohne Musik', aus: 'Ton aus' };
  let actx = null, sound = 'alles';
  try { const s = localStorage.getItem('lf_sound'); if (SOUND[s]) sound = s; } catch (e) { /* egal */ }
  function audio() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended' && !document.hidden) actx.resume();
    return actx;
  }
  const music = Music.create(audio);
  function playMusic() { if (sound === 'alles' && current && !$('game').hidden) music.play(current.theme); else music.stop(); }
  function setSound(s) {
    sound = s;
    $('muteBtn').textContent = $('soundBtn').textContent = SOUND[sound];
    try { localStorage.setItem('lf_sound', sound); } catch (e) { /* egal */ }
    playMusic();
  }
  function cycleSound() {
    const list = Object.keys(SOUND);
    setSound(list[(list.indexOf(sound) + 1) % list.length]);
    G.note({ alles: 'Musik und Geräusche sind an.', geraeusche: 'Nur Geräusche, keine Musik.', aus: 'Der Ton ist aus.' }[sound]);
  }
  /* Im Hintergrund schweigt das Spiel. */
  document.addEventListener('visibilitychange', function () {
    if (actx) { const r = document.hidden ? actx.suspend() : actx.resume(); if (r && r.catch) r.catch(function () { /* egal */ }); }
  });
  function beep(f, d, type, vol, slide) {
    if (sound === 'aus') return;
    try {
      audio();
      const o = actx.createOscillator(), g = actx.createGain(), now = actx.currentTime;
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, now);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, now + d);
      g.gain.setValueAtTime(vol || 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g); g.connect(actx.destination);
      o.start(now); o.stop(now + d);
    } catch (e) { /* kein Ton */ }
  }
  const sfx = {
    pickup: () => beep(660, 0.14, 'triangle', 0.06, 1320),
    door: () => beep(240, 0.3, 'square', 0.035, 110),
    boing: () => beep(260, 0.22, 'sine', 0.07, 700),
    giggle: () => { [880, 1040, 930].forEach((f, i) => setTimeout(() => beep(f, 0.09, 'sine', 0.03, f * 1.15), i * 110)); },
    startle: () => beep(520, 0.25, 'sine', 0.035, 880),
    huch: () => { beep(980, 0.1, 'triangle', 0.03, 1500); setTimeout(() => beep(1300, 0.12, 'triangle', 0.025, 900), 110); },
    chest: () => { beep(180, 0.2, 'square', 0.025, 260); [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.05), 180 + i * 90)); },
    friend: () => { beep(523, 0.14, 'triangle', 0.06); setTimeout(() => beep(659, 0.14, 'triangle', 0.06), 120); setTimeout(() => beep(784, 0.25, 'triangle', 0.06), 240); [1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'sine', 0.025), 480 + i * 130)); },
    find: () => { [1047, 1319, 1760].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'sine', 0.045), i * 90)); },
    turn: () => { beep(330, 0.12, 'triangle', 0.05, 440); setTimeout(() => beep(495, 0.12, 'triangle', 0.04), 90); },
    light: () => { [659, 988, 1319].forEach((f, i) => setTimeout(() => beep(f, 0.35, 'sine', 0.05), i * 110)); },
    gate: () => { [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.4, 'triangle', 0.05), i * 120)); },
    wrong: () => setTimeout(() => beep(220, 0.35, 'sine', 0.05, 165), 250),
    note1: () => beep(1047, 0.7, 'sine', 0.06), note2: () => beep(784, 0.8, 'sine', 0.06), note3: () => beep(523, 0.9, 'sine', 0.07),
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.06), i * 150)); }
  };

  /* Tierlaute: Töne nacheinander, je [Start, Ende, Dauer, Klang] */
  const VOICE = {
    ente: [[420, 260, 0.13, 'sawtooth'], [400, 240, 0.15, 'sawtooth']], gans: [[300, 420, 0.2, 'sawtooth'], [320, 220, 0.2, 'sawtooth']], katze: [[58, 64, 0.5, 'sawtooth'], [62, 56, 0.6, 'sawtooth']],
    maus: [[1900, 2400, 0.07, 'sine'], [2100, 1700, 0.08, 'sine']], hamster: [[900, 1200, 0.06, 'triangle'], [900, 1200, 0.06, 'triangle'], [900, 1200, 0.06, 'triangle']],
    vogel: [[2000, 2700, 0.08, 'sine'], [2300, 1800, 0.1, 'sine'], [2100, 2900, 0.1, 'sine']], taube: [[420, 500, 0.2, 'sine'], [500, 380, 0.3, 'sine']], eichhoernchen: [[1200, 800, 0.06, 'triangle'], [1300, 850, 0.06, 'triangle']],
    igel: [[260, 200, 0.06, 'sawtooth'], [280, 200, 0.06, 'sawtooth']], fledermaus: [[2600, 3200, 0.05, 'sine'], [3000, 2500, 0.05, 'sine']], spinne: [[700, 900, 0.05, 'triangle'], [900, 1100, 0.05, 'triangle']], schmetterling: [[1300, 1600, 0.15, 'sine']]
  };
  function animalSound(kind) {
    let at = 0;
    (VOICE[kind] || []).forEach(function (v) { setTimeout(() => beep(v[0], v[2], v[3], v[3] === 'sawtooth' ? 0.03 : 0.045, v[1]), at); at += v[2] * 1000 + 40; });
  }

  /* ---------- Ereignisse aus der Logik ---------- */

  const bubble = $('bubble');
  const on = {
    say: function (d) { bubble.hidden = false; $('bubbleWho').textContent = d.who; $('bubbleText').textContent = d.text; },
    sayEnd: function () { bubble.hidden = true; },
    sound: function (name) { if (name.indexOf('tier:') === 0) animalSound(name.slice(5)); else sfx[name](); },
    feast: function () { if (sound === 'alles') music.play('kueche'); },
    exitKnown: function () { $('compass').hidden = false; },
    friend: function (g) { if (meet(g.name)) newFriends.push(g.name); },
    chest: openChest,
    find: foundThing,
    leave: askLeave,
    win: finishLevel
  };
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;
  /* Auf dem Handy spielt man nur quer. Im Hochformat wartet das Spiel und zeigt «Dreh dein Handy quer». */
  const UPRIGHT = window.matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 640px)');
  const PHONE = UPRIGHT.matches || window.matchMedia('(pointer: coarse) and (max-height: 500px)').matches;
  const G = GameLogic.create(function (type, data) { on[type](data); });

  /* ---------- Spielstände ---------- */

  /* Drei Spielstände pro Gerät, jeder mit eigener Sammlung und eigenem Weg. Der erste benutzt die Schlüssel
     ohne Zusatz, so bleibt alles erhalten, was vorher schon gespeichert war.
     Eigene Levels (lf_levels) und Einstellungen gehören dem ganzen Gerät. */
  const PLAYERS = [{ name: 'Blauer Geist', type: 1 }, { name: 'Rosa Geist', type: 2 }, { name: 'Grüner Geist', type: 3 }];
  const OWN = ['lf_friends', 'lf_tints', 'lf_finds', 'lf_progress', 'lf_stand'];
  let player = 0;
  try { const p = Number(localStorage.getItem('lf_player')) - 1; if (PLAYERS[p]) player = p; } catch (e) { /* egal */ }
  /* mem: Ohne Speicher im Browser gilt alles bis zum Schliessen der Seite. */
  const store = {
    mem: {},
    key: (name, who) => name + (who ? '_' + (who + 1) : ''),
    get: function (name, who) {
      const k = store.key(name, who === undefined ? player : who);
      try {
        const o = JSON.parse(localStorage.getItem(k) || 'null');
        if (o && typeof o === 'object' && !Array.isArray(o)) return o;
      } catch (e) { /* egal */ }
      return store.mem[k] || null;
    },
    set: function (name, value) {
      const k = store.key(name, player), text = JSON.stringify(value);
      store.mem[k] = JSON.parse(text);
      try { localStorage.setItem(k, text); } catch (e) { /* egal */ }
    },
    clear: function (who) {
      OWN.forEach(function (name) {
        const k = store.key(name, who);
        delete store.mem[k];
        try { localStorage.removeItem(k); } catch (e) { /* egal */ }
      });
    }
  };
  function choosePlayer(i) {
    player = i;
    try { localStorage.setItem('lf_player', String(i + 1)); } catch (e) { /* egal */ }
    loadPlayer();
  }
  function loadPlayer() { loadTints(); loadFinds(); }

  /* ---------- Galerie: wen das Kind schon kennt ---------- */

  let newFriends = [];
  /* { Name: wie oft getroffen } */
  const met = (who) => store.get('lf_friends', who) || {};
  function meet(name) {
    const o = met(), isNew = !(o[name] > 0);
    o[name] = isNew ? 1 : o[name] + 1;
    store.set('lf_friends', o);
    return isNew;
  }
  const known = (who) => { const o = met(who); return GameLogic.FRIENDS.filter((f) => o[f.name] > 0).length; };
  function renderGallery() {
    const box = $('friendCards'), o = met();
    box.textContent = '';
    $('galleryCount').textContent = known() === GameLogic.FRIENDS.length ? 'Du kennst alle Geister im Schloss. Wunderbar!' :
      'Du kennst ' + known() + ' von ' + GameLogic.FRIENDS.length + ' Geistern. Leuchte sie im Spiel an, dann kommen sie hierher.';
    GameLogic.FRIENDS.forEach(function (f) {
      const n = o[f.name] > 0 ? o[f.name] : 0, li = document.createElement('li'), cv = document.createElement('canvas');
      li.className = n ? 'card' : 'card unknown';
      cv.setAttribute('aria-hidden', 'true');
      view2d.portrait(cv, f.type, n > 0);
      const text = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p'), c = document.createElement('p');
      h.textContent = n ? f.name : '???';
      p.textContent = n ? '«' + f.story + '»' : 'Dieser Geist versteckt sich noch im Schloss.';
      c.className = 'kind';
      c.textContent = KIND[f.type] + (n > 1 ? ', ' + n + ' Mal getroffen' : n ? ', 1 Mal getroffen' : '');
      text.append(h, c, p); li.append(cv, text); box.appendChild(li);
    });
  }
  const KIND = { 1: 'Flüsterer', 2: 'Hüpfer', 3: 'Schüchterner' };

  /* ---------- Truhen und Laternenfarben ---------- */

  const TINTS = GameLogic.TINTS;
  let tints = { have: [], use: 'warm' };
  const tintCss = (t) => (t.id === 'regenbogen' ? 'conic-gradient(#ff7a7a,#ffe27a,#7af08a,#7ab8ff,#c07aff,#ff7a7a)' : 'rgb(' + t.rgb.join() + ')');
  function tintsOf(who) {
    const o = store.get('lf_tints', who);
    return o && Array.isArray(o.have) ? TINTS.slice(1).map((t) => t.id).filter((id) => o.have.indexOf(id) >= 0) : [];
  }
  function loadTints() {
    const o = store.get('lf_tints');
    tints = { have: tintsOf(), use: 'warm' };
    if (o && tints.have.indexOf(o.use) >= 0) tints.use = o.use;
    showTint();
  }
  function useTint(id) { tints.use = id; store.set('lf_tints', tints); showTint(); }
  function showTint() {
    const t = TINTS.find((o) => o.id === tints.use);
    G.setTint(t.id);
    $('tintBtn').hidden = !tints.have.length;
    $('tintName').textContent = t.name;
    $('tintDot').style.background = tintCss(t);
  }
  function cycleTint() {
    if (!tints.have.length) { G.note('Andere Farben für die Laterne stecken in Schatztruhen.', 3000); return; }
    const list = ['warm'].concat(tints.have);
    useTint(list[(list.indexOf(tints.use) + 1) % list.length]);
    G.note('Laternenfarbe: ' + G.tint.name);
  }
  /* Jedes Beispiel hat seine eigene Farbe. In eigenen Levels gibt es Glitzer und Öl. */
  function openChest() {
    const t = source === 'example' ? TINTS[sourceIndex + 1] : null;
    if (!t || tints.have.indexOf(t.id) >= 0) { G.say('Funki', 'Eine Truhe voller Glitzer! Und etwas Öl ist auch dabei.', 4500); return; }
    tints.have.push(t.id);
    useTint(t.id);
    G.say('Funki', 'Ein Schatz! Deine Laterne hat eine neue Farbe: ' + t.name + '. ' + (TOUCH ? 'Tipp auf den Farbpunkt bei der Laterne, um zu wechseln.' : 'Mit L wechselst du.'), 6500);
  }

  /* ---------- Fundstücke und Kopfschmuck ---------- */

  const FINDS = GameLogic.FINDS, HATS = GameLogic.HATS;
  const SORT = { kristall: ['Magiekristall', 'Magiekristalle'], blume: ['Leuchtblume', 'Leuchtblumen'], falter: ['Leuchtfalter', 'Leuchtfalter'] };
  let newFinds = [], box = { have: [], hats: [], hat: null };
  const ofKind = (kind) => FINDS.filter((f) => f.kind === kind), has = (f) => box.have.indexOf(f.name) >= 0;
  const complete = (kind) => ofKind(kind).every(has);
  /* Ein Kopfschmuck bleibt, auch wenn später neue Fundstücke dazukommen. */
  const earned = (hat) => box.hats.indexOf(hat.id) >= 0;
  function useHat(id) {
    box.hat = id; G.setHat(id);
    store.set('lf_finds', box);
  }
  function findsOf(who) {
    const o = store.get('lf_finds', who);
    return o && Array.isArray(o.have) ? FINDS.map((f) => f.name).filter((n) => o.have.indexOf(n) >= 0) : [];
  }
  function loadFinds() {
    const o = store.get('lf_finds');
    box = { have: findsOf(), hats: [], hat: null };
    /* Ältere Spielstände kennen «hats» nicht. Damals gab es fünf Fundstücke pro Sorte. */
    box.hats = HATS.filter((h) => (o && Array.isArray(o.hats) ? o.hats.indexOf(h.id) >= 0 : ofKind(h.kind).slice(0, 5).every(has))).map((h) => h.id);
    const h = o && HATS.find((t) => t.id === o.hat);
    if (h && earned(h)) box.hat = h.id;
    G.setHat(box.hat);
  }
  loadPlayer();
  /* In die Sammlung kommen nur Fundstücke aus den Beispielen, wie bei den Laternenfarben. */
  function foundThing(it) {
    const f = it.find, isNew = source === 'example' && !has(f);
    if (isNew) { box.have.push(f.name); newFinds.push(f.name); useHat(box.hat); }
    const h = HATS.find((o) => o.kind === f.kind);
    if (isNew && complete(f.kind) && !earned(h)) {
      box.hats.push(h.id); useHat(h.id);
      G.say('Funki', f.name + '! Jetzt hast du alle ' + SORT[f.kind][1] + '. Dafür bekommst du etwas für den Kopf: ' + h.name + '!', 7000);
    } else G.say('Funki', SORT[f.kind][0] + ' «' + f.name + '»! ' + f.text, 5500);
  }
  function renderFinds() {
    const all = $('findGroups');
    all.textContent = '';
    $('findsCount').textContent = box.have.length === FINDS.length ? 'Du hast alle Fundstücke im Schloss entdeckt. Wunderbar!' :
      'Du hast ' + box.have.length + ' von ' + FINDS.length + ' Fundstücken. In jedem Level vom Schloss warten drei. Eigene Levels zählen hier nicht.';
    const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
    HATS.forEach(function (hat) {
      const kind = hat.kind, n = ofKind(kind).filter(has).length, ul = el('ul');
      all.append(el('h3', SORT[kind][1] + ' (' + n + ' von ' + ofKind(kind).length + ')', 'sort'));
      if (earned(hat)) {
        const b = el('button', hat.name + (box.hat === hat.id ? ' absetzen' : ' aufsetzen')); b.id = 'hat-' + hat.id;
        b.addEventListener('click', function () { useHat(box.hat === hat.id ? null : hat.id); renderFinds(); $(b.id).focus(); });
        all.append(b);
      } else all.append(el('p', 'Hast du alle, bekommst du etwas für den Kopf: ' + hat.name + '.', 'kind'));
      ofKind(kind).forEach(function (f) {
        const li = el('li', '', has(f) ? 'card' : 'card unknown'), cv = el('canvas'), text = el('div');
        cv.setAttribute('aria-hidden', 'true'); view2d.findPicture(cv, f, has(f));
        text.append(el('h4', has(f) ? f.name : '???'), el('p', has(f) ? f.text : 'Wartet noch in: ' + LevelTools.EXAMPLES[ofKind(kind).indexOf(f)].title));
        li.append(cv, text); ul.append(li);
      });
      all.append(ul);
    });
  }

  /* ---------- Fortschritt ---------- */

  const LEVELS = LevelTools.EXAMPLES.map(function (e) {
    const parsed = LevelTools.parse(e.text);
    return { id: e.id, title: e.title, parsed: parsed, total: Progress.totals(parsed) };
  });
  /* Auch was gesammelt wurde, bevor es den Fortschritt gab, zählt mit. */
  function entriesOf(who) {
    const saved = store.get('lf_progress', who) || {}, have = findsOf(who), colors = tintsOf(who);
    return LEVELS.map((l, i) => Progress.merge(saved[l.id], {
      finds: HATS.filter((h) => have.indexOf(ofKind(h.kind)[i].name) >= 0).length,
      chests: colors.indexOf(TINTS[i + 1].id) >= 0 ? 1 : 0
    }));
  }
  const nowOf = (done) => ({ done: done, friends: G.friends, stars: G.stars, chests: G.chests, finds: G.finds, got: G.got });
  /* Wo das Kind in jedem Level steht ({ Level: G.save() }). Nach dem Gewinnen beginnt es wieder von vorn. */
  let over = false;
  function keepStand(done) {
    const all = store.get('lf_stand') || {}, id = LEVELS[sourceIndex].id;
    if (done) { if (!all[id]) return; delete all[id]; } else if (over || G.time < 2) return; else all[id] = G.save();
    store.set('lf_stand', all);
  }
  /* Das Schlossfest beginnt, wenn alle Levels geschafft sind. */
  function feastState() {
    const left = entriesOf().filter((e) => !e || !e.done).length;
    return { open: !left, seen: ((store.get('lf_progress') || {}).fest || {}).done === true, left: left, start: startFeast };
  }

  /* Beim Gewinnen, beim Verlassen und beim Schliessen der Seite. Eigene Levels zählen nicht. */
  function keepProgress(done) {
    if (source !== 'example' || !current) return;
    const now = nowOf(done);
    keepStand(done);
    if (!done && !Progress.found(now)) return;
    const all = store.get('lf_progress') || {}, id = LEVELS[sourceIndex].id;
    all[id] = Progress.merge(all[id], now);
    store.set('lf_progress', all);
  }
  window.addEventListener('pagehide', function () { if (!$('game').hidden) keepProgress(false); });

  /* ---------- Grafik: 3D, mit 2D als Rückfall ---------- */

  const QUALITY = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };
  const view2d = Render2D.create(canvas, G);
  let view = view2d, view3d = null, no3d = false, active = canvas, current = null;
  let quality = 'hoch', chosen = false, slow = 0, frames = 0, waitFrames = 0;
  const warmed = {};
  try { const q = localStorage.getItem('lf_quality'); if (QUALITY[q]) { quality = q; chosen = true; } } catch (e) { /* egal */ }

  /* Ein 3D-Renderer für Spiel und Lobby, sonst bräuchte es zwei Grafikspeicher. actor zeigt auf das, was gerade dran ist.
     In der Lobby steht die Kamera näher, damit man Laterne und Kopfschmuck gut sieht. */
  let guest = null, guestKey = '';
  const actor = new Proxy({}, { get: function (o, k) { return !guest ? G[k] : k === 'camBack' ? Math.min(1.35, guest.camBack) : guest[k]; } });
  const in2d = () => quality === 'niedrig' || no3d;
  /* take: Nummer der Aufnahme. Neue Aufnahme oder Stufe, oder das Spiel war dazwischen dran: neu laden. */
  function drawLobby(world, parsed, take, dt) {
    const v = in2d() || Render3D.THEMES.indexOf(parsed.theme) < 0 ? null : get3d(), key = take + quality;
    if (!v) return null;
    guest = world;
    try {
      if (guestKey !== key) { v.setQuality(quality); v.load(parsed); guestKey = key; warmed[parsed.theme + quality] = true; }
      v.tick(dt); v.render();
      return canvas3d;
    } catch (e) { console.error(e); no3d = true; view3d = null; return null; } finally { guest = null; }
  }
  function get3d() {
    if (view3d || no3d) return view3d;
    try {
      view3d = Render3D.create(canvas3d, actor, quality);
      canvas3d.addEventListener('webglcontextlost', function () { no3d = true; view3d = null; if (!$('game').hidden) showView(); });
    } catch (e) { no3d = true; }
    return view3d;
  }
  /* Geht in 3D etwas schief, spielt das Kind in 2D weiter. */
  function drop3d(e) {
    console.error(e);
    no3d = true; view3d = null;
    showView();
  }
  function showView() {
    guestKey = '';
    const want = quality !== 'niedrig' && Render3D.THEMES.indexOf(current.theme) >= 0 ? get3d() : null;
    if (active !== (want ? canvas3d : canvas)) exitLock();
    view = want || view2d;
    active = want ? canvas3d : canvas;
    canvas.hidden = !!want; canvas3d.hidden = !want;
    try {
      if (want) want.setQuality(quality);
      view.load(current);
    } catch (e) {
      if (!want) throw e;
      drop3d(e);
      return;
    }
    /* Beim ersten Mal braucht die Grafikkarte etwas Zeit. Solange zeigt das Spiel die Ladeanzeige. */
    const key = current.theme + quality;
    waitFrames = want && !warmed[key] ? 3 : 0;
    if (want) warmed[key] = true;
    $('loading').hidden = !waitFrames;
    slow = 0; frames = 0;
  }
  function setQuality(q) {
    quality = q;
    $('gfxBtn').textContent = 'Grafik: ' + QUALITY[q];
    if (current && !$('game').hidden) showView();
  }
  function keepQuality(q) {
    chosen = true; setQuality(q);
    try { localStorage.setItem('lf_quality', q); } catch (e) { /* egal */ }
  }
  function cycleQuality() {
    const list = Object.keys(QUALITY);
    keepQuality(list[(list.indexOf(quality) + 1) % list.length]);
    G.note(view === view2d && quality !== 'niedrig' ? 'Hier gibt es nur die einfache Grafik.' : 'Grafik: ' + QUALITY[quality]);
  }
  /* Ruckelt es, schaltet das Spiel selbst eine Stufe herunter. Eine eigene Wahl bleibt. */
  function watchSpeed(sec) {
    if (chosen || (playing ? view === view2d : in2d()) || sec > 0.5) return;
    slow += sec;
    if (++frames < 90) return;
    if (slow / frames > 1 / 24) setQuality(quality === 'hoch' ? 'mittel' : 'niedrig');
    slow = 0; frames = 0;
  }

  let titleTimer = 0, toFeast = false;
  /* stand: Hier hat das Kind letztes Mal aufgehört. */
  function loadLevel(parsed, stand) {
    /* Beispiele werden von Level zu Level kniffliger, ausser sie nennen ihre Stufe selbst. Eigene Levels sind mittel. */
    const ex = source === 'example' ? LevelTools.EXAMPLES[sourceIndex] : null;
    G.load(parsed, !ex ? 1 : ex.level === undefined ? sourceIndex : ex.level, ex ? sourceIndex : 0);
    const back = !!stand && G.restore(stand), feast = source === 'fest', friends = met();
    if (feast) G.startFeast(GameLogic.FRIENDS.map((f) => f.name).filter((n) => friends[n] > 0), LevelTools.FEAST.middle);
    newFriends = []; newFinds = [];
    current = parsed;
    showView();
    $('win').hidden = true;
    $('ask').hidden = true; $('pause').hidden = true;
    bubble.hidden = true;
    $('compass').hidden = !G.showExit;
    $('hudTitle').textContent = parsed.name;
    $('hudTitle').hidden = false;
    clearTimeout(titleTimer);
    titleTimer = setTimeout(function () { $('hudTitle').hidden = true; }, 4000);
    setTimeout(function () {
      if (!playing) return;
      if (feast) G.say('Funki', G.ghosts.length ? 'Alle deine Freunde sind da! Nur der grosse Leuchter ist noch dunkel. Komm mit mir in die Mitte!' : 'Willkommen beim Schlossfest! Der grosse Leuchter ist noch dunkel. Komm mit mir in die Mitte! Geister, die du im Schloss findest, feiern beim nächsten Mal mit.', 7500);
      else if (back) G.say('Funki', 'Da bist du ja wieder! Wir machen dort weiter, wo du aufgehört hast.', 4500);
      else G.say('Funki', 'Hallo! ' + (TOUCH ? 'Schieb den goldenen Kreis, dann läufst du. Wisch im Bild, um dich zu drehen.' : 'Mit W A S D oder den Pfeilen läufst du.') + ' Leuchte die Geister an, dann werden sie deine Freunde.', 7500);
    }, 400);
  }

  /* Am Ausgang fehlt noch etwas: Das Spiel hält an und fragt, ob das Kind schon gehen will. */
  function askLeave(here) {
    playing = false;
    /* Was das Kind bei einem früheren Besuch gefunden hat, fehlt nicht mehr. */
    let open = here;
    if (source === 'example') {
      const o = Progress.lacking(Progress.merge(entriesOf()[sourceIndex], nowOf(false)), LEVELS[sourceIndex].total);
      open = { ghosts: o.friends, stars: o.stars, chests: o.chests, finds: o.finds };
      if (!open.ghosts && !open.stars && !open.chests && !open.finds) { finishLevel(); return; }
    }
    exitLock();
    G.releaseKeys();
    const n = (count, one, many) => (count ? [count === 1 ? one : count + ' ' + many] : []);
    const list = [].concat(n(open.ghosts, 'ein Geist', 'Geister'), n(open.stars, 'ein Stern', 'Sterne'), n(open.chests, 'eine Truhe', 'Truhen'), n(open.finds, 'ein Fundstück', 'Fundstücke'));
    const end = list.pop();
    $('askText').textContent = 'Im Dunkeln wartet noch etwas auf dich: ' + (list.length ? list.join(', ') + ' und ' : '') + end + '.';
    updateHud();
    $('ask').hidden = false;
    $('askStay').focus();
  }
  function stay() {
    $('ask').hidden = true;
    G.releaseKeys();
    playing = true;
    G.note('Gut, wir suchen weiter! Komm einfach wieder zum Tor.', 4000);
  }

  /* Esc hält an und fragt, damit ein falscher Tastendruck nichts verliert. */
  function pause() {
    playing = false;
    exitLock();
    G.releaseKeys();
    $('pauseText').textContent = source === 'example' ? 'Gehst du ins Menü, geht es später genau hier weiter.' : 'Gehst du ins Menü, beginnt es beim nächsten Mal von vorn.';
    $('hudTitle').hidden = true;
    $('pause').hidden = false;
    $('pauseGo').focus();
  }
  function unpause() { $('pause').hidden = true; G.releaseKeys(); playing = true; }

  function finishLevel() {
    const walls = G.slabs.filter((s) => !s.gap);
    playing = false;
    keepProgress(true);
    over = true;
    if (source === 'fest') { const all = store.get('lf_progress') || {}; all.fest = { done: true }; store.set('lf_progress', all); }
    $('ask').hidden = true;
    exitLock();
    music.quiet();
    sfx.win();
    $('winTitle').textContent = 'Geschafft!';
    $('winText').textContent = 'Freunde: ' + G.friends + ' von ' + G.ghosts.length + '. Sterne: ' + G.stars + ' von ' + G.starTotal + '.' +
      (G.chestTotal ? ' Truhen: ' + G.chests + ' von ' + G.chestTotal + '.' : '') +
      (G.findTotal ? ' Fundstücke: ' + G.finds + ' von ' + G.findTotal + '.' : '') +
      (walls.length ? ' Geheimwände: ' + walls.filter((s) => s.open >= 1).length + ' von ' + walls.length + '.' : '');
    const fresh = newFriends.concat(newFinds);
    $('winNew').hidden = !fresh.length;
    $('winNew').textContent = 'Neu in deiner Sammlung: ' + fresh.join(', ');
    const nextBtn = $('winNext');
    const party = feastState();
    toFeast = source === 'example' && party.open && !party.seen;
    nextBtn.textContent = toFeast ? 'Zum Schlossfest' : 'Nächstes Level';
    nextBtn.hidden = !toFeast && !(source === 'example' && sourceIndex < LevelTools.EXAMPLES.length - 1);
    if (source === 'fest') {
      $('winTitle').textContent = 'Danke, Laternenkind!';
      $('winText').textContent = 'Das Schloss ist wieder hell. ' + (G.ghosts.length === GameLogic.FRIENDS.length ? 'Alle Geister haben mit dir gefeiert.' : 'Es feierten ' + G.ghosts.length + ' von ' + GameLogic.FRIENDS.length + ' Geistern. Findest du die anderen auch noch?');
    }
    $('winEdit').hidden = source !== 'custom';
    $('win').hidden = false;
  }

  function updateHud() {
    showHelper();
    const oil = Math.round(G.oil / G.OIL_MAX * 100), label = 'Helles Licht, Öl ' + Math.ceil(oil / 10) * 10 + ' Prozent';
    $('oilRing').setAttribute('stroke-dasharray', oil + ' 100');
    $('lampBtn').setAttribute('aria-pressed', String(G.lightLvl === 1));
    if ($('lampBtn').getAttribute('aria-label') !== label) $('lampBtn').setAttribute('aria-label', label);
    $('hudKeys').textContent = String(G.keyCount);
    $('hudFriends').textContent = G.friends + '/' + G.ghosts.length;
    $('hudStars').textContent = G.stars + '/' + G.starTotal;
    $('hudFindBox').hidden = !G.findTotal;
    $('hudFinds').textContent = G.finds + '/' + G.findTotal;
    $('camBtn').textContent = G.third ? 'Schulterblick' : 'Ego-Sicht';
    $('speedBtn').textContent = 'Tempo: ' + G.speedName;
    if (G.showExit) {
      const rel = Math.atan2(G.exitPos[1] - G.py, G.exitPos[0] - G.px) - G.ang;
      $('compassArrow').style.transform = 'rotate(' + (rel * 180 / Math.PI).toFixed(0) + 'deg)';
    }
  }

  /* Der Begleiter steht mit Bild und Namen oben. Antippen oder Taste B ruft den nächsten Freund. */
  let shown = null;
  function showHelper() {
    const g = G.helper;
    if (g === shown) return;
    shown = g; $('helperBtn').hidden = !g;
    if (!g) return;
    view2d.portrait($('helperPic'), g.type, true); $('helperName').textContent = g.name;
    $('helperBtn').setAttribute('aria-label', 'Begleiter: ' + g.name + ', ' + KIND[g.type] + '. Nächsten Freund rufen');
  }
  function callHelper() { G.nextHelper(); showHelper(); }

  /* ---------- Schleife ---------- */

  let last = 0, hudTick = 0;
  function step(dt) {
    G.update(dt);
    if (playing) { view.tick(dt); view.render(); }
  }
  /* Ein Fehler in einem Bild darf die Schleife nicht anhalten, sonst bleibt das Bild bis zum Neuladen schwarz. */
  function frame(ts) {
    requestAnimationFrame(frame);
    lobby.tick(ts);
    try { drawFrame(ts); } catch (e) { if (view === view2d) console.error(e); else drop3d(e); }
  }
  function drawFrame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    if (playing || lobby.open()) watchSpeed((ts - last) / 1000);
    last = ts;
    if (waitFrames > 0 && !$('game').hidden) {
      /* Erst muss die Anzeige auf dem Bildschirm sein, dann wird vorbereitet. */
      if (--waitFrames === 0) { view.warm(); $('loading').hidden = true; }
      return;
    }
    if (playing && UPRIGHT.matches) G.releaseKeys();
    else if (playing) {
      step(dt);
      if (playing) { if ((hudTick++ % 3) === 0) updateHud(); }
    } else if (G.map.length && !$('game').hidden) {
      view.render();
    }
  }

  /* ---------- Eingabe ---------- */

  const KEYMAP = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    q: 'sl', Q: 'sl', e: 'sr', E: 'sr'
  };

  const keys = G.keys;
  /* Tempo und Blick gelten wie Ton und Grafik für das ganze Gerät. */
  try {
    const s = localStorage.getItem('lf_speed');
    if (/^[0-2]$/.test(s)) G.speed = Number(s);
    if (localStorage.getItem('lf_cam') === 'ego') G.third = false;
  } catch (e) { /* egal */ }
  function setCam(third) { G.third = third; try { localStorage.setItem('lf_cam', third ? 'schulter' : 'ego'); } catch (e) { /* egal */ } }
  function setSpeed(i) { G.speed = i; try { localStorage.setItem('lf_speed', String(i)); } catch (e) { /* egal */ } }
  function toggleCam() { setCam(!G.third); }
  function cycleSpeed() { setSpeed((G.speed + 1) % G.SPEEDS.length); updateHud(); G.note('Tempo: ' + G.speedName); }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('game').hidden && !$('ask').hidden) { stay(); e.preventDefault(); return; }
    if (e.key === 'Escape' && !$('game').hidden && !$('pause').hidden) { unpause(); e.preventDefault(); return; }
    if (!playing) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    const k = KEYMAP[e.key];
    if (k) { keys[k] = true; e.preventDefault(); return; }
    if (e.key === '1') G.setLight(0);
    else if (e.key === '2') G.setLight(1);
    else if (e.key === 'v' || e.key === 'V') toggleCam();
    else if (e.key === 't' || e.key === 'T') cycleSpeed();
    else if (e.key === 'g' || e.key === 'G') cycleQuality();
    else if (e.key === 'l' || e.key === 'L') cycleTint();
    else if (e.key === 'h' || e.key === 'H') greet();
    else if (e.key === 'r' || e.key === 'R') G.repeat();
    else if (e.key === 'b' || e.key === 'B') callHelper();
    else if (e.key === 'f' || e.key === 'F') toggleFull();
    else if (e.key === 'm' || e.key === 'M') cycleSound();
    else if (e.key === 'Escape') pause();
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { G.releaseKeys(); });

  /* Wer steht an dieser Stelle im Bild? nx, ny von 0 bis 1. Liefert einen Geist, { mirror }, { animal }, 'funki' oder null. */
  function pick(nx, ny) {
    let best = null, bestD = 1;
    const test = function (who, x, y, h, r, seen) {
      const p = view.project(x, y, h);
      if (!p || !(seen || G.sees(x, y))) return;
      /* Auch weit entfernte Geister sollen sich mit einem Kinderfinger treffen lassen. */
      const d = Math.hypot((nx - p.x) * 16 / 9, ny - p.y) / Math.max(0.07, p.size * r);
      if (d < bestD) { bestD = d; best = who; }
    };
    G.ghosts.forEach((g) => test(g, g.x, g.y, 0.35 + g.hopH, 0.42));
    if (!best && G.light && !G.light.solved) G.light.mirrors.forEach((m) => test({ mirror: m }, m.x + 0.5, m.y + 0.5, 0.5, 0.35, G.seesPost(m)));
    if (!best) G.animals.forEach((a) => test({ animal: a }, a.x, a.y, a.h + 0.1, 0.2));
    if (!best) test('funki', G.funki.x, G.funki.y, G.funki.h, 0.2);
    return best;
  }
  /* Antippen oder Klicken. Liefert true, wenn etwas getroffen wurde. */
  function tap(e, canvas) {
    const b = bubble.getBoundingClientRect(), r = canvas.getBoundingClientRect();
    if (!bubble.hidden && e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom) { G.hush(); return true; }
    const who = pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    if (who === 'funki') G.repeat(); else if (who && who.mirror) G.tapMirror(who.mirror); else if (who && who.animal) G.pet(who.animal); else if (who) G.talk(who);
    return !!who;
  }
  /* Taste H: der Geist vor dem Kind, sonst ein Tier in der Nähe */
  function greet() {
    const g = G.facing();
    if (g) { G.talk(g); return; }
    const ahead = (a) => { const dx = a.x - G.px, dy = a.y - G.py, d = Math.hypot(dx, dy); return d < 3 && (dx * G.dirX + dy * G.dirY) / (d || 1) > 0.75 && G.sees(a.x, a.y) ? d : 99; };
    const a = G.animals.slice().sort((p, q) => ahead(p) - ahead(q))[0];
    if (a && ahead(a) < 3) G.pet(a); else G.note('Hier ist gerade niemand vor dir.');
  }

  let drag = null, dragId = null, moved = 0, locked = false;
  function exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (x) { /* egal */ } }
  document.addEventListener('pointerlockchange', function () {
    locked = document.pointerLockElement === active;
    $('mouseHint').textContent = locked ? 'Maus-Steuerung an. Esc beendet sie.' : 'Klick ins Bild: Maus-Steuerung. Oder mit gedrückter Maustaste ziehen.';
  });
  document.addEventListener('pointerlockerror', function () {
    locked = false;
    $('mouseHint').textContent = 'Maus-Steuerung geht hier nicht. Zieh mit gedrückter Maustaste.';
  });
  if (TOUCH) {
    $('mouseHint').textContent = 'Schieb den goldenen Kreis zum Laufen. Wisch im Bild, um dich umzuschauen.';
  }
  [canvas, canvas3d].forEach(function (canvas) {
  canvas.addEventListener('pointerdown', function (e) {
    /* Nur ein Finger dreht. Ein zweiter im Bild ändert nichts. */
    if (drag !== null && e.pointerId !== dragId) return;
    drag = e.clientX; dragId = e.pointerId; moved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!playing) return;
    if (locked) { G.ang += e.movementX * 0.0022; return; }
    if (drag === null || e.pointerId !== dragId) return;
    /* Mit dem Finger: einmal über das ganze Bild wischen dreht einmal rundherum. */
    G.ang += (e.clientX - drag) * (e.pointerType === 'mouse' ? 0.004 : 2 * Math.PI / canvas.clientWidth);
    moved += Math.abs(e.clientX - drag);
    drag = e.clientX;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (e.pointerId !== dragId) return;
    const wasClick = drag !== null && moved < (e.pointerType === 'mouse' ? 4 : 12);
    drag = null;
    if (wasClick && playing) {
      if (locked) { const g = G.facing(); if (g) G.talk(g); return; }
      if (tap(e, canvas)) return;
    }
    if (wasClick && e.pointerType === 'mouse' && playing && !locked) {
      try {
        const r = canvas.requestPointerLock();
        if (r && r.catch) r.catch(function () { $('mouseHint').textContent = 'Maus-Steuerung geht hier nicht. Zieh mit gedrückter Maustaste.'; });
      } catch (x) { /* egal */ }
    }
  });
  canvas.addEventListener('pointercancel', function (e) { if (e.pointerId === dragId) drag = null; });
  });

  document.querySelectorAll('[data-k]').forEach(function (b) {
    const k = b.getAttribute('data-k');
    const on = function (e) { keys[k] = true; b.classList.add('on'); e.preventDefault(); };
    const off = function () { keys[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointerleave', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    // Safari öffnet sonst beim langen Drücken Lupe und Textauswahl
    b.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* Joystick für den Finger. In der Mitte und knapp neben der Geraden passiert nichts, so läuft man leicht geradeaus. */
  (function () {
    const el = $('stick'), knob = $('knob');
    let id = null;
    const soft = (v, dead) => Math.sign(v) * Math.max(0, Math.abs(v) - dead) / (1 - dead);
    function move(e) {
      if (e.pointerId !== id) return;
      const r = el.getBoundingClientRect(), reach = r.width * 0.36;
      let x = (e.clientX - r.left - r.width / 2) / reach, y = (e.clientY - r.top - r.height / 2) / reach;
      const d = Math.max(1, Math.hypot(x, y));
      x /= d; y /= d;
      knob.style.transform = 'translate(' + x * reach + 'px,' + y * reach + 'px)';
      G.stick.x = soft(x, 0.3); G.stick.y = -soft(y, 0.2);
    }
    function end(e) {
      if (e.pointerId !== id) return;
      id = null; knob.style.transform = '';
      G.stick.x = G.stick.y = 0;
    }
    el.addEventListener('pointerdown', function (e) {
      if (id !== null) return;
      id = e.pointerId;
      try { el.setPointerCapture(id); } catch (x) { /* egal */ }
      move(e); e.preventDefault();
    });
    el.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, end));
    el.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  })();
  // Langes Drücken gilt auf dem Tablet als Rechtsklick: im Spiel kein Kontextmenü
  $('game').addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- Vollbild ---------- */

  /* Die Klasse füllt das Fenster, auch wo der Browser kein echtes Vollbild erlaubt (iPhone).
     wantFull merkt sich die Wahl, damit das nächste Level wieder gross startet. Auf dem Handy von Anfang an. */
  let wantFull = PHONE;
  const fullElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  function setFull(want) {
    const el = $('game');
    el.classList.toggle('full', want);
    $('fullBtn').textContent = want ? 'Vollbild aus' : 'Vollbild';
    $('fullBtn').setAttribute('aria-pressed', String(want));
    try {
      if (want && !fullElement()) {
        const ask = el.requestFullscreen || el.webkitRequestFullscreen;
        const r = ask && ask.call(el);
        if (r && r.then) r.then(function () { return TOUCH && screen.orientation.lock('landscape'); }).catch(function () { /* geht hier nicht */ });
      } else if (!want && fullElement()) {
        const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        if (r && r.catch) r.catch(function () { /* egal */ });
      }
    } catch (x) { /* egal */ }
  }
  function toggleFull() { wantFull = !wantFull; setFull(wantFull); }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (name) {
    document.addEventListener(name, function () {
      if (!fullElement() && $('game').classList.contains('full')) { wantFull = false; setFull(false); }
    });
  });
  $('fullBtn').addEventListener('click', toggleFull);

  /* ---------- Menü und Editor ---------- */

  const VIEWS = ['menu', 'dress', 'settings', 'players', 'collection', 'mine', 'help', 'editor', 'game'];
  function show(view) {
    VIEWS.forEach((v) => { $(v).hidden = v !== view; });
    if (view === 'menu') $('toCollection').textContent = 'Deine Sammlung (' + (known() + box.have.length) + ' von ' + (GameLogic.FRIENDS.length + FINDS.length) + ')';
    if (view === 'mine') renderMine();
    lobby.refresh(view);
    /* Ein ausgeblendetes Spiel im Vollbild schluckt jeden Klick. Darum endet beides hier. */
    if (view !== 'game') { setFull(false); music.stop(); }
  }

  function startParsed(parsed, src, idx, stand) {
    source = src; sourceIndex = idx || 0; over = false;
    show('game');
    if (wantFull) setFull(true);
    playing = true;
    G.releaseKeys();
    loadLevel(parsed, stand);
    playMusic();
    updateHud();
    active.scrollIntoView({ block: 'nearest' });
  }

  function backToMenu() {
    playing = false;
    exitLock();
    G.releaseKeys();
    keepProgress(false);
    show(source === 'custom' ? 'editor' : source === 'mine' ? 'mine' : 'menu');
    if (source === 'custom') refreshEditor();
  }

  /* resume: dort weiter, wo das Kind aufgehört hat. Sonst von vorn, der alte Stand ist dann weg. */
  function startExample(i, resume) {
    const parsed = LevelTools.parse(LevelTools.EXAMPLES[i].text), all = store.get('lf_stand') || {}, id = LEVELS[i].id, stand = resume ? all[id] : null;
    if (!stand && all[id]) { delete all[id]; store.set('lf_stand', all); }
    startParsed(parsed, 'example', i, stand);
  }
  function startFeast() { startParsed(LevelTools.parse(LevelTools.FEAST.text), 'fest', 0); }
  function again() {
    if (source === 'custom') { if (customParsed) startParsed(customParsed, 'custom', 0); }
    else if (source === 'mine') startParsed(current, 'mine', 0);
    else if (source === 'fest') startFeast();
    else startExample(sourceIndex);
  }

  function summary(who) {
    const done = entriesOf(who).filter((e) => e.done).length, n = known(who) + findsOf(who).length;
    return done || n ? done + ' von ' + LEVELS.length + ' Levels geschafft, ' + n + ' in der Sammlung' : 'Noch ganz neu';
  }
  const lobby = Lobby.create({
    start: (i) => startExample(i, true), feast: feastState,
    home: function () { show('menu'); $('playerBtn').focus(); },
    portrait: view2d.portrait, draw3d: drawLobby,
    levels: function () { const e = entriesOf(); return LEVELS.map((l, i) => Object.assign({ entry: e[i] }, l)); },
    look: () => ({ tint: tints.use, hat: box.hat }),
    tints: () => TINTS.map((t, i) => ({
      name: t.name, css: tintCss(t), have: !i || tints.have.indexOf(t.id) >= 0, on: tints.use === t.id, use: () => useTint(t.id),
      hint: i ? 'Truhe in «' + LEVELS[i - 1].parsed.name + '»' : ''
    })),
    hats: () => [{ name: 'Nur die Mütze', have: true, on: !box.hat, use: () => useHat(null) }].concat(HATS.map((h) => ({
      name: h.name, have: earned(h), on: box.hat === h.id, use: () => useHat(h.id),
      hint: 'Finde alle ' + SORT[h.kind][1] + ' (' + ofKind(h.kind).filter(has).length + ' von ' + ofKind(h.kind).length + ')'
    }))),
    settings: () => [
      { name: 'Ton', options: Object.keys(SOUND).map((s) => ({ text: SOUND[s], on: sound === s, use: () => setSound(s) })) },
      { name: 'Grafik', options: Object.keys(QUALITY).map((q) => ({ text: QUALITY[q], on: quality === q, use: () => keepQuality(q) })) },
      { name: 'Tempo', options: G.SPEEDS.map((s, i) => ({ text: s, on: G.speed === i, use: () => setSpeed(i) })) },
      { name: 'Blick', options: [true, false].map((t) => ({ text: t ? 'Schulterblick' : 'Ego-Sicht', on: G.third === t, use: () => setCam(t) })) }
    ],
    players: () => PLAYERS.map((p, i) => ({
      name: p.name, type: p.type, on: i === player, text: summary(i), empty: !OWN.some((k) => store.get(k, i)),
      use: () => choosePlayer(i), clear: function () { store.clear(i); if (i === player) loadPlayer(); }
    }))
  });

  const ta = $('lvltext');
  const st = $('senttext');
  const asciiOut = $('asciiOut');
  const msgBox = $('editMsgs');
  const prev = $('preview');
  let edMode = 'saetze';
  let customParsed = null;
  let genToken = 0;
  const PREV_COL = {
    '#': '#4a4f78', B: '#8a5a30', '.': '#1a1a30', S: '#46c28a', E: '#ffd36b', K: '#f5c542', D: '#a0642d',
    O: '#e08a1e', '*': '#ffe27a', '1': '#6fa8ff', '2': '#ff7ab8', '3': '#6fe0a0', T: '#b06a2c', M: '#7a5ad0', L: '#b04a80', F: '#2f7f8a', '%': '#7a6fb0', Q: '#8fa8e0', R: '#5f9fc0', Z: '#c9a640', '4': '#4aa8c8', '5': '#8a60c8', '6': '#c85a9a', X: '#3f78b8', G: '#9a7a20', P: '#2f7f58'
  };

  function activeText() { return edMode === 'saetze' ? st.value : ta.value; }

  function showMsgs(errors, warnings) {
    msgBox.textContent = '';
    const add = function (cls, text) {
      const p = document.createElement('p');
      p.className = cls; p.textContent = text; msgBox.appendChild(p);
    };
    if (errors.length) errors.forEach((m) => add('err', m));
    else add('ok', 'Das Level ist in Ordnung und lösbar.');
    warnings.forEach((m) => add('warn', m));
  }

  function drawPreview(parsed) {
    const pc = prev.getContext('2d');
    if (!parsed || !parsed.rows || !parsed.rows.length) { pc.clearRect(0, 0, prev.width, prev.height); return; }
    const cell = Math.max(6, Math.min(16, Math.floor(320 / parsed.w), Math.floor(260 / parsed.h)));
    prev.width = parsed.w * cell; prev.height = parsed.h * cell;
    pc.font = Math.floor(cell * 0.8) + 'px sans-serif';
    pc.textAlign = 'center'; pc.textBaseline = 'middle';
    for (let y = 0; y < parsed.h; y++) for (let x = 0; x < parsed.w; x++) {
      const c = parsed.rows[y].charAt(x);
      pc.fillStyle = PREV_COL[c] || '#000';
      pc.fillRect(x * cell, y * cell, cell, cell);
      if (c !== '#' && c !== '.' && c !== 'B' && cell >= 9) {
        pc.fillStyle = (c === 'E' || c === 'K' || c === '*' || c === 'S') ? '#1a1a30' : '#ffffff';
        pc.fillText(c, x * cell + cell / 2, y * cell + cell / 2 + 1);
      }
    }
  }

  function applyResult(res) {
    customParsed = res.ok && res.parsed ? res.parsed : null;
    showMsgs(res.errors, res.warnings);
    drawPreview(res.parsed);
    if (edMode === 'saetze') asciiOut.value = res.ascii || '';
  }

  function refreshEditor() {
    const token = ++genToken;
    if (edMode === 'zeichen') {
      const p = LevelTools.parse(ta.value);
      p.parsed = p;
      applyResult(p);
      return Promise.resolve(p);
    }
    return SentenceLang.describe(st.value).then(function (res) {
      if (token === genToken) applyResult(res);
      return res;
    });
  }

  let prevTimer = 0;
  function scheduleRefresh() { clearTimeout(prevTimer); prevTimer = setTimeout(refreshEditor, 200); }
  ta.addEventListener('input', scheduleRefresh);
  st.addEventListener('input', scheduleRefresh);

  function renderTemplates() {
    const box = $('exTemplates');
    box.textContent = '';
    const add = function (label, text, target) {
      const b = document.createElement('button');
      b.className = 'ghost'; b.textContent = label;
      b.addEventListener('click', function () { target.value = text; refreshEditor(); });
      box.appendChild(b);
    };
    if (edMode === 'saetze') SentenceLang.EXAMPLES.forEach(function (e) { add('Vorlage: ' + e.title, e.text, st); });
    else LevelTools.EXAMPLES.forEach(function (e) { add('Vorlage: ' + e.title.replace(/^.*?: /, ''), e.text, ta); });
  }

  function setMode(m) {
    edMode = m;
    $('modeS').setAttribute('aria-pressed', String(m === 'saetze'));
    $('modeC').setAttribute('aria-pressed', String(m === 'zeichen'));
    $('sentPane').hidden = m !== 'saetze';
    $('sentHelp').hidden = m !== 'saetze';
    $('asciiPanel').hidden = m !== 'saetze';
    $('charPane').hidden = m !== 'zeichen';
    $('charHelp').hidden = m !== 'zeichen';
    renderTemplates();
    return refreshEditor();
  }

  function saved() {
    try {
      const l = JSON.parse(localStorage.getItem('lf_levels') || '[]');
      return Array.isArray(l) ? l.filter((it) => it && typeof it.text === 'string') : [];
    } catch (e) { return []; }
  }
  function openSaved(it) {
    const m = it.mode === 'saetze' ? 'saetze' : 'zeichen';
    (m === 'saetze' ? st : ta).value = it.text;
    setMode(m);
  }
  /* Gespeicherte Levels im Menü. Hat eines noch Fehler, geht es im Editor auf, wo die Hinweise stehen. */
  function playSaved(it) {
    const r = it.mode === 'saetze' ? SentenceLang.compile(it.text) : LevelTools.parse(it.text);
    const parsed = it.mode === 'saetze' ? r.parsed : r;
    if (r.ok && parsed) { startParsed(parsed, 'mine', 0); return; }
    $('toEditor').click();
    openSaved(it);
  }
  function renderMine() {
    const box = $('mineBtns'), list = saved();
    box.textContent = '';
    $('mineBox').hidden = !list.length;
    list.forEach(function (it) {
      const b = document.createElement('button');
      b.className = 'big'; b.textContent = it.name || 'Level';
      b.addEventListener('click', function () { playSaved(it); });
      box.appendChild(b);
    });
  }
  function renderSaved() {
    const box = $('savedList');
    box.textContent = '';
    const list = saved();
    if (!list.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Noch nichts gespeichert.'; box.appendChild(p); return; }
    list.forEach(function (it, i) {
      const row = document.createElement('div'); row.className = 'saved-row';
      const b = document.createElement('button');
      b.textContent = it.name + (it.mode === 'saetze' ? ' (Sätze)' : ' (Zeichen)');
      b.addEventListener('click', function () { openSaved(it); });
      const x = document.createElement('button'); x.textContent = 'Löschen'; x.className = 'ghost';
      x.addEventListener('click', function () {
        const l = saved(); l.splice(i, 1);
        try { localStorage.setItem('lf_levels', JSON.stringify(l)); } catch (e) { /* egal */ }
        renderSaved();
      });
      row.appendChild(b); row.appendChild(x); box.appendChild(row);
    });
  }

  function legend() {
    const box = $('legend');
    const rows = [
      ['#', 'Wand'], ['B', 'Regal'], ['%', 'Geheimwand'], ['.', 'Boden'], ['S', 'Start'], ['E', 'Ausgang'], ['K', 'Schlüssel'],
      ['D', 'Tür'], ['O', 'Öl'], ['*', 'Stern'], ['T', 'Truhe'], ['M', 'Magiekristall'], ['L', 'Leuchtblume'], ['F', 'Leuchtfalter'], ['1', 'Flüsterer'], ['2', 'Hüpfer'], ['3', 'Schüchterner'],
      ['X', 'Lichttor'], ['4', 'Klangkristall klein'], ['5', 'Klangkristall mittel'], ['6', 'Klangkristall gross'], ['Q', 'Mondlampe'], ['R', 'Drehspiegel'], ['Z', 'Lichtkristall'],
      ['G', 'Gitter'], ['P', 'Spalt']
    ];
    rows.forEach(function (r) {
      const li = document.createElement('li');
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = PREV_COL[r[0]];
      sw.textContent = r[0];
      sw.style.color = ['E', 'K', '*', 'S'].indexOf(r[0]) >= 0 ? '#1a1a30' : '#fff';
      li.appendChild(sw); li.appendChild(document.createTextNode(' ' + r[1]));
      box.appendChild(li);
    });
  }

  function copyText(text, okMsg) {
    const done = function (m) { $('copyMsg').textContent = m; setTimeout(function () { $('copyMsg').textContent = ''; }, 3500); };
    const fallback = function () { (edMode === 'saetze' ? st : ta).select(); done('Markiere den Text und kopiere ihn von Hand.'); };
    try {
      navigator.clipboard.writeText(text).then(function () { done(okMsg); }, fallback);
    } catch (e) { fallback(); }
  }

  const PAGES = { dress: 'toDress', settings: 'toSettings', players: 'playerBtn', collection: 'toCollection', mine: 'toMine', help: 'toHelp' };
  function tab(finds) {
    $('gallery').hidden = finds; $('finds').hidden = !finds;
    $('tabFriends').setAttribute('aria-pressed', String(!finds)); $('tabFinds').setAttribute('aria-pressed', String(finds));
    if (finds) renderFinds(); else renderGallery();
  }
  function wireUi() {
    document.body.classList.toggle('touch', TOUCH);
    /* Seiten der Lobby: zurück mit «Zurück» oder Esc, der Fokus kommt wieder auf den Knopf. */
    Object.keys(PAGES).forEach(function (view) {
      $(PAGES[view]).addEventListener('click', function () { if (view === 'collection') tab(false); show(view); $(view + 'Back').focus(); window.scrollTo(0, 0); });
      $(view + 'Back').addEventListener('click', function () { show('menu'); $(PAGES[view]).focus(); });
    });
    window.addEventListener('keydown', function (e) {
      const view = e.key === 'Escape' && Object.keys(PAGES).find((v) => !$(v).hidden);
      if (view && !e.defaultPrevented) { e.preventDefault(); $(view + 'Back').click(); }
    });
    $('soundBtn').addEventListener('click', cycleSound);
    $('soundBtn').textContent = SOUND[sound];
    $('tabFriends').addEventListener('click', () => tab(false));
    $('tabFinds').addEventListener('click', () => tab(true));
    $('toEditor').addEventListener('click', function () {
      source = 'custom';
      show('editor');
      if (!ta.value.trim()) ta.value = LevelTools.TEMPLATE;
      if (!st.value.trim()) st.value = SentenceLang.EXAMPLES[0].text;
      setMode(edMode);
      renderSaved();
    });
    $('modeS').addEventListener('click', function () { setMode('saetze'); });
    $('modeC').addEventListener('click', function () { setMode('zeichen'); });
    $('edBack').addEventListener('click', function () { show('mine'); $('toEditor').focus(); });
    $('edTest').addEventListener('click', function () {
      refreshEditor().then(function (r) {
        if (r.ok && r.parsed) startParsed(r.parsed, 'custom', 0);
        else msgBox.scrollIntoView({ block: 'nearest' });
      });
    });
    $('edTemplate').addEventListener('click', function () {
      if (edMode === 'saetze') st.value = SentenceLang.TEMPLATE; else ta.value = LevelTools.TEMPLATE;
      refreshEditor();
    });
    $('edToChars').addEventListener('click', function () {
      if (asciiOut.value.trim()) ta.value = asciiOut.value;
      setMode('zeichen');
    });
    $('edCopy').addEventListener('click', function () { copyText(activeText(), 'Text kopiert. Schick ihn jemandem, der ihn hier einfügt.'); });
    $('edSave').addEventListener('click', function () {
      const text = activeText();
      const nm = /^\s*(?:name|titel)\s*:\s*(.+)$/im.exec(text);
      const entry = { name: nm ? nm[1].trim().slice(0, 40) : 'Level', text: text, mode: edMode };
      const l = saved();
      const idx = l.findIndex((x) => x.name === entry.name && x.mode === entry.mode);
      if (idx >= 0) l[idx] = entry; else l.push(entry);
      try { localStorage.setItem('lf_levels', JSON.stringify(l.slice(-20))); $('copyMsg').textContent = 'Gespeichert in diesem Browser.'; }
      catch (e) { $('copyMsg').textContent = 'Speichern geht hier nicht. Kopiere den Text stattdessen.'; }
      setTimeout(function () { $('copyMsg').textContent = ''; }, 3500);
      renderSaved();
    });
    $('menuBtn').addEventListener('click', backToMenu);
    $('turnMenu').addEventListener('click', backToMenu);
    $('tintBtn').addEventListener('click', cycleTint);
    $('again').addEventListener('click', G.repeat);
    $('camBtn').addEventListener('click', toggleCam);
    $('speedBtn').addEventListener('click', cycleSpeed);
    $('gfxBtn').addEventListener('click', cycleQuality);
    $('gfxBtn').textContent = 'Grafik: ' + QUALITY[quality];
    $('muteBtn').addEventListener('click', cycleSound);
    $('muteBtn').textContent = SOUND[sound];
    $('helperBtn').addEventListener('click', callHelper);
    $('lampBtn').addEventListener('click', function () { G.setLight(G.lightLvl ? 0 : 1); updateHud(); });
    $('askStay').addEventListener('click', stay);
    $('askLeave').addEventListener('click', finishLevel);
    $('winAgain').addEventListener('click', again);
    $('pauseGo').addEventListener('click', unpause);
    $('pauseAgain').addEventListener('click', again);
    $('pauseMenu').addEventListener('click', backToMenu);
    $('winNext').addEventListener('click', function () { if (toFeast) startFeast(); else startExample(sourceIndex + 1, true); });
    $('winEdit').addEventListener('click', function () { backToMenu(); });
    $('winMenu').addEventListener('click', function () { show(source === 'mine' ? 'mine' : 'menu'); });
    legend();
  }

  wireUi();
  show('menu');
  requestAnimationFrame(frame);

  /* Für Tests */
  window.__lf = {
    state: function () { return { px: G.px, py: G.py, ang: G.ang, oil: G.oil, keys: G.keyCount, friends: G.friends, stars: G.stars, playing: playing, third: G.third, camBack: G.camBack }; },
    start: (i) => startExample(i), feast: startFeast,
    is3d: function () { return view !== view2d; },
    quality: function (q) { chosen = true; setQuality(q); },
    view: function () { return view; },
    step: function (dt) { if (playing) step(dt); },
    frame: frame,
    set: function (o) { if (o.light !== undefined) G.lightLvl = o.light; ['px', 'py', 'ang', 'third'].forEach(function (k) { if (o[k] !== undefined) G[k] = o[k]; }); },
    ghosts: function () { return G.ghosts.map(function (g) { return { t: g.type, x: g.x, y: g.y, p: g.prog, f: g.friend, s: g.state }; }); },
    secret: function () { return G.secret; },
    slabs: function () { return G.slabs; },
    keys: keys,
    music: music.playing,
    game: G
  };
})();
