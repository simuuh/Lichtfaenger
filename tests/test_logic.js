'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../levels.js');
const GameLogic = require('../logic.js');

function start(...rows) {
  const parsed = L.parse(rows.join('\n'));
  assert.deepEqual(parsed.errors, []);
  const events = [];
  const G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed);
  return { G, events, has: (t) => events.some((e) => e[0] === t), run: (sec) => { for (let i = 0; i < sec * 60; i++) G.update(1 / 60); } };
}
const put = (G, x, y, ang) => { G.px = x + 0.5; G.py = y + 0.5; if (ang !== undefined) G.ang = ang; };
const lightSecret = (g) => {
  const s = g.G.secret;
  /* Vom Feld direkt vor dem Stein aus anleuchten. */
  put(g.G, Math.floor(s.fx), Math.floor(s.fy), Math.atan2(s.y + 0.5 - Math.floor(s.fy) - 0.5, s.x + 0.5 - Math.floor(s.fx) - 0.5));
  g.run(4);
};

/* Links eine Sackgasse. Wer dort den einzigen Schlüssel braucht, kam früher nicht mehr weiter. */
const TRAP = ['#############', '#.DSK.D.KDKE#', '#.#...#..####', '#############'];

test('Texte: nochmals zeigen, weiter zurück, kurze Meldungen zählen nicht', () => {
  const g = start('#####', '#S.E#', '#####', '#####'), last = () => g.events.filter((e) => e[0] === 'say').pop()[1].text;
  g.G.repeat();
  assert.equal(g.has('say'), false);
  g.G.say('Funki', 'eins', 1000); g.G.say('Funki', 'zwei', 1000); g.G.note('Tempo');
  g.G.repeat(); assert.equal(last(), 'zwei');
  g.G.repeat(); assert.equal(last(), 'eins');
  g.G.repeat(); assert.equal(last(), 'zwei');
  g.run(6); assert.equal(g.has('sayEnd'), true);
  g.G.repeat(); assert.equal(last(), 'zwei', 'ist nichts zu sehen, kommt der neuste Text');
});

test('Antippen: Freunde erzählen nochmals, scheue Geister verrät Funki nicht', () => {
  const g = start('#########', '#S..1...#', '#......E#', '#########'), last = () => g.events.filter((e) => e[0] === 'say').pop()[1];
  const gh = g.G.ghosts[0];
  gh.x = 4.5; gh.y = 1.5; gh.hidden = false; put(g.G, 1, 1, 0);
  assert.equal(g.G.facing(), gh);
  put(g.G, 1, 1, Math.PI); assert.equal(g.G.facing(), null);
  g.G.talk(gh); assert.equal(last().who, 'Funki'); assert.ok(last().text.includes(gh.name));
  gh.hidden = true; g.G.talk(gh); assert.ok(!last().text.includes(gh.name));
  gh.friend = true; g.G.talk(gh); assert.deepEqual([last().who, last().text], [gh.name, gh.story]);
});

test('Galerie: neun Geister mit eigener Geschichte, jedes Level beginnt mit anderen', () => {
  const all = GameLogic.FRIENDS;
  assert.equal(new Set(all.map((f) => f.name)).size, 9);
  assert.equal(new Set(all.map((f) => f.story)).size, 9);
  const seen = new Set();
  L.EXAMPLES.forEach((ex, i) => {
    const events = [], G = GameLogic.create((t, d) => events.push([t, d]));
    G.load(L.parse(ex.text), 1, i);
    G.ghosts.forEach((g) => { seen.add(g.name); assert.equal(g.story, all.find((f) => f.name === g.name).story); });
    G.ghosts[0].prog = 1.1; G.update(1 / 60);
    assert.equal(events.find((e) => e[0] === 'friend')[1], G.ghosts[0]);
  });
  assert.equal(seen.size, 9, 'in den Beispielen trifft man alle');
});

test('Truhe: öffnet sich davor, nicht durch die Wand, und nur einmal', () => {
  const g = start('#######', '#S....#', '#####.#', '#T...E#', '#######'), it = g.G.items[0];
  assert.equal(g.G.chestTotal, 1);
  g.G.px = 1.5; g.G.py = 2.75; /* dicht dran, aber in der Wand dazwischen */
  g.run(0.1); assert.equal(it.taken, false);
  put(g.G, 2, 3); g.run(0.1); assert.equal(it.taken, false);
  g.G.px = 2.2; g.run(1);
  assert.deepEqual([it.taken, g.G.chests, g.events.filter((e) => e[0] === 'chest').length], [true, 1, 1]);
});

test('Laternenfarben: eine pro Beispiel, Regenbogen wechselt, Unbekanntes wird warm', () => {
  assert.equal(GameLogic.TINTS.length, L.EXAMPLES.length + 1);
  const g = start('#####', '#S.E#', '#####', '#####');
  assert.equal(g.G.tint.id, 'warm');
  g.G.setTint('regenbogen'); const a = g.G.tint.rgb; g.run(1);
  assert.notDeepEqual(g.G.tint.rgb, a);
  assert.ok(g.G.tint.rgb.every((v) => v >= 0 && v <= 255));
  g.G.setTint('gibt es nicht'); assert.equal(g.G.tint.id, 'warm');
});

test('lange Texte bleiben länger stehen', () => {
  const g = start('#####', '#S.E#', '#####', '#####');
  g.G.say('Funki', 'x'.repeat(100), 1000);
  g.run(7); assert.equal(g.has('sayEnd'), false);
  g.run(1); assert.equal(g.has('sayEnd'), true);
});

test('Tipps unterbrechen die Geschichte eines neuen Freundes nicht', () => {
  const g = start('#########', '#SK1..DE#', '#########', '#########');
  const who = () => g.events.filter((e) => e[0] === 'say').pop()[1].who;
  const gh = g.G.ghosts[0];
  gh.prog = 1; g.run(0.05);
  assert.equal(gh.friend, true);
  put(g.G, 5, 1); g.run(1);
  assert.equal(who(), gh.name);
  g.run(5); assert.equal(who(), 'Funki');
});

test('Schlüssel öffnet die Tür und wird verbraucht', () => {
  const g = start(...TRAP);
  put(g.G, 4, 1); g.run(0.1);
  assert.equal(g.G.keyCount, 1);
  put(g.G, 5, 1); g.run(0.1);
  assert.equal(g.G.map[1][6], '.');
  assert.equal(g.G.keyCount, 0);
});

test('kein Geheimstein, solange ein Schlüssel erreichbar ist', () => {
  const g = start(...TRAP);
  put(g.G, 3, 2); put(g.G, 3, 1); g.run(0.02);
  g.G.items.forEach((it) => { it.y += it.x < 5 ? 1 : 0; });
  g.run(0.1);
  assert.equal(g.G.secret, null);
  assert.equal(g.G.map[1][2], 'D');
});

test('Sackgasse: Geheimstein erscheint und öffnet beim Anleuchten die Tür', () => {
  const g = start(...TRAP);
  put(g.G, 4, 1); g.run(0.1);
  put(g.G, 3, 1); g.run(0.1);
  assert.equal(g.G.map[1][2], '.', 'Schlüssel an der Sackgasse verbraucht');
  put(g.G, 5, 1); g.run(0.1);
  assert.ok(g.G.secret);
  assert.equal(g.G.map[1][6], 'D');
  lightSecret(g);
  assert.equal(g.G.map[1][6], '.');
  assert.equal(g.G.secret, null);
});

test('Geheimstein geht auch mit leerer Laterne', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  g.G.setLight(1);
  put(g.G, 4, 2); g.run(45);
  assert.equal(g.G.oil, 0);
  put(g.G, 5, 1); g.run(0.1);
  assert.ok(g.G.secret);
  lightSecret(g);
  assert.equal(g.G.map[1][6], '.');
});

test('normales Licht kostet kein Öl, helles schon, und leer geht es normal weiter', () => {
  const g = start('#######', '#S....#', '#....E#', '#######'), G = g.G;
  g.run(60);
  assert.deepEqual([G.lightLvl, G.oil], [0, G.OIL_MAX]);
  const normal = G.lamp.r;
  G.setLight(1); g.run(1);
  assert.ok(G.oil < G.OIL_MAX && G.lamp.r > normal);
  g.run(60);
  assert.deepEqual([G.lightLvl, G.oil, G.lamp.r], [0, 0, normal]);
  g.events.length = 0;
  G.setLight(1);
  assert.equal(G.lightLvl, 0);
  assert.ok(g.has('say'), 'Funki erklärt, warum es nicht heller wird');
});

test('eine Öl-Flasche macht das helle Licht wieder möglich', () => {
  const g = start('#######', '#S..O.#', '#....E#', '#######'), G = g.G;
  G.setLight(1); g.run(45);
  assert.equal(G.oil, 0);
  put(G, 4, 1); g.run(0.1);
  assert.equal(G.oil, 50);
  G.setLight(1);
  assert.equal(G.lightLvl, 1);
});

const HIDDEN = ['########', '#S..%.*#', '#...####', '#E..####', '########'];
test('Geheimwand: dagegenlaufen öffnet sie, vorher ist sie eine Wand', () => {
  const g = start(...HIDDEN), G = g.G, s = G.slabs[0];
  assert.deepEqual([G.slabs.length, s.look, G.isSolid(4, 1)], [1, '#', true]);
  put(G, 3, 1, 0); g.run(3);
  assert.equal(s.moving, false, 'nur davorstehen öffnet nichts');
  assert.ok(g.events.some((e) => e[0] === 'say' && /dagegen/.test(e[1].text)), 'Funki gibt einen Hinweis');
  G.keys.up = true; g.run(1);
  assert.equal(s.moving, true);
  assert.equal(G.isSolid(4, 1), true, 'zu, solange sie sich bewegt');
  g.run(4);
  assert.equal(G.isSolid(4, 1), false);
  assert.equal(G.stars, 1);
});

test('Geheimwand neben einem Regal sieht aus wie ein Regal', () => {
  const g = start('#######', '#S.B..#', '#..%..#', '#E.B..#', '#######');
  assert.equal(g.G.slabs[0].look, 'B');
});

test('liegt der Ausgang hinter einer Geheimwand, führt Funki dorthin', () => {
  const g = start('###########', '#S........#', '#.........#', '########%##', '#E........#', '###########');
  g.run(30);
  assert.ok(g.events.some((e) => e[0] === 'say' && /Luftzug/.test(e[1].text)));
});

test('wegschauen öffnet nichts', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  put(g.G, 5, 1); g.run(0.02);
  const s = g.G.secret;
  g.G.ang = Math.atan2(s.fy - g.G.py, s.fx - g.G.px) + Math.PI;
  g.run(4);
  assert.equal(g.G.map[1][6], 'D');
});

test('Fundstücke: Kristall aufheben, Blume und Falter nur mit Licht', () => {
  const g = start('###########', '#S..M.....#', '#.........#', '#...L....F#', '#........E#', '###########');
  const [m, l, f] = ['M', 'L', 'F'].map((c) => g.G.items.find((i) => i.type === c));
  assert.equal(g.G.findTotal, 3);
  put(g.G, 4, 1, 0); g.run(0.1); assert.deepEqual([m.taken, g.G.finds], [true, 1]);
  put(g.G, 2, 3, Math.PI); g.run(3); assert.deepEqual([l.prog, l.taken], [0, false], 'ohne Licht bleibt die Knospe zu');
  g.G.ang = 0; g.run(3); assert.deepEqual([l.prog, l.taken], [1, true]);
  put(g.G, 6, 3, Math.PI); g.run(3); assert.ok(Math.hypot(f.x - f.hx, f.y - f.hy) < 0.01, 'im Dunkeln bleibt der Falter da');
  g.G.ang = 0; g.run(4); assert.equal(f.taken, true);
  assert.deepEqual(g.events.filter((e) => e[0] === 'find').map((e) => e[1].find.kind), ['kristall', 'blume', 'falter']);
});

test('Fundstücke: in den Beispielen gibt es jedes genau einmal, und der Falter fliegt nie in eine Wand', () => {
  const seen = [];
  L.EXAMPLES.forEach((ex, i) => {
    const G = GameLogic.create(() => {}); G.load(L.parse(ex.text), 1, i);
    const f = G.items.find((o) => o.type === 'F');
    seen.push(...G.items.filter((o) => o.find).map((o) => o.find.name));
    for (let n = 0; n < 1200; n++) {
      if (n % 60 === 0) { const a = n; G.px = f.hx + [0, -1, 0, 1][(a / 60) % 4]; G.py = f.hy + [1, 0, -1, 0][(a / 60) % 4]; if (G.isSolid(Math.floor(G.px), Math.floor(G.py))) { G.px = f.hx; G.py = f.hy; } }
      f.taken = false; G.ang = n % 120 < 60 ? Math.atan2(f.y - G.py, f.x - G.px) : 0; G.update(1 / 60);
      assert.equal(G.isSolid(Math.floor(f.x), Math.floor(f.y)), false, ex.id);
    }
  });
  assert.equal(seen.length, 15);
  assert.deepEqual([...seen].sort(), GameLogic.FINDS.map((o) => o.name).sort());
});

test('Fundstück wartet, bis der Geist fertig erzählt hat', () => {
  const g = start('#########', '#S1.M..E#', '#.......#', '#########'), m = g.G.items[0];
  g.G.ghosts[0].prog = 1.1; put(g.G, 4, 1); g.run(1);
  assert.deepEqual([g.has('friend'), m.taken], [true, false]);
  g.run(5); assert.equal(m.taken, true);
});

test('neuer Freund feiert zuerst an Ort und Stelle', () => {
  const g = start('##########', '#S....1.E#', '#........#', '##########'), gh = g.G.ghosts[0];
  assert.equal(gh.joy, 1);
  gh.prog = 1.1; g.run(0.05); const x = gh.x;
  g.run(1); assert.ok(gh.joy > 0.3 && gh.joy < 1); assert.equal(gh.x, x);
  g.run(3); assert.equal(gh.joy, 1); assert.notEqual(gh.x, x, 'danach kommt er mit');
});

test('Ausgang meldet den Sieg', () => {
  const g = start('#####', '#S.E#', '#...#', '#####');
  put(g.G, 2, 1); g.run(0.02);
  assert.ok(g.has('win'));
});

test('Ausgang fragt, solange noch etwas fehlt', () => {
  const g = start('#########', '#S.*...E#', '#.......#', '#########'), count = (t) => g.events.filter((e) => e[0] === t).length;
  put(g.G, 6, 1); g.run(1);
  assert.deepEqual([count('leave'), count('win')], [1, 0], 'fragt einmal, nicht dauernd');
  assert.deepEqual(g.events.find((e) => e[0] === 'leave')[1], { ghosts: 0, stars: 1, chests: 0, finds: 0 });
  put(g.G, 4, 2); g.run(0.02); put(g.G, 6, 1); g.run(0.02);
  assert.deepEqual([count('leave'), count('win')], [2, 0], 'fragt nach dem Weggehen wieder');
  put(g.G, 3, 1); g.run(0.02); put(g.G, 6, 1); g.G.update(1 / 60);
  assert.deepEqual([count('leave'), count('win')], [2, 1], 'alles gefunden: keine Frage');
});

test('wird der letzte Geist am Ausgang zum Freund, erzählt er vor dem Ende fertig', () => {
  const g = start('#########', '#S..1..E#', '#.......#', '#########');
  put(g.G, 6, 1); g.run(0.02);
  assert.ok(g.has('leave'));
  g.G.ghosts[0].prog = 1.1; g.run(1);
  assert.deepEqual([g.has('friend'), g.has('win')], [true, false]);
  g.run(5);
  assert.ok(g.has('win'));
});

test('alle Beispiele: an jeder Tür ohne Schlüssel geht es weiter', () => {
  for (const e of L.EXAMPLES) {
    const g = start(...e.text.split('\n'));
    g.G.items.forEach((it) => { it.taken = true; });
    for (let y = 0; y < g.G.MH; y++) for (let x = 0; x < g.G.MW; x++) {
      if (g.G.map[y][x] !== 'D') continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map((d) => [x + d[0], y + d[1]]).find((c) => !g.G.isSolid(c[0], c[1]));
      put(g.G, n[0], n[1]); g.run(0.02);
      assert.ok(g.G.secret, e.id);
      lightSecret(g);
      assert.equal(g.G.map[y][x], '.', e.id + ' Tür ' + x + ',' + y);
    }
  }
});

test('zwei probierte Türen öffnen sich zusammen', () => {
  const g = start(...TRAP);
  g.G.items.forEach((it) => { if (it.x < 5) it.taken = true; });
  put(g.G, 5, 1); g.run(0.02);
  put(g.G, 3, 1); g.run(0.02);
  lightSecret(g);
  assert.deepEqual([g.G.map[1][2], g.G.map[1][6]], ['.', '.']);
});

test('die Kamera startet nie in einer Wand', () => {
  for (const e of L.EXAMPLES) {
    const { G } = start(...e.text.split('\n'));
    assert.equal(G.isSolid(Math.floor(G.px - G.dirX * G.camBack), Math.floor(G.py - G.dirY * G.camBack)), false, e.id);
  }
});

test('Funki steckt nie in einer Wand und bleibt beim Kind in Sicht', () => {
  for (const e of L.EXAMPLES) for (const third of [true, false]) {
    const { G } = start(...e.text.split('\n')), label = e.id + (third ? ' Schulterblick' : ' Ego');
    G.third = third; G.keys.up = true;
    let bad = 0, hidden = 0, n = 0;
    const solid = (x, y) => G.isSolid(Math.floor(x), Math.floor(y));
    for (let i = 0; i < 6000; i++) {
      /* Läuft im Zickzack an Wänden und Türen entlang, 100 Sekunden lang. */
      G.ang += Math.sin(i / 47) * 0.05 + 0.006;
      G.update(1 / 60);
      const f = G.funki; n++;
      for (const d of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) if (solid(f.x + d[0], f.y + d[1])) { bad++; break; }
      for (let k = 1; k < 20; k++) if (solid(G.px + (f.x - G.px) * k / 20, G.py + (f.y - G.py) * k / 20)) { hidden++; break; }
    }
    assert.deepEqual([bad, hidden], [0, 0], label + ' von ' + n);
  }
});

test('Joystick: vorwärts, rückwärts, drehen, loslassen', () => {
  const g = start('#########', '#...S...#', '#......E#', '#########'), x = g.G.px;
  g.G.ang = 0; g.G.stick.y = -1; g.run(0.5);
  assert.ok(g.G.px < x - 0.2, 'rückwärts');
  const back = g.G.px; g.G.stick.y = 1; g.run(1);
  assert.ok(g.G.px > back + 0.2, 'vorwärts');
  const ang = g.G.ang; g.G.stick.x = 1; g.run(0.3);
  assert.ok(g.G.ang > ang, 'rechts');
  g.G.releaseKeys();
  assert.deepEqual([g.G.stick.x, g.G.stick.y], [0, 0]);
});
