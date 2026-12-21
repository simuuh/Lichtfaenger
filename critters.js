'use strict';

/* Tiere als Dekoration, ohne DOM. Sie ändern keine Spielregel: Niemand stösst an sie, sie tragen nichts.
   create(world, theme) liefert { list, update(dt, px, py), poke(tier, px, py) }. world kommt aus logic.js.
   Ein Tier: kind, x, y, h (Höhe über dem Boden), dir, moving, phase (Schritte), curl (Igel, 0 bis 1). */
var Critters = (function () {
  const OUTSIDE = ['schlossgarten'];
  const LIVES = {
    schlossgarten: ['eichhoernchen', 'igel', 'ente', 'vogel', 'gans'],
    keller: ['maus', 'spinne', 'fledermaus', 'hamster'],
    bibliothek: ['katze', 'maus', 'spinne', 'hamster'],
    spiegelsaal: ['taube', 'katze', 'maus', 'fledermaus'],
    kueche: ['maus', 'katze', 'hamster', 'spinne'],
    kristallhoehle: ['fledermaus', 'spinne', 'maus', 'hamster']
  };
  /* speed: Tempo, shy: so nah darf das Kind kommen, rest: Pause in Sekunden,
     says: Meldung beim Antippen,
     air: fliegt immer auf dieser Höhe, flies: flattert beim Ausweichen auf, curl: rollt sich ein */
  const KINDS = {
    eichhoernchen: { name: 'ein Eichhörnchen', says: 'Keck! Das Eichhörnchen hüpft vor Schreck.', speed: 1.8, shy: 1.9, rest: [0.6, 2.6] },
    igel: { name: 'ein Igel', says: 'Schnüff, schnüff! Der Igel schnuppert an deiner Hand.', speed: 0.35, shy: 1.2, rest: [1, 4], curl: true },
    ente: { name: 'eine Ente', says: 'Quak! Die Ente watschelt davon.', speed: 0.55, shy: 0.9, rest: [1, 3] },
    gans: { name: 'eine Gans', says: 'Honk! Die Gans schlägt mit den Flügeln.', speed: 0.6, shy: 0.9, rest: [1.5, 4] },
    vogel: { name: 'ein Vogel', says: 'Piep! Der Vogel flattert auf.', speed: 0.7, shy: 1.9, rest: [0.6, 2], flies: true },
    taube: { name: 'eine Taube', says: 'Gurr! Die Taube flattert auf.', speed: 0.5, shy: 1.5, rest: [0.6, 2.5], flies: true },
    maus: { name: 'eine Maus', says: 'Fiep! Die Maus saust davon.', speed: 2.0, shy: 1.8, rest: [0.6, 3] },
    hamster: { name: 'ein Hamster', says: 'Der Hamster stopft sich schnell die Backen voll.', speed: 0.9, shy: 1.3, rest: [1, 3.5] },
    katze: { name: 'eine Katze', says: 'Schnurr! Die Katze mag dich.', speed: 0.7, shy: 0.6, rest: [2, 6], visits: true },
    schmetterling: { name: 'ein Schmetterling', says: 'Der Schmetterling tanzt um dich herum.', speed: 0.7, shy: 0, rest: [0, 0.6], air: 0.65 },
    fledermaus: { name: 'eine Fledermaus', says: 'Flatter, flatter! Die Fledermaus dreht eine Runde.', speed: 1.5, shy: 0, rest: [0, 0.2], air: 1.15 },
    spinne: { name: 'eine Spinne', says: 'Die Spinne winkt mit einem Bein.', speed: 0, shy: 1.3, rest: [1, 1], hangs: true }
  };
  const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  function create(world, theme) {
    const map = world.map, list = [], lives = LIVES[theme] || LIVES.keller;
    let seed = map.length * 131 + map[0].length * 17 + lives.length, time = 0;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) / 0x800000; };
    const between = (r) => r[0] + rnd() * (r[1] - r[0]);

    function add(kind, c) {
      const K = KINDS[kind], a = {
        kind: kind, x: c[0] + 0.5, y: c[1] + 0.5, h: K.air || 0, dir: rnd() * 6, moving: false, phase: rnd() * 6, curl: 0,
        cx: c[0] + 0.5, cy: c[1] + 0.5, path: [], wait: rnd() * 2, think: 0, hurry: false, hop: 0, seed: rnd() * 6
      };
      if (K.hangs) {
        const d = SIDES.find((o) => world.isSolid(c[0] + o[0], c[1] + o[1])) || [0, 0];
        a.x += d[0] * 0.28; a.y += d[1] * 0.28; a.h = 0.9;
      }
      list.push(a);
    }

    const free = [];
    map.forEach((row, y) => row.forEach(function (c, x) {
      if (c === '.' && Math.hypot(x + 0.5 - world.px, y + 0.5 - world.py) > 2) free.push([x, y]);
    }));
    const spot = (ok) => {
      for (let i = 0; i < 30 && free.length; i++) {
        const k = Math.floor(rnd() * free.length);
        if (!ok || ok(free[k])) return free.splice(k, 1)[0];
      }
      return null;
    };
    const byWall = (c) => SIDES.some((o) => map[c[1] + o[1]][c[0] + o[0]] === '#');
    const n = Math.min(8, Math.floor(free.length / 14));
    for (let i = 0; i < n; i++) {
      const kind = lives[i % lives.length], c = spot(KINDS[kind].hangs && byWall);
      if (c) add(kind, c);
    }
    if (OUTSIDE.indexOf(theme) >= 0) for (let i = 0; i < Math.min(5, Math.ceil(free.length / 25)); i++) { const c = spot(); if (c) add('schmetterling', c); }

    /* Tiere am Boden und Tiere in der Luft stören sich nicht, Spinnen hängen für sich. */
    const sharesFloor = (a, b) => b !== a && !KINDS[b.kind].hangs && !KINDS[a.kind].air === !KINDS[b.kind].air;
    /* Jedes Ziel gehört einem Tier allein: Ist dort schon eines oder geht eines hin, ist das Feld vergeben. */
    const taken = (a, x, y) => list.some(function (b) {
      if (!sharesFloor(a, b)) return false;
      const to = b.path.length ? b.path[b.path.length - 1] : [Math.floor(b.cx), Math.floor(b.cy)];
      return to[0] === x && to[1] === y;
    });
    /* Sitzt dort ein anderes? Dann geht man aussen herum, nur auf der Flucht nicht. */
    const sits = (a, x, y) => list.some((b) => sharesFloor(a, b) && !b.path.length && Math.floor(b.cx) === x && Math.floor(b.cy) === y);
    /* Geht dicht vor diesem Tier ein anderes in dieselbe Richtung, lässt es ihm den Vortritt. */
    function behind(a) {
      const p = a.path[0], dx = p[0] + 0.5 - a.cx, dy = p[1] + 0.5 - a.cy, d = Math.hypot(dx, dy);
      if (d < 0.001) return false;
      return list.some(function (b, i) {
        if (!sharesFloor(a, b) || !b.path.length || Math.hypot(b.cx - a.cx, b.cy - a.cy) > 0.6) return false;
        if ((Math.cos(b.dir) * dx + Math.sin(b.dir) * dy) / d < 0.9) return false;
        const ahead = ((b.cx - a.cx) * dx + (b.cy - a.cy) * dy) / d;
        return ahead > 0.02 || (ahead > -0.02 && i < list.indexOf(a));
      });
    }

    /* Läuft zu einem Feld in der Nähe. away: möglichst weit weg vom Kind und nicht an ihm vorbei. */
    function go(a, px, py, away) {
      const cx = Math.floor(a.cx), cy = Math.floor(a.cy);
      const area = world.flood(cx, cy, away ? (x, y) => Math.hypot(x + 0.5 - px, y + 0.5 - py) < 1 : (x, y) => sits(a, x, y));
      const near = area.cells.filter((c) => { const k = area.dist(c[0], c[1]); return k > 0 && k <= (away ? 6 : 4) && !taken(a, c[0], c[1]); });
      if (!near.length) return false;
      let to = near[Math.floor(rnd() * near.length)];
      if (away) {
        const gap = (c) => Math.hypot(c[0] + 0.5 - px, c[1] + 0.5 - py);
        to = near.reduce((b, c) => (gap(c) > gap(b) ? c : b));
        if (gap(to) <= Math.hypot(a.cx - px, a.cy - py)) return false;
      }
      a.path = area.path(to[0], to[1]);
      return true;
    }
    /* Die Katze kommt manchmal zu Besuch und setzt sich zum Kind. */
    function visit(a, px, py) {
      const p = world.flood(Math.floor(a.cx), Math.floor(a.cy), (x, y) => sits(a, x, y)).path(Math.floor(px), Math.floor(py));
      if (!p || p.length < 2 || p.length > 7) return false;
      const to = p[p.length - 2];
      if (taken(a, to[0], to[1])) return false;
      a.path = p.slice(0, -1);
      return true;
    }

    function step(a, speed, dt) {
      let left = speed * dt;
      while (a.path.length && left > 0) {
        const dx = a.path[0][0] + 0.5 - a.cx, dy = a.path[0][1] + 0.5 - a.cy, d = Math.hypot(dx, dy);
        if (d > 0.001) a.dir = Math.atan2(dy, dx);
        if (d <= left) { a.cx += dx; a.cy += dy; left -= d; a.path.shift(); }
        else { a.cx += dx / d * left; a.cy += dy / d * left; left = 0; }
      }
    }

    /* Das Kind tippt ein Tier an: Es hüpft und läuft davon. Katze und Igel bleiben da. */
    function poke(a, px, py) {
      const K = KINDS[a.kind];
      if (a.hop > 0) return false;
      a.hop = 0.5;
      if (K.hangs || K.air || K.curl || K.visits) { a.wait = Math.max(a.wait, 2.5); if (K.visits) { a.path = []; a.dir = Math.atan2(py - a.cy, px - a.cx); } return true; }
      a.think = 0.5;
      if (go(a, px, py, true)) { a.hurry = true; center(a); }
      return true;
    }

    function update(dt, px, py) {
      time += dt;
      for (const a of list) {
        const K = KINDS[a.kind], d = Math.hypot(a.x - px, a.y - py), ease = Math.min(1, dt * 4);
        if (K.hangs) {
          /* Spinne: lässt sich am Faden auf und ab, klettert hoch, wenn jemand kommt */
          a.moving = d < K.shy;
          a.h += ((a.moving ? 1.35 : 0.95 + 0.25 * Math.sin(time * 0.5 + a.seed)) - a.h) * Math.min(1, dt * 2);
          a.phase += dt * (a.moving ? 14 : 3);
          continue;
        }
        a.wait -= dt; a.think -= dt;
        if (a.hop > 0) a.hop = Math.max(0, a.hop - dt);
        if (!K.air && !K.flies) a.h = 0.16 * Math.sin(Math.PI * a.hop / 0.5);
        if (K.curl) {
          a.curl += ((d < K.shy ? 1 : 0) - a.curl) * ease;
          if (d < K.shy) { a.moving = false; a.path = []; continue; }
        } else if (d < K.shy && !a.hurry && a.think <= 0) {
          /* Erst auf die Feldmitte zurück, dann los: So schneidet kein Tier eine Wandecke. */
          a.think = 0.5;
          if (go(a, px, py, true)) { a.hurry = true; center(a); }
        }
        if (!a.path.length && a.wait <= 0) {
          if ((K.visits && rnd() < 0.5 && visit(a, px, py)) || go(a, px, py, false)) center(a);
          else a.wait = 2;
        }
        a.moving = a.path.length > 0 && !behind(a);
        if (a.moving) {
          step(a, K.speed * (a.hurry ? 1.7 : 1), dt);
          a.phase += dt * (6 + K.speed * 6);
          if (!a.path.length) { a.wait = between(K.rest); a.hurry = false; }
        }
        if (K.air) {
          const w = 0.14;
          a.phase += dt * 8;
          a.x = a.cx + w * Math.sin(time * 1.7 + a.seed * 3); a.y = a.cy + w * Math.cos(time * 2.1 + a.seed * 5);
          a.h = K.air + 0.16 * Math.sin(time * 1.3 + a.seed) + 0.05 * Math.sin(time * 4 + a.seed * 2);
        } else {
          a.x = a.cx; a.y = a.cy;
          if (K.flies) a.h += ((a.hurry ? 0.75 : 0) - a.h) * ease;
        }
      }
    }
    function center(a) {
      const x = Math.floor(a.cx), y = Math.floor(a.cy), p = a.path[0];
      if (Math.abs(p[0] === x ? a.cx - x - 0.5 : a.cy - y - 0.5) > 0.02) a.path.unshift([x, y]);
    }

    return { list: list, update: update, poke: poke };
  }

  return { create: create, KINDS: KINDS, LIVES: LIVES, OUTSIDE: OUTSIDE };
})();

if (typeof module !== 'undefined') module.exports = Critters;
