'use strict';

/* Oberfläche: verbindet Logik (logic.js) und Renderer (render2d.js, render3d.js) mit Menü, Editor, Eingabe und Ton. */
(function () {
  const $ = (id) => document.getElementById(id);
  const canvas = $('screen'), canvas3d = $('screen3d');
  let playing = false, source = 'example', sourceIndex = 0;

  /* ---------- Ton ---------- */

  let actx = null, muted = false;
  function beep(f, d, type, vol, slide) {
    if (muted) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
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
    friend: () => { beep(523, 0.14, 'triangle', 0.06); setTimeout(() => beep(659, 0.14, 'triangle', 0.06), 120); setTimeout(() => beep(784, 0.25, 'triangle', 0.06), 240); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.06), i * 150)); }
  };

  /* ---------- Ereignisse aus der Logik ---------- */

  const bubble = $('bubble');
  const on = {
    say: function (d) { bubble.hidden = false; $('bubbleWho').textContent = d.who; $('bubbleText').textContent = d.text; },
    sayEnd: function () { bubble.hidden = true; },
    sound: function (name) { sfx[name](); },
    exitKnown: function () { $('compass').hidden = false; },
    win: finishLevel
  };
  const TOUCH = window.matchMedia('(pointer: coarse)').matches;
  const G = GameLogic.create(function (type, data) { on[type](data); });

  /* ---------- Grafik: 3D, mit 2D als Rückfall ---------- */

  const QUALITY = { hoch: 'Hoch', mittel: 'Mittel', niedrig: 'Niedrig' };
  const view2d = Render2D.create(canvas, G);
  let view = view2d, view3d = null, no3d = false, active = canvas, current = null;
  let quality = 'hoch', chosen = false, slow = 0, frames = 0, waitFrames = 0;
  const warmed = {};
  try { const q = localStorage.getItem('lf_quality'); if (QUALITY[q]) { quality = q; chosen = true; } } catch (e) { /* egal */ }

  function get3d() {
    if (view3d || no3d) return view3d;
    try {
      view3d = Render3D.create(canvas3d, G, quality);
      canvas3d.addEventListener('webglcontextlost', function () { no3d = true; view3d = null; if (current) showView(); });
    } catch (e) { no3d = true; }
    return view3d;
  }
  function showView() {
    const want = quality !== 'niedrig' && Render3D.THEMES.indexOf(current.theme) >= 0 ? get3d() : null;
    if (active !== (want ? canvas3d : canvas)) exitLock();
    view = want || view2d;
    active = want ? canvas3d : canvas;
    canvas.hidden = !!want; canvas3d.hidden = !want;
    if (want) want.setQuality(quality);
    view.load(current);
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
    if (current) showView();
  }
  function cycleQuality() {
    const list = Object.keys(QUALITY);
    chosen = true;
    setQuality(list[(list.indexOf(quality) + 1) % list.length]);
    try { localStorage.setItem('lf_quality', quality); } catch (e) { /* egal */ }
    G.say('Funki', view === view2d && quality !== 'niedrig' ? 'Hier gibt es nur die einfache Grafik.' : 'Grafik: ' + QUALITY[quality], 1800);
  }
  /* Ruckelt es, schaltet das Spiel selbst eine Stufe herunter. Eine eigene Wahl bleibt. */
  function watchSpeed(sec) {
    if (chosen || view === view2d || sec > 0.5) return;
    slow += sec;
    if (++frames < 90) return;
    if (slow / frames > 1 / 24) setQuality(quality === 'hoch' ? 'mittel' : 'niedrig');
    slow = 0; frames = 0;
  }

  function loadLevel(parsed) {
    /* Beispiele werden von Level zu Level kniffliger, ausser sie nennen ihre Stufe selbst. Eigene Levels sind mittel. */
    const ex = source === 'example' ? LevelTools.EXAMPLES[sourceIndex] : null;
    G.load(parsed, !ex ? 1 : ex.level === undefined ? sourceIndex : ex.level);
    current = parsed;
    showView();
    $('win').hidden = true;
    bubble.hidden = true;
    $('compass').hidden = true;
    $('hudTitle').textContent = parsed.name;
    setTimeout(function () {
      if (playing) G.say('Funki', 'Hallo! ' + (TOUCH ? 'Halte «Laufen» gedrückt, dann läufst du. Wisch im Bild, um dich zu drehen.' : 'Mit W A S D oder den Pfeilen läufst du.') + ' Leuchte die Geister an, dann werden sie deine Freunde.', 7500);
    }, 400);
  }

  function finishLevel() {
    playing = false;
    exitLock();
    sfx.win();
    $('winTitle').textContent = 'Geschafft!';
    $('winText').textContent = 'Freunde: ' + G.friends + ' von ' + G.ghosts.length + '. Sterne: ' + G.stars + ' von ' + G.starTotal + '.' +
      (G.slabs.length ? ' Geheimwände: ' + G.slabs.filter((s) => s.open >= 1).length + ' von ' + G.slabs.length + '.' : '');
    const nextBtn = $('winNext');
    nextBtn.hidden = !(source === 'example' && sourceIndex < LevelTools.EXAMPLES.length - 1);
    $('winEdit').hidden = source !== 'custom';
    $('win').hidden = false;
  }

  function updateHud() {
    $('oilFill').style.width = (G.oil / G.OIL_MAX * 100).toFixed(0) + '%';
    $('hudKeys').textContent = String(G.keyCount);
    $('hudFriends').textContent = G.friends + '/' + G.ghosts.length;
    $('hudStars').textContent = G.stars + '/' + G.starTotal;
    for (let i = 0; i < 2; i++) $('lamp' + (i + 1)).setAttribute('aria-pressed', String(G.lightLvl === i));
    $('camBtn').textContent = G.third ? 'Schulterblick' : 'Ego-Sicht';
    $('speedBtn').textContent = 'Tempo: ' + G.speedName;
    if (G.showExit) {
      const rel = Math.atan2(G.exitPos[1] - G.py, G.exitPos[0] - G.px) - G.ang;
      $('compassArrow').style.transform = 'rotate(' + (rel * 180 / Math.PI).toFixed(0) + 'deg)';
    }
  }

  /* ---------- Schleife ---------- */

  let last = 0, hudTick = 0;
  function step(dt) {
    G.update(dt);
    if (playing) { view.tick(dt); view.render(); }
  }
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    if (playing) watchSpeed((ts - last) / 1000);
    last = ts;
    if (playing && waitFrames > 0) {
      /* Erst muss die Anzeige auf dem Bildschirm sein, dann wird vorbereitet. */
      if (--waitFrames === 0) { view.warm(); $('loading').hidden = true; }
      requestAnimationFrame(frame);
      return;
    }
    if (playing) {
      step(dt);
      if (playing) { if ((hudTick++ % 3) === 0) updateHud(); }
    } else if (G.map.length && !$('game').hidden) {
      view.render();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Eingabe ---------- */

  const KEYMAP = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    q: 'sl', Q: 'sl', e: 'sr', E: 'sr'
  };

  const keys = G.keys;
  function toggleCam() { G.third = !G.third; }
  function cycleSpeed() { G.cycleSpeed(); updateHud(); G.say('Funki', 'Tempo: ' + G.speedName, 1800); }

  window.addEventListener('keydown', function (e) {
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
    else if (e.key === 'f' || e.key === 'F') toggleFull();
    else if (e.key === 'm' || e.key === 'M') { muted = !muted; $('muteBtn').textContent = muted ? 'Ton aus' : 'Ton an'; }
    else if (e.key === 'Escape') backToMenu();
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { G.releaseKeys(); });

  let drag = null, moved = 0, locked = false;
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
    $('mouseHint').textContent = 'Halte «Laufen» gedrückt. Wisch im Bild, um dich umzuschauen.';
  }
  [canvas, canvas3d].forEach(function (canvas) {
  canvas.addEventListener('pointerdown', function (e) {
    drag = e.clientX; moved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!playing) return;
    if (locked) { G.ang += e.movementX * 0.0022; return; }
    if (drag === null) return;
    G.ang += (e.clientX - drag) * 0.004;
    moved += Math.abs(e.clientX - drag);
    drag = e.clientX;
  });
  canvas.addEventListener('pointerup', function (e) {
    const wasClick = drag !== null && moved < 4;
    drag = null;
    if (wasClick && e.pointerType === 'mouse' && playing && !locked) {
      try {
        const r = canvas.requestPointerLock();
        if (r && r.catch) r.catch(function () { $('mouseHint').textContent = 'Maus-Steuerung geht hier nicht. Zieh mit gedrückter Maustaste.'; });
      } catch (x) { /* egal */ }
    }
  });
  canvas.addEventListener('pointercancel', function () { drag = null; });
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
  // Langes Drücken gilt auf dem Tablet als Rechtsklick: im Spiel kein Kontextmenü
  $('game').addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- Vollbild ---------- */

  /* Die Klasse füllt das Fenster, auch wo der Browser kein echtes Vollbild erlaubt (iPhone).
     wantFull merkt sich die Wahl, damit das nächste Level wieder gross startet. */
  let wantFull = false;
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

  function show(view) {
    $('menu').hidden = view !== 'menu';
    if (view === 'menu') renderMine();
    $('editor').hidden = view !== 'editor';
    $('game').hidden = view !== 'game';
  }

  function startParsed(parsed, src, idx) {
    source = src; sourceIndex = idx || 0;
    show('game');
    if (wantFull) setFull(true);
    playing = true;
    G.releaseKeys();
    loadLevel(parsed);
    updateHud();
    $('screen').scrollIntoView({ block: 'nearest' });
  }

  function backToMenu() {
    playing = false;
    exitLock();
    setFull(false);
    G.releaseKeys();
    show(source === 'custom' ? 'editor' : 'menu');
    if (source === 'custom') refreshEditor();
  }

  function startExample(i) {
    const parsed = LevelTools.parse(LevelTools.EXAMPLES[i].text);
    startParsed(parsed, 'example', i);
  }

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
    O: '#e08a1e', '*': '#ffe27a', '1': '#6fa8ff', '2': '#ff7ab8', '3': '#6fe0a0', '%': '#7a6fb0'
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
    else LevelTools.EXAMPLES.forEach(function (e, i) { add('Vorlage: Level ' + (i + 1), e.text, ta); });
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
      ['#', 'Wand'], ['B', 'Bücherregal'], ['%', 'Geheimwand'], ['.', 'Boden'], ['S', 'Start'], ['E', 'Ausgang'], ['K', 'Schlüssel'],
      ['D', 'Tür'], ['O', 'Öl'], ['*', 'Stern'], ['1', 'Flüsterer'], ['2', 'Hüpfer'], ['3', 'Schüchterner']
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

  function wireUi() {
    const ex = $('exampleBtns');
    LevelTools.EXAMPLES.forEach(function (e, i) {
      const b = document.createElement('button');
      b.className = 'big'; b.textContent = e.title;
      b.addEventListener('click', function () { startExample(i); });
      ex.appendChild(b);
    });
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
    $('edBack').addEventListener('click', function () { show('menu'); });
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
    $('camBtn').addEventListener('click', toggleCam);
    $('speedBtn').addEventListener('click', cycleSpeed);
    $('gfxBtn').addEventListener('click', cycleQuality);
    $('gfxBtn').textContent = 'Grafik: ' + QUALITY[quality];
    $('muteBtn').addEventListener('click', function () { muted = !muted; $('muteBtn').textContent = muted ? 'Ton aus' : 'Ton an'; });
    for (let i = 0; i < 2; i++) $('lamp' + (i + 1)).addEventListener('click', function () { G.setLight(i); });
    $('winAgain').addEventListener('click', function () {
      if (source === 'custom') { if (customParsed) startParsed(customParsed, 'custom', 0); }
      else if (source === 'mine') startParsed(current, 'mine', 0);
      else startExample(sourceIndex);
    });
    $('winNext').addEventListener('click', function () { startExample(sourceIndex + 1); });
    $('winEdit').addEventListener('click', function () { backToMenu(); });
    $('winMenu').addEventListener('click', function () { source = 'example'; show('menu'); });
    legend();
  }

  wireUi();
  show('menu');
  requestAnimationFrame(frame);

  /* Für Tests */
  window.__lf = {
    state: function () { return { px: G.px, py: G.py, ang: G.ang, oil: G.oil, keys: G.keyCount, friends: G.friends, stars: G.stars, playing: playing, third: G.third, camBack: G.camBack }; },
    start: startExample,
    is3d: function () { return view !== view2d; },
    quality: function (q) { chosen = true; setQuality(q); },
    view: function () { return view; },
    step: function (dt) { if (playing) step(dt); },
    set: function (o) { if (o.light !== undefined) G.lightLvl = o.light; ['px', 'py', 'ang', 'third'].forEach(function (k) { if (o[k] !== undefined) G[k] = o[k]; }); },
    ghosts: function () { return G.ghosts.map(function (g) { return { t: g.type, x: g.x, y: g.y, p: g.prog, f: g.friend, s: g.state }; }); },
    secret: function () { return G.secret; },
    slabs: function () { return G.slabs; },
    keys: keys
  };
})();
