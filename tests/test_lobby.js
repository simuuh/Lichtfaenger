'use strict';
/* Lobby: Weiterspielen, Karten, Umkleide, Einstellungen und getrennte Spielstände. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, skip } = require('./browser.js');

/* Läuft in der Seite, nicht in Node. */
async function scenario() {
  const $ = (id) => document.getElementById(id), lf = window.__lf, out = {}, text = (id) => $(id).textContent;
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  const states = () => [...$('path').querySelectorAll('.lvl')].map((b) => b.dataset.state);
  const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  /* Mitten im Level öffnet Esc die Pause, von dort geht es ins Menü. */
  const leave = () => { esc(); $('pauseMenu').click(); };
  const colors = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return s.size; };

  /* Ohne WebGL kommt die Figur aus dem 2D-Renderer. Jedes Level hat eine Bilddatei. */
  for (let i = 1; i < 8; i++) lf.frame(100000 + i * 40);
  out.figure = [colors($('scene')) > 50, $('scene').classList.contains('flat')];
  out.pictures = await Promise.all([...$('path').querySelectorAll('img')].map((img) => img.decode().then(() => img.naturalWidth, () => 0)));

  /* Ganz neu: «Spielen» startet Level 1. Nach dem Gewinnen geht es mit Level 2 weiter. */
  out.fresh = [text('playWord'), text('playName'), states().every((s) => s === 'neu'), localStorage.length];
  $('playBtn').click(); out.started = lf.state().playing && text('hudTitle') === 'Der Keller';
  const star = lf.game.items.find((o) => o.type === '*'); lf.set({ px: star.x, py: star.y }); lf.step(1 / 60);
  esc(); out.pause = [!$('pause').hidden, lf.state().playing, document.activeElement.id]; esc(); out.pause.push($('pause').hidden, lf.state().playing);
  for (let n = 0; n < 130; n++) lf.step(1 / 60);
  const was = lf.state(); leave(); out.left = [$('menu').hidden, states()[0], text('playWord')];
  /* «Weiterspielen» macht genau dort weiter, auch mit dem Stern. Nach dem Gewinnen ist der Stand weg. */
  $('playBtn').click(); const now = lf.state(); out.resumed = [Math.abs(now.px - was.px) + Math.abs(now.py - was.py) < 0.01, now.stars];
  $('askLeave').click(); out.resumed.push(localStorage.getItem('lf_stand')); $('winMenu').click();
  /* Ein anderer Stern beim nächsten Besuch zählt dazu. */
  const starNo = (i) => { lf.start(0); const s = lf.game.items.filter((o) => o.type === '*')[i]; lf.set({ px: s.x, py: s.y }); lf.step(1 / 60); leave(); return JSON.parse(localStorage.getItem('lf_progress')).keller.stars; };
  const two = [starNo(0), starNo(1)]; out.two = two; localStorage.setItem('lf_progress', JSON.stringify({ keller: { done: true, stars: 1 } })); $('toHelp').click(); esc();
  out.won = [text('playWord'), text('playName'), states()[0], JSON.parse(localStorage.getItem('lf_progress')).keller.stars];

  /* Jede Seite geht auf und mit Esc wieder zu, der Fokus kommt zurück. */
  out.pages = [['toDress', 'dress'], ['toSettings', 'settings'], ['playerBtn', 'players'], ['toCollection', 'collection'], ['toMine', 'mine'], ['toHelp', 'help']].map(([btn, page]) => {
    $(btn).click(); const open = !$(page).hidden && $('menu').hidden && document.activeElement.id === page + 'Back';
    esc(); return open && $(page).hidden && !$('menu').hidden && document.activeElement.id === btn;
  });

  /* Umkleide: Versteckte Farben lassen sich nicht wählen, gefundene schon. */
  lf.start(0); const c = lf.game.items.find((o) => o.type === 'T'); lf.set({ px: c.x - 0.6, py: c.y }); lf.step(1 / 60); leave();
  $('toDress').click();
  out.dress = [$('dressTints').querySelectorAll('button').length, $('dressTints').querySelectorAll('.unknown').length, $('dressTints').querySelector('.unknown small').textContent, lf.game.tint.id];
  $('dressTints').querySelector('button').click(); out.dress.push(lf.game.tint.id, document.activeElement.getAttribute('aria-pressed')); esc();

  /* Einstellungen wirken und bleiben. */
  $('toSettings').click();
  const pick = (t) => [...$('settingRows').querySelectorAll('button')].find((b) => b.textContent === t).click();
  ['Ton aus', 'Niedrig', 'Langsam', 'Ego-Sicht'].forEach(pick); esc();
  out.settings = [lf.game.speedName, lf.game.third, text('soundBtn')].concat(['lf_sound', 'lf_quality', 'lf_speed', 'lf_cam'].map((k) => localStorage.getItem(k)));

  /* Zweiter Spielstand: leer, mit denselben eigenen Levels und Einstellungen. Zurück ist alles noch da. */
  localStorage.setItem('lf_levels', JSON.stringify([{ name: 'Für alle', text: LevelTools.TEMPLATE, mode: 'zeichen' }]));
  const first = JSON.stringify(localStorage.getItem('lf_progress'));
  const choose = (i) => { $('playerBtn').click(); $('playerCards').children[i].querySelector('button').click(); };
  choose(1);
  out.second = [text('playerName'), states().every((s) => s === 'neu'), lf.game.tint.id, lf.game.speedName, localStorage.getItem('lf_player'), document.activeElement.id];
  $('toMine').click(); out.second.push($('mineBtns').children.length); esc();
  lf.start(1); $('askLeave').click(); $('winMenu').click();
  out.apart = [states()[1], Object.keys(JSON.parse(localStorage.getItem('lf_progress_2'))), JSON.stringify(localStorage.getItem('lf_progress')) === first];
  choose(0); out.back = [states()[0], states()[1], $('tintBtn').hidden];

  /* Löschen fragt nach und trifft nur diesen Spielstand. */
  $('playerBtn').click();
  const card = () => $('playerCards').children[1], press = (t) => [...card().querySelectorAll('button')].find((b) => b.textContent === t).click();
  press('Löschen'); press('Behalten'); out.clear = [!!localStorage.getItem('lf_progress_2')];
  press('Löschen'); press('Ja, löschen');
  out.clear.push(localStorage.getItem('lf_progress_2'), card().querySelectorAll('button').length, !!localStorage.getItem('lf_progress'), !!localStorage.getItem('lf_levels'));
  esc();

  /* Alles geschafft: erst suchen, was fehlt. */
  const all = {}; LevelTools.EXAMPLES.forEach((e) => { all[e.id] = { done: true, friends: 9, stars: 12, chests: 1, finds: 3 }; }); all.kueche.friends = 2; all.fest = { done: true };
  localStorage.setItem('lf_progress', JSON.stringify(all)); $('toHelp').click(); esc();
  out.search = [text('playWord'), text('playName'), $('path').querySelectorAll('.state')[5].textContent];
  /* Alle Levels geschafft: Das Schlossfest geht auf, die bekannten Freunde sind da, der Leuchter brennt in der Mitte. */
  out.feast = [$('feastBtn').hidden]; delete all.fest; localStorage.setItem('lf_progress', JSON.stringify(all)); localStorage.setItem('lf_friends', JSON.stringify({ Wisper: 1, Hopsi: 2 }));
  $('toHelp').click(); esc(); out.feast.push(text('playWord')); $('playBtn').click();
  out.feast.push(lf.game.ghosts.map((g) => g.name).sort().join());
  for (let n = 0; n < 600; n++) lf.step(1 / 60);
  lf.set({ px: lf.game.feast.x, py: lf.game.feast.y }); for (let n = 0; n < 300; n++) lf.step(1 / 60);
  out.feast.push(lf.game.feast.light, colors($('screen')) > 50);
  lf.set({ px: lf.game.exitPos[0] - 1, py: lf.game.exitPos[1] }); lf.step(1 / 60);
  out.feast.push(text('winTitle'), $('winNext').hidden, JSON.parse(localStorage.getItem('lf_progress')).fest.done);
  return out;
}

test('Lobby: Weiterspielen, Seiten, Umkleide, Einstellungen, Spielstände', { skip }, async () => {
  const { errors, result: r } = await play(scenario, ['--disable-gpu', '--disable-3d-apis']);
  assert.deepEqual(errors.filter((e) => !/WebGL/.test(e)), []);
  assert.deepEqual(r.figure, [true, true]);
  assert.deepEqual(r.pictures, Array(9).fill(480), 'Level-Bild fehlt: node tools/bilder.js');
  assert.deepEqual(r.fresh, ['Spielen', 'Der Keller', true, 0]);
  assert.equal(r.started, true);
  assert.deepEqual(r.left, [false, 'angefangen', 'Weiterspielen']);
  assert.deepEqual(r.pause, [true, false, 'pauseGo', true, true]);
  assert.deepEqual(r.resumed, [true, 1, '{}']);
  assert.deepEqual(r.two, [1, 2], 'verschiedene Sterne zählen zusammen');
  assert.deepEqual(r.feast, [false, 'Zum Schlossfest', 'Hopsi,Wisper', 1, true, 'Danke, Laternenkind!', true, true]);
  assert.deepEqual(r.won, ['Weiterspielen', 'Die Bibliothek', 'geschafft', 1]);
  assert.deepEqual(r.pages, [true, true, true, true, true, true]);
  assert.deepEqual(r.dress, [2, 8, 'Truhe in «Die Bibliothek»', 'rosa', 'warm', 'true']);
  assert.deepEqual(r.settings, ['Langsam', false, 'Ton aus', 'aus', 'niedrig', '0', 'ego']);
  assert.deepEqual(r.second, ['Rosa Geist', true, 'warm', 'Langsam', '2', 'playerBtn', 1]);
  assert.deepEqual(r.apart, ['geschafft', ['bibliothek'], true]);
  assert.deepEqual(r.back, ['geschafft', 'neu', false]);
  assert.deepEqual(r.clear, [true, null, 1, true, true]);
  assert.deepEqual(r.search, ['Weiter suchen', 'Die Schlossküche', '✓Geschafft. Noch zu finden: 1\u00a0Geist']);
});

/* Die Figur in 3D teilt sich den Renderer mit dem Spiel. Mit wenig Bewegung: Auch das stehende Bild muss der Grafikstufe folgen. */
async function in3d() {
  const $ = (id) => document.getElementById(id), lf = window.__lf, out = {};
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  let t = 100000; const frames = (n) => { for (let i = 0; i < n; i++) lf.frame(t += 40); };
  const look = () => { const c = $('scene'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 40) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return [c.width >= 960, c.classList.contains('flat'), s.size > 300]; };
  lf.quality('mittel'); frames(6); out.lobby = look();
  lf.start(3); lf.step(1 / 60); const g = lf.view().info().ghosts; out.game = [lf.is3d(), g === lf.game.ghosts.length, lf.state().playing];
  $('menuBtn').click(); frames(4); out.back = look();
  lf.quality('niedrig'); frames(3); out.low = look();
  lf.quality('mittel'); frames(3); out.again = look();
  return out;
}
test('Lobby in 3D, Wechsel ins Spiel und zurück, «Niedrig» in 2D', { skip }, async () => {
  const { errors, result: r } = await play(in3d, ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--force-prefers-reduced-motion']);
  assert.deepEqual(errors, []);
  const sharp = [true, false, true];
  assert.deepEqual([r.lobby, r.back, r.again], [sharp, sharp, sharp]);
  assert.deepEqual(r.game, [true, true, true]);
  assert.deepEqual(r.low.slice(0, 2), [false, true]);
});
