'use strict';

var LevelTools = (function () {
  var THEMES = ['keller', 'bibliothek', 'spiegelsaal', 'schlossgarten', 'kueche', 'kristallhoehle'];
  /* So stehen die Themen in Texten für Kinder. Umlaute sind beim Schreiben erlaubt. */
  var THEME_LIST = 'keller, bibliothek, spiegelsaal, schlossgarten, küche, kristallhöhle';
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var ALLOWED = '#.SEKDO*123B%TMLF';
  var ITEM_NAMES = {
    K: 'Schlüssel (K)', O: 'Öl (O)', '*': 'Stern (*)', T: 'Truhe (T)',
    M: 'Magiekristall (M)', L: 'Leuchtblume (L)', F: 'Leuchtfalter (F)',
    '1': 'Flüsterer (1)', '2': 'Hüpfer (2)', '3': 'Schüchterner (3)'
  };

  /* photo: Standort und Blickrichtung für das Bild in der Lobby */
  var EXAMPLES = [
    {
      id: 'keller',
      photo: [6.5, 3.5, 0],
      title: 'Level 1: Der Keller',
      text: [
        'Name: Der Keller',
        'Thema: keller',
        '####################',
        '#S...#....M#......F#',
        '#....#.....#...2...#',
        '#.......1..D.......#',
        '#....#..#..#...#...#',
        '#.K..#..O..#...*..E#',
        '#..#.#.....#...#...#',
        '#L...#.....#...3...#',
        '########%###########',
        '########.T*#########',
        '####################'
      ].join('\n')
    },
    {
      id: 'bibliothek',
      photo: [12.6, 3.6, 0.45],
      title: 'Level 2: Die Bibliothek',
      text: [
        'Name: Die Bibliothek',
        'Thema: bibliothek',
        '######################',
        '#S...#....*%.T*####E##',
        '#....#.BBB.########D##',
        '#....#.....#........F#',
        '#.K..#.BBB.#....1....#',
        '#..........#.........#',
        '#....#.BBB.#M.BBBB...#',
        '#....#.....D.........#',
        '#.O..#.....#.*.BB....#',
        '#....#..2..#.........#',
        '#....#.BBB.#....K....#',
        '#L...#...3.#.....O...#',
        '######################'
      ].join('\n')
    },
    {
      id: 'spiegelsaal',
      photo: [11.5, 9.5, -1.57],
      title: 'Level 3: Der Spiegelsaal',
      text: [
        'Name: Der Spiegelsaal',
        'Thema: spiegelsaal',
        '##########################',
        '#S....#..........M#.....E#',
        '#.....#..#.....#..#......#',
        '#..K..D.....2......D.....#',
        '#.....#..#.....#..#......#',
        '#######...........########',
        '#.*...#..#.....#..#......#',
        '#...........1......#..*..#',
        '#..K..#..#.....#..#..3...#',
        '#L....#...........#......#',
        '#.....#########.###......#',
        '#.........O.............F#',
        '#####%####################',
        '#####.T*##################',
        '##########################'
      ].join('\n')
    },
    {
      id: 'schlossgarten',
      photo: [6.5, 5.5, -0.5],
      title: 'Level 4: Der Schlossgarten',
      text: [
        'Name: Der Schlossgarten',
        'Thema: schlossgarten',
        '########################',
        '#S...#......F#....*#..E#',
        '#....#..##...#..#..#...#',
        '#.K..D..##...D..#..##D##',
        '#....#.......#..#.....M#',
        '##.###..1....#..####...#',
        '#L.#.......###.......2.#',
        '#..####.##..........#..#',
        '#.O..##.##..##.##...#..#',
        '#....#...K..##.##.K.#3.#',
        '#.*..#.................#',
        '########%###############',
        '########.T*#############',
        '########################'
      ].join('\n')
    },
    {
      id: 'blumenwiese',
      photo: [2.5, 6.5, -0.4],
      title: 'Ausflug: Die Blumenwiese (einfach)',
      level: 0, /* so leicht wie Level 1 */
      text: [
        'Name: Die Blumenwiese',
        'Thema: schlossgarten',
        '################',
        '#S...........###',
        '#......*.....#E#',
        '#...##....1....#',
        '#...##........F#',
        '#........##....#',
        '#.2......##..O.#',
        '#L.............#',
        '#......3....*.M#',
        '#####%##########',
        '#####.T#########',
        '################'
      ].join('\n')
    },
    {
      id: 'kueche',
      photo: [2.5, 2.5, 0.9],
      title: 'Level 5: Die Schlossküche',
      text: [
        'Name: Die Schlossküche',
        'Thema: kueche',
        '########################',
        '#S....#....2...#......F#',
        '#.....#.BB..BB.#.BBBB..#',
        '#..K..#........#....1..#',
        '#.....#.BB..BB...BBBB..#',
        '#.....#........#.......#',
        '###.###...*....####D####',
        '#.....#.BB..BB.#.......#',
        '#.L...#........#.BB.BB.#',
        '#........O.....#...3...#',
        '#.....#.BB..BB.#.BB.BB.#',
        '#.....#........#.*...#E#',
        '#####%####D#############',
        '#####.T*##....K.....*.M#',
        '########################'
      ].join('\n')
    },
    {
      id: 'kristallhoehle',
      photo: [5.5, 11.5, 3.6],
      title: 'Level 6: Die Kristallhöhle',
      text: [
        'Name: Die Kristallhöhle',
        'Thema: kristallhoehle',
        '##########################',
        '##S..####...*####....#####',
        '#.....##..#...##...2...###',
        '#..##.....##......##....##',
        '##.###..####..##.####...##',
        '##..##.####..####.###.K.##',
        '#....#..##..##...1..######',
        '#.L..##....##..##.......##',
        '##...####.###.####..##...#',
        '###D####...#...##..####..#',
        '##...##..#....###.##.....#',
        '#..3..#.###.F.##..#...O..#',
        '#.K...#.####.###.###..*.##',
        '###%###..M##...D....######',
        '##.T*####.####.###....E###',
        '##########################'
      ].join('\n')
    },
    {
      id: 'backstube',
      photo: [2.5, 6.5, -0.5],
      title: 'Ausflug: Die Backstube (einfach)',
      level: 0,
      text: [
        'Name: Die Backstube',
        'Thema: kueche',
        '################',
        '#S.....#.......#',
        '#......#.BB.2..#',
        '#..BB......BB..#',
        '#..BB..1.*.....#',
        '#.............F#',
        '#L.....#..BB...#',
        '#......#.....3.#',
        '#.O.*..#...M.#E#',
        '####%###########',
        '####.T##########',
        '################'
      ].join('\n')
    }
  ];

  var TEMPLATE = [
    'Name: Mein Level',
    'Thema: keller',
    '############',
    '#S...#.....#',
    '#....D...E.#',
    '#.K..#...*.#',
    '############'
  ].join('\n');

  function popcount(n) {
    var c = 0;
    while (n) { c += n & 1; n >>>= 1; }
    return c;
  }

  function parse(text) {
    var res = {
      name: 'Eigenes Level', theme: 'keller', rows: [], w: 0, h: 0,
      errors: [], warnings: [], start: null, exit: null, counts: {}, ok: false
    };
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var raw = [];
    var i, j, m;
    for (i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+$/, '');
      m = /^\s*(name|titel)\s*:\s*(.*)$/i.exec(line);
      if (m) { var nm = m[2].trim().slice(0, 40); if (nm) res.name = nm; continue; }
      m = /^\s*(thema|theme)\s*:\s*(.*)$/i.exec(line);
      if (m) {
        var v = m[2].trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
        if (THEMES.indexOf(v) >= 0) res.theme = v;
        else res.warnings.push('Das Thema "' + m[2].trim() + '" kenne ich nicht. Es gibt: ' + THEME_LIST + '.');
        continue;
      }
      if (/^\s*\/\//.test(line) || line.trim() === '') continue;
      raw.push({ s: line, n: i + 1 });
    }

    var bad = 0;
    var grid = raw.map(function (r) {
      var out = '';
      for (j = 0; j < r.s.length; j++) {
        var c = r.s.charAt(j);
        if (c === ' ') { out += '#'; continue; }
        var u = c.toUpperCase();
        if (ALLOWED.indexOf(u) < 0) {
          if (bad < 5) res.errors.push('Zeile ' + r.n + ': Das Zeichen "' + c + '" kenne ich nicht.');
          bad++;
          out += '#';
        } else out += u;
      }
      return out;
    });
    if (bad > 5) res.errors.push('… und ' + (bad - 5) + ' weitere unbekannte Zeichen.');

    var w = 0;
    grid.forEach(function (r) { if (r.length > w) w = r.length; });
    var h = grid.length;
    if (w < 5 || h < 4) { res.errors.push('Das Level ist zu klein (mindestens 5 x 4 Felder).'); return res; }
    if (w > 40 || h > 40) { res.errors.push('Das Level ist zu gross (höchstens 40 x 40 Felder).'); return res; }
    grid = grid.map(function (r) { while (r.length < w) r += '#'; return r; });
    res.rows = grid; res.w = w; res.h = h;

    var counts = { S: 0, E: 0, K: 0, D: 0, O: 0, '*': 0, T: 0, M: 0, L: 0, F: 0, '1': 0, '2': 0, '3': 0, '%': 0 };
    var x, y;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var ch = grid[y].charAt(x);
        if (counts.hasOwnProperty(ch)) counts[ch]++;
        if (ch === 'S' && !res.start) res.start = [x, y];
        if (ch === 'E' && !res.exit) res.exit = [x, y];
      }
    }
    res.counts = counts;
    if (counts.S === 0) res.errors.push('Es fehlt ein Start (S).');
    if (counts.S > 1) res.errors.push('Du hast mehrere Starts (S). Es darf nur einen geben.');
    if (counts.E === 0) res.errors.push('Es fehlt ein Ausgang (E).');
    if (counts.E > 1) res.errors.push('Es darf nur einen Ausgang (E) geben.');
    if (res.errors.length) return res;

    analyze(res);
    res.ok = res.errors.length === 0;
    return res;
  }

  function analyze(res) {
    var w = res.w, h = res.h;
    var g = res.rows.map(function (r) { return r.split(''); });
    var doors = [];
    var doorIdx = {};
    var y, x;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (g[y][x] === 'D') { doorIdx[x + ',' + y] = doors.length; doors.push([x, y]); }
    }
    /* Geheimwände gelten als Durchgang. Danach prüft ein zweiter Lauf, ob es auch ohne sie geht. */
    var closed = false;
    var solid = function (c) { return c === '#' || c === 'B' || (closed && c === '%'); };

    function flood(mask) {
      var seen = new Uint8Array(w * h);
      var start = res.start[1] * w + res.start[0];
      var q = [start];
      seen[start] = 1;
      var keys = 0, exit = false;
      var adj = {};
      while (q.length) {
        var p = q.pop();
        var cx = p % w, cy = (p / w) | 0;
        var c = g[cy][cx];
        if (c === 'K') keys++;
        if (c === 'E') { exit = true; continue; }
        for (var d = 0; d < 4; d++) {
          var nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          var nc = g[ny][nx];
          if (solid(nc)) continue;
          var ni = ny * w + nx;
          if (seen[ni]) continue;
          if (nc === 'D') {
            var di = doorIdx[nx + ',' + ny];
            if (!((mask >>> di) & 1)) { adj[di] = 1; continue; }
          }
          seen[ni] = 1;
          q.push(ni);
        }
      }
      return { seen: seen, keys: keys, exit: exit, adj: Object.keys(adj).map(Number) };
    }

    var allMask = doors.length >= 31 ? -1 : ((1 << doors.length) - 1);
    var full = flood(allMask);

    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var ic = g[y][x];
      if (ITEM_NAMES[ic] && !full.seen[y * w + x]) {
        res.warnings.push(ITEM_NAMES[ic] + ' in Reihe ' + (y + 1) + ', Spalte ' + (x + 1) + ' ist eingemauert.');
      }
    }

    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (g[y][x] !== '%') continue;
      var sides = DIRS.filter(function (d) { var c = (g[y + d[1]] || [])[x + d[0]]; return c && !solid(c); }).length;
      if (sides < 2) res.warnings.push('Die Geheimwand (%) in Reihe ' + (y + 1) + ', Spalte ' + (x + 1) + ' führt nirgendwohin. Lass auf beiden Seiten Boden frei.');
    }

    if (!full.exit) {
      res.errors.push('Der Ausgang (E) ist eingemauert. Es gibt keinen Weg vom Start dorthin.');
      return;
    }
    if (doors.length > 20) {
      res.warnings.push('Sehr viele Türen: Ich kann nicht prüfen, ob das Level lösbar ist.');
      return;
    }
    if (doors.length > res.counts.K) {
      res.errors.push('Zu wenige Schlüssel: ' + doors.length + ' Türen (D), aber nur ' + res.counts.K + ' Schlüssel (K).');
      return;
    }
    var memo = {};
    function dfs(mask) {
      if (memo.hasOwnProperty(mask)) return memo[mask];
      var f = flood(mask);
      var ok = f.exit;
      if (!ok && f.keys - popcount(mask) > 0) {
        for (var i = 0; i < f.adj.length && !ok; i++) ok = dfs(mask | (1 << f.adj[i]));
      }
      memo[mask] = ok;
      return ok;
    }
    if (!dfs(0)) {
      res.errors.push('Mit deinen Schlüsseln kommst du nicht bis zum Ausgang. Liegt ein Schlüssel hinter seiner eigenen Tür?');
      return;
    }
    if (!res.counts['%']) return;
    closed = true; memo = {};
    if (!dfs(0)) res.warnings.push('Zum Ausgang geht es nur durch eine Geheimwand (%). Das ist knifflig, aber Funki hilft beim Suchen.');
  }

  return { parse: parse, EXAMPLES: EXAMPLES, TEMPLATE: TEMPLATE, THEMES: THEMES, THEME_LIST: THEME_LIST };
})();

if (typeof module !== 'undefined') module.exports = LevelTools;
