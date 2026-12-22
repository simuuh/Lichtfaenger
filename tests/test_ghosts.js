'use strict';
/* Verhalten der Geister: verstecken, hervorschauen, davonhuschen, Freund werden. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');

const DT = 1 / 30;
function start(text, difficulty, openDoors) {
  const parsed = L.parse(text);
  assert.deepEqual(parsed.errors, []);
  if (openDoors) parsed.rows = parsed.rows.map((r) => r.replace(/[DX]/g, '.'));
  const events = [];
  const G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed, difficulty);
  return { G, events, run: (sec, each) => { for (let i = 0; i < sec / DT; i++) { G.update(DT); if (each) each(); } } };
}
/* Gleiche Schritte wie los in logic.js. Sonst meint der Bot an einer Wandecke, er sehe den Geist, und bleibt für immer stehen. */
function los(G, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.15);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (G.isSolid(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false;
  }
  return true;
}
/* Abstand in Schritten von jedem Feld zu x, y */
function steps(G, x, y) {
  const dist = new Map([[x + ',' + y, 0]]), cells = [[x, y]];
  for (const c of cells) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = [c[0] + d[0], c[1] + d[1]];
    if (G.isSolid(n[0], n[1]) || dist.has(n.join())) continue;
    dist.set(n.join(), dist.get(c.join()) + 1); cells.push(n);
  }
  return dist;
}
/* Spielt wie ein Kind: zum Geist laufen, hinschauen, leuchten. */
function chase(G, g) {
  const d = Math.hypot(g.x - G.px, g.y - G.py), cx = Math.floor(G.px), cy = Math.floor(G.py);
  let tx = g.x, ty = g.y;
  const sees = d < G.lamp.r * 0.7 && los(G, G.px, G.py, g.x, g.y);
  if (!sees) {
    const dist = steps(G, Math.floor(g.x), Math.floor(g.y)), here = dist.get(cx + ',' + cy);
    assert.notEqual(here, undefined, g.name + ' ist nicht erreichbar');
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map((o) => [cx + o[0], cy + o[1]]).find((c) => dist.get(c.join()) === here - 1) || [cx, cy];
    const off = n[0] === cx ? G.px - cx - 0.5 : G.py - cy - 0.5, to = Math.abs(off) > 0.12 ? [cx, cy] : n;
    tx = to[0] + 0.5; ty = to[1] + 0.5;
  }
  G.ang = Math.atan2(ty - G.py, tx - G.px);
  G.keys.up = !sees;
}

test('jeder Geist bleibt erreichbar, flieht höchstens zweimal und wird ein Freund', () => {
  for (const e of L.EXAMPLES) for (const level of [0, 1, 2]) {
    const { G } = start(e.text, level, true), label = e.id + ' Stufe ' + level;
    let t = 0;
    for (; t < 400 && G.friends < G.ghosts.length; t += DT) {
      chase(G, G.ghosts.filter((g) => !g.friend).sort((a, b) => Math.hypot(a.x - G.px, a.y - G.py) - Math.hypot(b.x - G.px, b.y - G.py))[0]);
      G.update(DT);
      for (const g of G.ghosts) {
        assert.equal(G.isSolid(Math.floor(g.x), Math.floor(g.y)), false, label + ': ' + g.name + ' steckt in der Wand');
        assert.ok(g.fled <= level, label + ': ' + g.name + ' flieht zu oft');
      }
    }
    assert.equal(G.friends, G.ghosts.length, label + ': ' + JSON.stringify(G.ghosts.map((g) => [g.name, g.state, g.prog])));
    assert.ok(G.ghosts.every((g) => g.state === 'freund'));
  }
});

test('hinter geschlossenen Türen bleiben die Geister in ihrem Bereich', () => {
  for (const e of L.EXAMPLES) {
    const { G, run } = start(e.text, 2), rows = L.parse(e.text).rows;
    const home = [];
    rows.forEach((r, y) => [...r].forEach((c, x) => { if ('123'.includes(c)) home.push(steps(G, x, y)); }));
    run(60, () => G.ghosts.forEach((g, i) => assert.ok(home[i].has(Math.floor(g.x) + ',' + Math.floor(g.y)), e.id + ' ' + g.name)));
  }
});

test('Level 1 ist einfach, danach sind die Geister am Start versteckt und ausser Sicht', () => {
  const easy = start(L.EXAMPLES[0].text, 0).G;
  assert.deepEqual(easy.ghosts.map((g) => [g.type, g.state]).sort(), [[1, 'neugierig'], [2, 'neugierig'], [3, 'versteckt']]);
  for (const i of [1, 2, 3, 5, 6]) {
    const { G } = start(L.EXAMPLES[i].text, i);
    for (const g of G.ghosts) {
      assert.equal(g.state, 'versteckt'); assert.equal(g.hidden, true);
      assert.equal(los(G, G.px, G.py, g.x, g.y), false, g.name + ' ist gleich zu sehen');
    }
  }
});

const ROOMS = ['###############', '#S......#.....#', '#.......#.###.#', '#.......#.#...#', '#....1....#.E##', '#.......#.###.#', '#.......#.....#', '###############'];
const room = (type) => ROOMS.join('\n').replace('1', type);

test('versteckt → neugierig: Geister kommen hervor, aber nie ganz nah', () => {
  for (const type of ['1', '2', '3']) {
    const g = start(room(type), 1), G = g.G, gh = G.ghosts[0];
    G.px = 6.5; G.py = 4.5; G.ang = Math.PI;
    let seen = false, near = 99;
    g.run(40, () => { if (gh.state === 'neugierig') { seen = true; near = Math.min(near, Math.hypot(gh.x - G.px, gh.y - G.py)); } });
    if (type !== '3') assert.ok(seen, 'Typ ' + type + ' schaut nie hervor');
    assert.ok(near > 1.2, 'Typ ' + type + ' kommt zu nah: ' + near);
  }
});

test('neugierig → erschrocken → versteckt → zutraulich → Freund, der mitläuft', () => {
  const g = start(room('1'), 1), G = g.G, gh = G.ghosts[0], seen = [];
  for (let t = 0; t < 120 && !gh.friend; t += DT) {
    chase(G, gh); G.update(DT);
    if (seen[seen.length - 1] !== gh.state) seen.push(gh.state);
  }
  G.keys.up = false;
  const order = ['erschrocken', 'versteckt', 'zutraulich', 'freund'];
  assert.deepEqual(seen.filter((s, i) => order.includes(s) && i >= seen.indexOf('erschrocken')), order, seen.join());
  assert.ok(g.events.some((e) => e[0] === 'sound' && e[1] === 'startle'));
  /* Das Kind geht weg, der Freund kommt nach. */
  G.px = 1.5; G.py = 1.5; g.run(13);
  assert.ok(Math.hypot(gh.x - G.px, gh.y - G.py) < 2.5, 'Freund bleibt zurück');
});

const said = (g, re) => g.events.some((e) => e[0] === 'say' && re.test(e[1].text));
const sounds = (g, re) => g.events.filter((e) => e[0] === 'sound' && re.test(e[1])).map((e) => e[1]);

test('Schüchterner: sanftes Licht mit Abstand macht ihn zum Freund, ohne dass er flieht', () => {
  const g = start(room('3'), 2), G = g.G, gh = G.ghosts[0];
  for (let t = 0; t < 120 && !gh.friend; t += DT) { chase(G, gh); G.update(DT); }
  assert.deepEqual([gh.friend, gh.fled], [true, 0]);
});

test('Schüchterner: helles Licht blendet ihn, er flieht leise, und Funki erklärt warum', () => {
  const g = start(room('3'), 1), G = g.G, gh = G.ghosts[0];
  let dazzled = false;
  G.lightLvl = 1;
  for (let t = 0; t < 30; t += DT) { chase(G, gh); G.update(DT); dazzled = dazzled || gh.dazzled; }
  assert.equal(G.lightLvl, 1, 'das Öl reicht für den Test');
  assert.deepEqual([dazzled, gh.friend, gh.fled], [true, false, 1]);
  assert.ok(said(g, /zu hell/));
  assert.deepEqual(sounds(g, /startle|giggle/), []);
  G.lightLvl = 0;
  for (let t = 0; t < 120 && !gh.friend; t += DT) { chase(G, gh); G.update(DT); }
  assert.deepEqual([gh.friend, gh.dazzled], [true, false]);
});

test('Schüchterner: Wer zu nah kommt, erschreckt ihn', () => {
  const g = start(room('3'), 1), G = g.G, gh = G.ghosts[0];
  for (let t = 0; t < 60 && gh.state !== 'neugierig'; t += DT) { chase(G, gh); G.update(DT); }
  assert.equal(gh.state, 'neugierig');
  G.keys.up = false; gh.x = 5.5; gh.y = 4.5; G.px = 4.3; G.py = 4.5; G.update(DT);
  assert.deepEqual([gh.state, gh.fled], ['erschrocken', 1]);
  assert.ok(said(g, /zu nah/));
});

test('Flüsterer: Wer ruhig steht, macht ihn viel schneller bunt', () => {
  const speed = function (level, walks) {
    const g = start('###########\n#S.......1#\n#########E#\n###########', level), G = g.G, gh = G.ghosts[0];
    G.px = 6.5; G.ang = 0; G.keys.down = walks;
    g.run(0.3); const p = gh.prog; g.run(0.3);
    return [gh.prog - p, g];
  };
  const [still] = speed(1, false), [walking, g] = speed(1, true);
  assert.ok(still > walking * 2, still + ' und ' + walking);
  assert.ok(said(g, /Bleib stehen/));
  assert.ok(speed(0, true)[0] > walking * 1.5, 'im einfachen Level bremst Laufen kaum');
});

test('Hüpfer: Dreimal erwischen, pro Landung zählt es einmal', () => {
  for (const level of [0, 1, 2]) {
    const g = start(room('2'), level), G = g.G, gh = G.ghosts[0];
    let landings = 0, was = gh.grounded, last = 0, at = -1;
    for (let t = 0; t < 120 && !gh.friend; t += DT) {
      chase(G, gh); G.update(DT);
      if (gh.grounded && !was) landings++;
      was = gh.grounded;
      if (gh.catches > last) { assert.equal(gh.catches, last + 1); assert.notEqual(landings, at, 'zweimal in einer Landung'); last = gh.catches; at = landings; }
    }
    assert.deepEqual([gh.friend, gh.catches, gh.fled], [true, 3, level], 'Stufe ' + level);
    assert.deepEqual(sounds(g, /^note/), ['note2', 'note1']);
  }
});

test('im einfachen Level stört helles Licht den Schüchternen nicht', () => {
  const g = start(room('3'), 0), G = g.G, gh = G.ghosts[0];
  G.lightLvl = 1;
  for (let t = 0; t < 30 && !gh.friend; t += DT) { chase(G, gh); G.update(DT); }
  assert.deepEqual([gh.friend, gh.fled], [true, 0]);
});

test('ohne Versteck in Reichweite bleibt der Geist stehen', () => {
  const g = start('#######\n#S...1#\n#####E#\n#######', 2), G = g.G, gh = G.ghosts[0];
  for (let t = 0; t < 60 && !gh.friend; t += DT) { chase(G, gh); G.update(DT); }
  assert.equal(gh.friend, true);
});

test('Kichern verrät das Regal, und Funki hilft nach einer Weile', () => {
  const g = start(L.EXAMPLES[1].text, 1), G = g.G, gh = G.ghosts.find((o) => o.type === 2);
  assert.ok(gh.shelf, 'Hüpfer versteckt sich nicht am Regal');
  assert.equal(G.isSolid(gh.shelf[0], gh.shelf[1]), true);
  /* Nahe dran, aber mit dem Rücken zu ihm. */
  let giggled = false;
  G.px = 8.5; G.py = 5.5;
  for (let t = 0; t < 12; t += DT) { G.ang = Math.atan2(G.py - gh.y, G.px - gh.x); G.update(DT); giggled = giggled || gh.giggle > 0; }
  assert.ok(giggled);
  const h = start(L.EXAMPLES[1].text, 1);
  h.run(30);
  assert.ok(h.events.some((e) => e[0] === 'say' && /Ich höre einen Geist/.test(e[1].text)));
});

test('Geister überlagern sich nicht, weder scheu noch als Freunde', () => {
  for (const e of L.EXAMPLES) for (const level of [0, 1, 2]) {
    const { G } = start(e.text, level, true), close = new Map(), spots = [];
    let worst = 0, who = '';
    G.map.forEach((r, y) => r.forEach((c, x) => { if (c === '.') spots.push([x + 0.5, y + 0.5]); }));
    const watch = () => {
      G.update(DT);
      G.ghosts.forEach((a, i) => {
        if (!a.job) assert.equal(G.isSolid(Math.floor(a.x), Math.floor(a.y)), false, a.name + ' steckt in der Wand');
        G.ghosts.slice(0, i).forEach((b, k) => {
          const key = i + ':' + k, t = Math.hypot(a.x - b.x, a.y - b.y) < 0.4 ? (close.get(key) || 0) + DT : 0;
          close.set(key, t); if (t > worst) { worst = t; who = a.name + ' (' + a.state + ') und ' + b.name + ' (' + b.state + ')'; }
        });
      });
    };
    for (let t = 0; t < 400 && G.friends < G.ghosts.length; t += DT) {
      chase(G, G.ghosts.filter((g) => !g.friend).sort((a, b) => Math.hypot(a.x - G.px, a.y - G.py) - Math.hypot(b.x - G.px, b.y - G.py))[0]);
      watch();
    }
    /* Danach laufen alle Freunde mit, wohin das Kind auch geht. */
    G.keys.up = false;
    for (let n = 0; n < 12; n++) {
      [G.px, G.py] = spots[(n * 37) % spots.length];
      G.ghosts.forEach((g) => { g.follow = 14; });
      for (let t = 0; t < 8; t += DT) watch();
    }
    /* Kurz aneinander vorbeigehen ist in Ordnung. */
    assert.ok(worst < 1, e.id + ' Stufe ' + level + ': ' + who + ' ' + worst.toFixed(1) + ' Sekunden lang übereinander');
  }
});
