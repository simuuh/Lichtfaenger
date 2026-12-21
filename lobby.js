'use strict';

/* Lobby: Startseite mit Figur und Level-Karten, Umkleide, Einstellungen und Spielstände.
   create(app) liefert { refresh(view), tick(ts), open(), redraw() }. app kommt aus game.js und kennt Speicher und Spiel:
   levels() → [{ id, title, parsed, entry, total }], draw3d(world, parsed, take, dt) → Canvas oder null (dann 2D), start(i), feast() → { open, seen, left, start() }, home(), portrait(canvas, typ, bunt),
   tints() / hats() → [{ name, have, on, hint, css, use() }], look() → { tint, hat },
   settings() → [{ name, options: [{ text, on, use() }] }], players() → [{ name, type, on, empty, text, use(), clear() }]. */
var Lobby = (function () {
  const SIGN = { neu: '○', angefangen: '◐', geschafft: '✓', alles: '★' };
  const GO = { start: 'Spielen', weiter: 'Weiterspielen', suchen: 'Weiter suchen', fertig: 'Nochmal spielen' };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function create(app) {
    const $ = (id) => document.getElementById(id);
    const el = function (tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const button = function (cls, text, run) { const b = el('button', cls, text); b.addEventListener('click', run); return b; };
    const shortName = (l) => l.title.replace(/^.*?: /, '').replace(/ \(.*\)$/, '');

    /* ---------- Kleine Bühne: eigenes Spiel im Hintergrund mit dem Laternenkind ---------- */

    const world = GameLogic.create(function () { /* Die Bühne bleibt still. */ });
    const cards = [], picture = (l) => 'bilder/' + l.id + '.jpg';
    let film = null, flat = null, flatTake = -1, take = 0, shown = -1, want = 0, last = 0, wait = 3, stale = true, broken = false;
    /* sharp: 3D. Das einfache 2D-Bild bleibt absichtlich pixelig. */
    function copyTo(canvas, from, sharp) {
      if (canvas.width !== from.width || canvas.height !== from.height) { canvas.width = from.width; canvas.height = from.height; }
      canvas.classList.toggle('flat', !sharp);
      canvas.getContext('2d').drawImage(from, 0, 0);
    }
    function draw2d(l, dt) {
      if (!flat) { film = document.createElement('canvas'); film.width = 320; film.height = 180; flat = Render2D.create(film, world); }
      if (flatTake !== take) { flat.load(l.parsed); flatTake = take; }
      flat.tick(dt); flat.render();
      return film;
    }
    /* Nächster Platz beim Start mit Raum nach hinten und vorn, sonst sieht die Kamera das Kind nicht. */
    function place(l) {
      const free = (x, y) => '.S'.indexOf((l.parsed.rows[y] || '').charAt(x) || '#') >= 0, s = l.parsed.start;
      let best = null, near = 1e9;
      for (let y = 0; y < l.parsed.h; y++) for (let x = 0; x < l.parsed.w; x++) [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d, i) {
        const away = Math.hypot(x - s[0], y - s[1]);
        if (away < near && [-3, -2, -1, 0, 1, 2].every((k) => free(x + d[0] * k, y + d[1] * k))) { near = away; best = [x + 0.5, y + 0.5, i * Math.PI / 2]; }
      });
      if (best) { world.px = best[0]; world.py = best[1]; world.ang = best[2]; }
    }
    function scene(dt) {
      const l = app.levels()[want];
      if (shown !== want) {
        world.load(l.parsed, 1, want); world.third = true; world.lightLvl = 0; shown = want; take++; place(l);
        /* Die Kamera gleitet nach hinten. Das soll man nicht sehen. */
        for (let n = 0; n < 40; n++) world.update(0.05);
      }
      const look = app.look(); world.setTint(look.tint); world.setHat(look.hat);
      world.update(dt);
      const sharp = app.draw3d(world, l.parsed, take, dt), from = sharp || draw2d(l, dt);
      [$('scene'), $('dressScene')].forEach((c) => { if (c.offsetParent) copyTo(c, from, !!sharp); });
    }
    const open = () => !broken && !($('menu').hidden && $('dress').hidden);
    function tick(ts) {
      if (!open() || ts - last < 30) return;
      /* Zuerst muss die Seite dastehen. Bis die Grafikkarte bereit ist, zeigt die Bühne das Bild des Levels. */
      if (wait > 0) { wait--; return; }
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      /* Wer wenig Bewegung möchte, bekommt ein stehendes Bild. */
      if (calm.matches && !stale) return;
      stale = false;
      try { scene(dt); } catch (e) { broken = true; console.error(e); }
    }

    /* ---------- Startseite ---------- */

    app.levels().forEach(function (l, i) {
      const li = el('li'), b = button('lvl', '', () => app.start(i)), img = el('img'), trip = /^Ausflug/.test(l.title);
      img.src = picture(l); img.alt = ''; img.width = 480; img.height = 270;
      const state = el('span', 'state'), sign = el('span', 'sign'), text = el('span');
      sign.setAttribute('aria-hidden', 'true'); state.append(sign, text);
      b.append(img, el('span', 'kind', trip ? 'Ausflug, einfach' : l.title.split(':')[0]), el('b', '', shortName(l)), state);
      li.append(b); $('path').append(li);
      cards.push({ button: b, sign: sign, text: text });
    });
    /* Was fehlt noch, in Worten */
    function wanted(l) {
      const o = Progress.lacking(l.entry, l.total), n = (c, one, many) => (c ? [c === 1 ? one : c + '\u00a0' + many] : []);
      return [].concat(n(o.friends, '1\u00a0Geist', 'Geister'), n(o.stars, '1\u00a0Stern', 'Sterne'), n(o.chests, '1\u00a0Truhe', 'Truhen'), n(o.finds, '1\u00a0Fundstück', 'Fundstücke')).join(', ');
    }
    function renderMenu() {
      const feast = app.feast();
      const levels = app.levels(), next = Progress.next(levels);
      want = next.index; stale = true;
      [$('scene'), $('dressScene')].forEach((c) => { c.style.backgroundImage = 'url(' + picture(levels[want]) + ')'; });
      const party = feast.open && !feast.seen;
      $('playWord').textContent = party ? 'Zum Schlossfest' : GO[next.why]; $('playName').textContent = party ? 'Alle warten auf dich' : shortName(levels[next.index]);
      $('feastBtn').hidden = !feast.open; $('feastHint').hidden = feast.open;
      $('feastHint').textContent = 'Noch ' + (feast.left === 1 ? 'ein Level' : feast.left + ' Levels') + ', dann feiert das Schloss ein Fest.';
      levels.forEach(function (l, i) {
        const s = Progress.state(l.entry, l.total), c = cards[i], on = i === next.index && !party;
        c.button.classList.toggle('next', on); c.button.dataset.state = s.id;
        c.sign.textContent = SIGN[s.id];
        c.text.textContent = s.id === 'alles' ? 'Alles gefunden' : s.id === 'geschafft' ? 'Geschafft. Noch zu finden: ' + wanted(l) :
          s.id === 'angefangen' ? 'Angefangen' : on ? 'Hier geht es los' : 'Neu';
      });
      const p = app.players().find((o) => o.on);
      app.portrait($('playerPic'), p.type, true); $('playerName').textContent = p.name;
    }

    /* ---------- Umkleide, Einstellungen, Spielstände ---------- */

    function renderDress() {
      stale = true;
      [['dressTints', app.tints()], ['dressHats', app.hats()]].forEach(function (o) {
        const box = $(o[0]); box.textContent = '';
        o[1].forEach(function (t, i) {
          if (!t.have) { const d = el('div', 'choice unknown'); d.append(el('b', '', '???'), el('small', '', t.hint)); box.append(d); return; }
          const b = button('choice', '', function () { t.use(); renderDress(); box.children[i].focus(); });
          b.setAttribute('aria-pressed', String(t.on));
          if (t.css) { const dot = el('i'); dot.style.background = t.css; b.append(dot); }
          b.append(el('b', '', t.name)); box.append(b);
        });
      });
    }
    function renderSettings() {
      const box = $('settingRows'); box.textContent = '';
      app.settings().forEach(function (s, r) {
        const row = el('div'), group = el('div', 'options'); group.setAttribute('role', 'group'); group.setAttribute('aria-label', s.name);
        s.options.forEach(function (o, i) {
          const b = button('', o.text, function () { o.use(); renderSettings(); box.children[r].querySelectorAll('button')[i].focus(); });
          b.setAttribute('aria-pressed', String(o.on)); group.append(b);
        });
        row.append(el('h3', '', s.name), group); box.append(row);
      });
    }
    /* asking: Bei diesem Spielstand fragt die Karte nach, ob er wirklich weg soll. */
    function renderPlayers(asking) {
      const box = $('playerCards'); box.textContent = '';
      app.players().forEach(function (p, i) {
        const li = el('li', 'card'), pic = el('canvas'), text = el('div'), row = el('div', 'options');
        pic.setAttribute('aria-hidden', 'true'); app.portrait(pic, p.type, true);
        if (asking === i) {
          row.append(button('', 'Behalten', function () { renderPlayers(); box.children[i].querySelector('button').focus(); }),
            button('', 'Ja, löschen', function () { p.clear(); renderPlayers(); $('playersBack').focus(); }));
          text.append(el('h3', '', p.name), el('p', '', 'Wirklich alles löschen? Das lässt sich nicht zurückholen.'), row);
        } else {
          const use = button('', p.on ? 'Ausgewählt' : 'Auswählen', function () { p.use(); app.home(); });
          use.setAttribute('aria-pressed', String(p.on)); use.setAttribute('aria-label', p.name + ': ' + use.textContent); row.append(use);
          if (!p.empty) {
            const x = button('', 'Löschen', function () { renderPlayers(i); box.children[i].querySelector('button').focus(); });
            x.setAttribute('aria-label', p.name + ': Löschen'); row.append(x);
          }
          text.append(el('h3', '', p.name), el('p', '', p.text), row);
        }
        li.append(pic, text); box.append(li);
      });
    }

    $('playBtn').addEventListener('click', function () { const f = app.feast(); if (f.open && !f.seen) f.start(); else app.start(want); });
    $('feastBtn').addEventListener('click', () => app.feast().start());
    const pages = { menu: renderMenu, dress: renderDress, settings: renderSettings, players: () => renderPlayers() };
    return { refresh: function (view) { if (pages[view]) pages[view](); }, tick: tick, open: open, redraw: function () { stale = true; } };
  }

  return { create: create };
})();
