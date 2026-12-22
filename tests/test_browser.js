'use strict';
/* Spielt ohne WebGL: alle Beispiele starten in 2D, dann Menü → Editor → Testen → Gewinnen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, skip } = require('./browser.js');

/* Läuft in der Seite, nicht in Node. */
async function scenario() {
  const out = { examples: [] };
  const $ = (id) => document.getElementById(id);
  const lf = window.__lf;
  for (let i = 0; i < LevelTools.EXAMPLES.length; i++) {
    lf.start(i);
    for (let n = 0; n < 30; n++) lf.step(1 / 60);
    const px = $('screen').getContext('2d').getImageData(0, 0, 320, 180).data;
    const colors = new Set();
    for (let p = 0; p < px.length; p += 4) colors.add((px[p] << 16) | (px[p + 1] << 8) | px[p + 2]);
    out.examples.push({ playing: lf.state().playing, is3d: lf.is3d(), colors: colors.size });
  }
  $('menuBtn').click();
  out.menu = !$('menu').hidden;
  $('toEditor').click();
  out.editor = !$('editor').hidden;
  const text = SentenceLang.EXAMPLES[1].text;
  $('senttext').value = text;
  $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));
  out.game = !$('game').hidden && lf.state().playing;

  /* Langes Drücken auf dem Tablet: laufen ja, Kontextmenü und Textauswahl nein. */
  const up = document.querySelector('[data-k="up"]');
  const fire = (type) => !up.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
  fire('pointerdown');
  out.longPress = fire('touchstart') && fire('contextmenu') && lf.keys.up === true && getComputedStyle(up).userSelect === 'none';
  fire('pointerup');
  out.longPress = out.longPress && lf.keys.up === false;

  /* Joystick: runter läuft rückwärts, seitlich dreht, loslassen hält an. Die Laterne schaltet hell und normal. */
  const stick = $('stick'); stick.style.display = 'block';
  const sr = stick.getBoundingClientRect();
  const push = (type, x, y) => stick.dispatchEvent(new PointerEvent(type, { clientX: sr.left + sr.width * x, clientY: sr.top + sr.height * y, pointerId: 7, pointerType: 'touch', bubbles: true }));
  const st = lf.game.stick;
  push('pointerdown', 0.5, 0.5); out.stick = [st.x === 0 && st.y === 0];
  push('pointermove', 0.55, 1); out.stick.push(st.y < -0.9 && st.x === 0);
  push('pointermove', 1, 0.5); out.stick.push(st.x > 0.9 && Math.abs(st.y) === 0);
  push('pointermove', 0.5, 0); out.stick.push(st.y > 0.9);
  push('pointerup', 0.5, 0); out.stick.push(st.x === 0 && st.y === 0);
  stick.style.display = '';
  const lamp = () => { $('lampBtn').click(); return lf.game.lightLvl + $('lampBtn').getAttribute('aria-pressed'); };
  out.lamp = [lamp(), lamp()];

  /* Wischen: ein Viertel der Bildbreite dreht um 90 Grad, ein zweiter Finger stört nicht. Die Maus bleibt fein. */
  const cv = $('screen'), wide = cv.clientWidth;
  const point = (type, x, id, kind) => cv.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 20, pointerId: id, pointerType: kind, bubbles: true }));
  const swipe = (kind, dx, other) => {
    const a = lf.state().ang;
    point('pointerdown', 10, 5, kind);
    if (other) { point('pointerdown', 300, 6, kind); point('pointermove', 350, 6, kind); point('pointerup', 350, 6, kind); }
    point('pointermove', 10 + dx, 5, kind); point('pointerup', 10 + dx, 5, kind);
    return lf.state().ang - a;
  };
  out.turn = [swipe('touch', wide / 4), swipe('touch', wide / 4, true), swipe('mouse', 100)].map((v) => Math.round(v * 100) / 100);

  /* «Nochmal» holt den letzten Text zurück, die Taste R den davor. */
  const bubbleText = () => ($('bubble').hidden ? '' : $('bubbleText').textContent);
  window.__lf.game.say('Funki', 'Text A', 100); window.__lf.game.say('Funki', 'Text B', 100);
  for (let n = 0; n < 30 && bubbleText(); n++) lf.step(0.2);
  out.again = [bubbleText()];
  $('again').click(); out.again.push(bubbleText());
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })); out.again.push(bubbleText());

  /* Ein Tipp auf einen Geist lässt ihn reden, daneben passiert nichts. Ein Tipp auf den Text schliesst ihn. */
  const tapGhost = function (cv) {
    const gh = lf.game.ghosts[0];
    lf.set({ px: gh.x - 1.6, py: gh.y, ang: 0 }); lf.game.hush(); lf.step(1 / 60);
    const p = lf.view().project(gh.x, gh.y, 0.35), r = cv.getBoundingClientRect(), res = [];
    const hit = (nx, ny) => ['pointerdown', 'pointerup'].forEach((t) => cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + nx * r.width, clientY: r.top + ny * r.height, pointerId: 9, pointerType: 'touch', bubbles: true })));
    lf.game.hush(); hit(0.02, 0.05); res.push($('bubble').hidden);
    hit(p.x, p.y); res.push(!$('bubble').hidden && $('bubbleText').textContent.includes(gh.name));
    const b = $('bubble').getBoundingClientRect();
    hit((b.left + 5 - r.left) / r.width, (b.top + 5 - r.top) / r.height); res.push($('bubble').hidden);
    return res;
  };
  lf.start(4); lf.step(0.1); out.tap = tapGhost($('screen'));
  $('menuBtn').click(); $('toEditor').click(); $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));

  /* Vollbild füllt das Fenster, geht im Menü aus und beim nächsten Level wieder an. */
  const full = () => $('game').classList.contains('full');
  $('fullBtn').click();
  out.full = full() && $('game').getBoundingClientRect().width === innerWidth;
  $('menuBtn').click();
  out.full = out.full && !full();
  $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));
  out.full = out.full && full();
  $('fullBtn').click();
  out.full = out.full && !full();

  /* Auch der Knopf «Menü» im Gewinnbild beendet das Vollbild, sonst kommt danach kein Klick mehr an. */
  lf.start(0); $('fullBtn').click();
  $('askLeave').click(); $('winMenu').click();
  out.fullWin = !full() && !$('menu').hidden;
  lf.start(0); $('fullBtn').click();

  /* Musik passt zum Thema, M schaltet Musik und Ton um, im Menü ist es still. */
  const tones = [];
  for (let i = 0; i < LevelTools.EXAMPLES.length; i++) { lf.start(i); tones.push(lf.music() === LevelTools.parse(LevelTools.EXAMPLES[i].text).theme); }
  const m = () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })); return [$('muteBtn').textContent, !!lf.music()]; };
  out.music = [tones.every(Boolean), m(), m(), m()];
  localStorage.removeItem('lf_sound');
  $('menuBtn').click(); out.music.push(lf.music());
  $('toEditor').click(); $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));

  /* Kürzester Weg vom Start zum Ausgang, dann wirklich hinlaufen. */
  const lv = SentenceLang.compile(text).parsed;
  const id = (c) => c[0] + ',' + c[1];
  const from = { [id(lv.start)]: null };
  const queue = [lv.start];
  while (queue.length) {
    const c = queue.shift();
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c[0] + d[0], c[1] + d[1]];
      if (id(n) in from || '#B'.includes(lv.rows[n[1]][n[0]])) continue;
      from[id(n)] = c; queue.push(n);
    }
  }
  const way = [];
  for (let c = lv.exit; c; c = from[id(c)]) way.unshift(c);
  lf.keys.up = true;
  let steps = 0;
  for (const c of way) {
    while (lf.state().playing && steps < 6000) {
      const s = lf.state(), dx = c[0] + 0.5 - s.px, dy = c[1] + 0.5 - s.py;
      if (Math.hypot(dx, dy) < 0.15) break;
      lf.set({ ang: Math.atan2(dy, dx) });
      lf.step(1 / 60); steps++;
    }
  }
  lf.keys.up = false;
  out.steps = steps;
  out.won = !$('win').hidden;
  out.winTitle = $('winTitle').textContent;
  $('winEdit').click();
  out.backInEditor = !$('editor').hidden;

  /* Fehlt noch etwas, fragt das Spiel am Ausgang. Esc heisst bleiben, nach dem Weggehen kommt die Frage wieder. */
  lf.start(0);
  const home = { px: lf.state().px, py: lf.state().py }, ex = lf.game.exitPos;
  const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find((d) => !lf.game.isSolid(Math.floor(ex[0] + d[0]), Math.floor(ex[1] + d[1])));
  const go = (at) => { lf.set(at); lf.step(1 / 60); }, gate = { px: ex[0] + side[0], py: ex[1] + side[1] };
  const asks = () => !$('ask').hidden && $('win').hidden && !lf.state().playing;
  lf.keys.up = true; go(gate);
  out.ask = [asks(), document.activeElement.id, lf.keys.up];
  out.askText = $('askText').textContent;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  lf.step(1 / 60); out.ask.push($('ask').hidden && lf.state().playing);
  go(home); go(gate); out.ask.push(asks());
  $('askStay').click(); lf.step(1 / 60); out.ask.push($('ask').hidden && lf.state().playing);
  go(home); go(gate);
  $('askLeave').click(); out.ask.push($('ask').hidden && !$('win').hidden && !lf.state().playing);
  $('winMenu').click();

  /* Gespeicherte Levels stehen im Menü, starten direkt und führen dorthin zurück. */
  localStorage.setItem('lf_levels', JSON.stringify([
    { name: 'Satzlevel', text: text, mode: 'saetze' },
    { name: 'Zeichenlevel', text: LevelTools.TEMPLATE, mode: 'zeichen' },
    { name: 'Kaputt', text: '####', mode: 'zeichen' }, null
  ]));
  $('edBack').click();
  const mine = () => [...$('mineBtns').children];
  out.mine = mine().map((b) => b.textContent);
  out.mineShown = !$('mineBox').hidden;
  out.mineRuns = [0, 1].map((i) => {
    mine()[i].click();
    const ok = lf.state().playing && !$('game').hidden;
    $('winAgain').click();
    const again = lf.state().playing;
    $('menuBtn').click();
    return ok && again && !$('mine').hidden;
  });
  mine()[2].click();
  out.brokenInEditor = !$('editor').hidden && $('lvltext').value === '####';
  localStorage.removeItem('lf_levels');
  $('edBack').click();
  out.mineGone = $('mineBox').hidden;

  /* Galerie: leer, nach einem neuen Freund mit Bild und Geschichte. Kaputter Speicher stört nicht. */
  localStorage.setItem('lf_friends', '[1'); lf.start(1); $('menuBtn').click();
  const names = () => { $('toCollection').click(); const l = [...$('friendCards').querySelectorAll('h3')].map((h) => h.textContent); $('collectionBack').click(); return l.filter((n) => n !== '???'); };
  localStorage.removeItem('lf_friends');
  const friend = () => { lf.start(1); const g = lf.game.ghosts[0]; g.prog = 1.1; lf.step(1 / 60); return g; };
  friend(); $('menuBtn').click();
  const once = names(); const g = friend(); $('menuBtn').click();
  $('toCollection').click();
  out.gallery = [once.includes(g.name), names().length, $('friendCards').children.length, $('toCollection').textContent,
    $('friendCards').textContent.includes(g.story), $('friendCards').textContent.includes('2 Mal getroffen'), document.activeElement.id];
  localStorage.removeItem('lf_friends');

  /* Truhe im ersten Level: Rosa wird frei, bleibt gespeichert, L wechselt. In eigenen Levels gibt es keine Farbe. */
  const chest = () => { const it = lf.game.items.find((o) => o.type === 'T'); lf.set({ px: it.x - 0.6, py: it.y }); lf.step(1 / 60); return it.taken; };
  const key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  $('collectionBack').click(); lf.start(0);
  out.chest = [$('tintBtn').hidden, chest(), $('tintBtn').hidden, lf.game.tint.id, localStorage.getItem('lf_tints')];
  key('l'); out.chest.push(lf.game.tint.id); $('tintBtn').click(); out.chest.push($('tintName').textContent);
  $('menuBtn').click(); $('toEditor').click(); $('modeC').click();
  $('lvltext').value = '######\n#S.T.#\n#...E#\n######'; $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));
  out.chest.push(chest(), JSON.parse(localStorage.getItem('lf_tints')).have.length);
  localStorage.removeItem('lf_tints');

  /* Fundstücke: alle neun Kristalle geben die Krone. Absetzen geht, eigene Levels zählen nicht. */
  const crystal = () => { const it = lf.game.items.find((o) => o.type === 'M'); lf.set({ px: it.x, py: it.y }); lf.step(1 / 60); };
  $('lvltext').value = '######\n#S.M.#\n#...E#\n######'; $('edTest').click();
  await new Promise((r) => setTimeout(r, 50));
  crystal(); out.finds = [lf.game.finds, localStorage.getItem('lf_finds')];
  for (let i = 0; i < LevelTools.EXAMPLES.length; i++) { lf.start(i); crystal(); if (i === 7) out.early = lf.game.hat; }
  out.finds.push(lf.game.hat, $('bubbleText').textContent.includes('Kristallkrone'), $('hudFinds').textContent !== '');
  $('menuBtn').click(); out.finds.push($('toCollection').textContent); $('toCollection').click(); $('tabFinds').click();
  out.finds.push($('findGroups').querySelectorAll('.card:not(.unknown)').length, $('findGroups').querySelectorAll('.card').length);
  $('hat-krone').click(); out.finds.push(lf.game.hat, document.activeElement.id, $('hat-krone').textContent);
  $('collectionBack').click(); out.finds.push(!$('menu').hidden);
  out.saved = JSON.parse(localStorage.getItem('lf_finds')).hats;
  localStorage.removeItem('lf_finds');
  return out;
}

/* Wer die Krone schon hatte, als es erst fünf Kristalle gab, behält sie. Die Seite startet dafür mit altem Spielstand neu. */
async function oldSave() {
  if (!localStorage.getItem('lf_finds')) {
    const five = GameLogic.FINDS.filter((f) => f.kind === 'kristall').slice(0, 5).map((f) => f.name);
    localStorage.setItem('lf_finds', JSON.stringify({ have: five, hat: 'krone' }));
    location.reload(); await new Promise(() => 0);
  }
  document.getElementById('toCollection').click(); document.getElementById('tabFinds').click();
  return [window.__lf.game.hat, document.getElementById('hat-krone').textContent, !!document.getElementById('hat-kranz')];
}

test('alter Spielstand behält den Kopfschmuck', { skip }, async () => {
  const { result } = await play(oldSave, ['--disable-gpu', '--disable-3d-apis']);
  assert.deepEqual(result, ['krone', 'Kristallkrone absetzen', false]);
});

test('Menü → Editor → Testen → Gewinnen, ohne WebGL in 2D', { skip }, async () => {
  const { errors, result: out } = await play(scenario, ['--disable-gpu', '--disable-3d-apis']);
  /* Three.js meldet das fehlende WebGL selbst. Alles andere ist ein Fehler. */
  assert.deepEqual(errors.filter((e) => !/WebGL/.test(e)), []);
  assert.equal(out.examples.length, 9);
  for (const e of out.examples) { assert.equal(e.playing, true); assert.equal(e.is3d, false); assert.ok(e.colors > 50, 'Bild fast leer: ' + e.colors); }
  for (const k of ['menu', 'editor', 'game', 'longPress', 'full', 'fullWin', 'won', 'backInEditor']) assert.equal(out[k], true, k + ' ' + JSON.stringify(out));
  assert.deepEqual(out.stick, [true, true, true, true, true]);
  assert.deepEqual(out.lamp, ['1true', '0false']);
  assert.deepEqual(out.music, [true, ['Ohne Musik', false], ['Ton aus', false], ['Ton an', true], null]);
  assert.deepEqual(out.again, ['', 'Text B', 'Text A']);
  assert.deepEqual(out.gallery, [true, 1, 9, 'Deine Sammlung (1 von 37)', true, true, 'toCollection']);
  assert.deepEqual(out.chest, [true, true, false, 'rosa', '{"have":["rosa"],"use":"rosa"}', 'warm', 'Rosa', true, 1]);
  assert.deepEqual(out.finds, [1, null, 'krone', true, true, 'Deine Sammlung (10 von 37)', 9, 27, null, 'hat-krone', 'Kristallkrone aufsetzen', true]);
  assert.deepEqual([out.early, out.saved], [null, ['krone']]);
  assert.deepEqual(out.tap, [true, true, true]);
  assert.deepEqual(out.turn, [1.57, 1.57, 0.4]);
  assert.equal(out.winTitle, 'Geschafft!');
  assert.match(out.askText, /^Im Dunkeln wartet noch etwas auf dich: .* und .+\.$/);
  assert.deepEqual(out.ask, [true, 'askStay', false, true, true, true, true]);
  assert.deepEqual([out.mine, out.mineShown, out.mineRuns, out.brokenInEditor, out.mineGone], [['Satzlevel', 'Zeichenlevel', 'Kaputt'], true, [true, true], true, true]);
});
