'use strict';
/* Ein Bot spielt jedes Beispiel ganz durch, nur mit der Logik: node tools/review/bot.js
   alles = alles sammeln, raus = so schnell wie möglich zum Ausgang.
   Er kennt die Karte und sucht nie. Ein Kind braucht deutlich länger, die Zeiten taugen nur zum Vergleichen. */
const L = require('../../levels.js'), GameLogic = require('../../logic.js'), Progress = require('../../progress.js');
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], DT = 1 / 30, LIMIT = 900;

/* Schritte von x, y zu jedem erreichbaren Feld */
function steps(G, x, y) {
  const dist = new Map([[x + ',' + y, 0]]), cells = [[x, y]];
  for (const c of cells) for (const d of SIDES) {
    const n = [c[0] + d[0], c[1] + d[1]], k = n.join();
    if (dist.has(k) || G.isSolid(n[0], n[1])) continue;
    dist.set(k, dist.get(c.join()) + 1); cells.push(n);
  }
  return dist;
}

/* Alle Ziele, die der Bot gerade erreicht: { x, y, d: Schritte, look: Punkt zum Hinschauen, kind } */
function goals(G, mode) {
  const here = steps(G, Math.floor(G.px), Math.floor(G.py)), list = [];
  const at = (x, y, kind, more) => { const d = here.get(Math.floor(x) + ',' + Math.floor(y)); if (d !== undefined) list.push(Object.assign({ x: x, y: y, d: d, kind: kind }, more)); };
  /* Neben einem festen Feld stehen und dagegenlaufen */
  const beside = function (x, y, kind) {
    const c = SIDES.map((s) => [x + s[0], y + s[1]]).filter((n) => here.has(n.join())).sort((a, b) => here.get(a.join()) - here.get(b.join()))[0];
    if (c) at(c[0] + 0.5, c[1] + 0.5, kind, { look: [x + 0.5, y + 0.5] });
  };
  const pal = (type) => G.ghosts.find((g) => g.friend && g.type === type);
  const doors = () => G.map.forEach((row, y) => row.forEach((c, x) => { if (c === 'D') beside(x, y, 'tür'); }));
  G.items.forEach((o) => { if (!o.taken && (mode === 'alles' || o.type === 'K')) at(o.x, o.y, 'ding'); });
  if (mode === 'alles') {
    G.ghosts.forEach((g) => { if (!g.friend) at(g.x, g.y, 'geist', { ghost: g }); });
    G.slabs.forEach((s) => { if (s.open < 1 && (!s.gap || pal(3))) beside(s.x, s.y, s.gap ? 'spalt' : 'wand'); });
    if (pal(2)) G.fences.forEach((f) => { if (G.loot(f)) beside(f.x, f.y, 'gitter'); });
  }
  /* Lichträtsel: Lampe und Klangkristalle anschauen, gegen falsch stehende Spiegel laufen */
  const l = G.light;
  if (l && !l.solved) {
    const c = l.chimes.find((o) => !o.on);
    if (c) beside(c.x, c.y, 'licht');
    if (l.lamp && !l.lamp.on) beside(l.lamp.x, l.lamp.y, 'licht');
    else l.mirrors.forEach((m) => { if (m.dir !== m.goal) beside(m.x, m.y, 'spiegel'); });
  }
  if (G.keyCount) doors();
  const exit = [];
  const add = () => { const n = list.length; beside(Math.floor(G.exitPos[0]), Math.floor(G.exitPos[1]), 'ausgang'); exit.push(...list.splice(n)); };
  add();
  if (mode === 'raus' && exit.length) return exit;
  /* Kein Schlüssel mehr: An der Tür erscheint der Geheimstein, den leuchtet er an. */
  if (!list.length && G.secret) at(Math.floor(G.secret.fx) + 0.5, Math.floor(G.secret.fy) + 0.5, 'stein', { look: [G.secret.fx, G.secret.fy] });
  if (!list.length) doors();
  return list.length ? list.sort((a, b) => a.d - b.d) : exit;
}

function play(index, mode) {
  const e = L.EXAMPLES[index], parsed = L.parse(e.text), level = e.level === undefined ? index : e.level, events = [];
  const G = GameLogic.create((type, data) => events.push([type, data]));
  G.load(parsed, level, index);
  let t = 0, walked = 0, last = 0, gap = 0, texts = 0, words = 0, startled = 0, pushed = 0, done = false, still = 0, straight = 0;
  while (t < LIMIT && !done) {
    const cx = Math.floor(G.px), cy = Math.floor(G.py), goal = goals(G, mode)[0];
    const need = goal && { gitter: 2, spalt: 3 }[goal.kind];
    if (need) G.choose(G.ghosts.find((g) => g.friend && g.type === need));
    let to = [G.px, G.py], go = false;
    if (goal) {
      const g = goal.ghost;
      if (g && Math.hypot(g.x - G.px, g.y - G.py) < G.lamp.r * 0.7 && G.sees(g.x, g.y)) to = [g.x, g.y];
      else if (goal.d === 0) {
        go = goal.kind !== 'stein' && goal.kind !== 'licht'; to = goal.look || [goal.x, goal.y];
        const side = goal.look && (Math.abs(goal.look[0] - goal.x) > 0.1 ? G.py - goal.y : G.px - goal.x);
        if (go && Math.abs(side) > 0.12) to = [goal.x, goal.y];
      } else {
        const dist = steps(G, Math.floor(goal.x), Math.floor(goal.y)), here = dist.get(cx + ',' + cy);
        const n = SIDES.map((s) => [cx + s[0], cy + s[1]]).find((c) => dist.get(c.join()) === here - 1) || [cx, cy];
        /* Zuerst in die Feldmitte. Steht dort ein Geist im Weg, geht er einfach weiter. */
        const off = n[0] === cx ? G.px - cx - 0.5 : G.py - cy - 0.5, c = Math.abs(off) > 0.12 && straight <= 0 ? [cx, cy] : n;
        go = true; to = [c[0] + 0.5, c[1] + 0.5];
      }
    }
    const a = Math.atan2(to[1] - G.py, to[0] - G.px) - G.ang, turn = Math.atan2(Math.sin(a), Math.cos(a));
    G.ang += Math.max(-2.5 * DT, Math.min(2.5 * DT, turn));
    G.keys.up = go && Math.abs(turn) < 0.6;
    const x = G.px, y = G.py;
    G.update(DT); t += DT; straight -= DT;
    const moved = Math.hypot(G.px - x, G.py - y);
    walked += moved;
    still = G.keys.up && moved < 0.002 ? still + DT : 0;
    if (still > 1) { straight = 1.5; still = 0; }
    for (const [type, data] of events.splice(0)) {
      if (type === 'say') { texts++; words += data.text.split(/\s+/).length; }
      if (type === 'sound' && data === 'startle') startled++;
      if (type === 'sound' && data === 'boing') pushed++;
      if (['friend', 'chest', 'find'].includes(type) || (type === 'sound' && ['key', 'oil', 'star', 'door', 'stone', 'turn', 'light', 'gate'].includes(data))) { gap = Math.max(gap, t - last); last = t; }
      if (type === 'win' || (type === 'leave' && goal && goal.kind === 'ausgang')) done = true;
    }
  }
  const missing = Progress.state({ done: true, friends: G.friends, stars: G.stars, chests: G.chests, finds: G.finds }, Progress.totals(parsed)).missing;
  return { level: e.id, stufe: Math.min(2, level), fertig: done, sekunden: Math.round(t), felder: Math.round(walked), laengstePause: Math.round(gap), erschreckt: startled, schubser: pushed, texte: texts, woerter: words, fehlt: missing };
}

module.exports = { play };
if (require.main === module) for (const mode of ['alles', 'raus']) { console.log(mode); console.table(L.EXAMPLES.map((e, i) => play(i, mode))); }
