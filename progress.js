'use strict';

/* Fortschritt im Schloss, ohne DOM und Speicher. Läuft auch in Node.
   Ein Eintrag pro Level: { done, friends, stars, chests, finds }, jeweils der beste Wert. */
var Progress = (function () {
  const PARTS = ['friends', 'stars', 'chests', 'finds'];

  /* So viel gibt es in einem Level (Ergebnis von LevelTools.parse). */
  function totals(parsed) {
    const c = parsed.counts;
    return { friends: c['1'] + c['2'] + c['3'], stars: c['*'], chests: c.T, finds: c.M + c.L + c.F };
  }
  const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  function merge(a, b) {
    const x = a || {}, y = b || {}, out = { done: x.done === true || y.done === true };
    PARTS.forEach((k) => { out[k] = Math.max(num(x[k]), num(y[k])); });
    return out;
  }
  const found = (e) => PARTS.reduce((n, k) => n + num((e || {})[k]), 0);

  /* id: neu, angefangen, geschafft oder alles. missing: so viel wartet noch. */
  function state(entry, total) {
    const e = merge(entry), missing = PARTS.reduce((n, k) => n + Math.max(0, total[k] - e[k]), 0);
    return { id: !e.done ? (found(e) ? 'angefangen' : 'neu') : missing ? 'geschafft' : 'alles', missing: missing };
  }

  /* Wohin führt «Weiterspielen»? list: [{ entry, total }] in der Reihenfolge der Levels.
     why: start (noch nie gespielt), weiter (nächstes Level), suchen (alle geschafft, es fehlt noch etwas), fertig. */
  function next(list) {
    const s = list.map((o) => state(o.entry, o.total).id), open = s.findIndex((id) => id === 'neu' || id === 'angefangen');
    if (s.every((id) => id === 'neu')) return { index: 0, why: 'start' };
    if (open >= 0) return { index: open, why: 'weiter' };
    const rest = s.indexOf('geschafft');
    return rest >= 0 ? { index: rest, why: 'suchen' } : { index: 0, why: 'fertig' };
  }

  return { totals: totals, merge: merge, found: found, state: state, next: next };
})();

if (typeof module !== 'undefined') module.exports = Progress;
