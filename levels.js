'use strict';

var LevelTools = (function () {
  var THEMES = ['keller', 'bibliothek', 'spiegelsaal', 'schlossgarten', 'kueche', 'kristallhoehle'];
  /* So stehen die Themen in Texten für Kinder. Umlaute sind beim Schreiben erlaubt. */
  var THEME_LIST = 'keller, bibliothek, spiegelsaal, schlossgarten, küche, kristallhöhle';
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var ALLOWED = '#.SEKDO*123B%TMLFQRZ456XGP';
  /* Stehen fest auf ihrem Feld: Mondlampe, Drehspiegel, Lichtkristall, Klangkristalle (klein, mittel, gross) */
  var POSTS = 'QRZ456';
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
        '#....#....M#......F#',
        '#....#.....#...2...#',
        '#.......1..D.......#',
        '#.S..#..#..#...#...#',
        '#..K.#..O..#...*..E#',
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
        '#....#....*%.T*####E##',
        '#....#.BBB.########D##',
        '#S...#.....#........F#',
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
        '#.....#.Z....R...M#.....E#',
        '#..S..#..#.....#..#......#',
        '#...K.D.....2.....X......#',
        '#.....#..#.....#..#......#',
        '#######...........########',
        '#.*...#..#.....#..#......#',
        '#...........1......#..*..#',
        '#.....#..#.....#..#..3...#',
        '#L....#Q.....R....#......#',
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
        '#....#......F#....*#..E#',
        '#....#..##...#..#..#...#',
        '#.S..D..##...D..#..##D##',
        '#..K.#.......#..#......#',
        '##.###..1....#..####...#',
        '#L.#.......###.......2.#',
        '#..####.##..........#..#',
        '#.O..##.##..##.##...#..#',
        '#....#...K..##.##.K.#3.#',
        '#.*..#.................#',
        '########%#############G#',
        '########.T*##########.M#',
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
        '#..S.........###',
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
        '#.....#....2...#.......#',
        '#.....#.BB..BB.#.BBBB..#',
        '#..S..#........#....1..#',
        '#.....#.BB..BB...BBBB..#',
        '#...K.#........#.......#',
        '###.###...*....####D####',
        '#.....#.BB..BB.#.......#',
        '#.L...#........#.BB.BB.#',
        '#........O.....#...3...#',
        '#.....#.BB..BB.#.BB.BB.#',
        '#.....#........#.*...#E#',
        '##P##%####D#############',
        '#.F.#.T*##....K.....*GM#',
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
        '##...####...*####....#####',
        '#..S..##..#...##...2...###',
        '#..##.....##......##....##',
        '##.###..####..##.####...##',
        '##..##.####..####.###.K.##',
        '#....#..##..##...1..######',
        '#.L..##....##..##.......##',
        '##...####.###.####..##...#',
        '###D####...#...##..####.6#',
        '##...##..#....###.##5....#',
        '#..3..#.###.F.##..#...O..#',
        '#.K...#.####.###.###..*4##',
        '###%###..M##...D.X..######',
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
        '#..S...#.......#',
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
    },
    {
      id: 'riesengarten',
      photo: [19.5, 23.5, -1.57],
      title: 'Level 7: Der Riesengarten',
      /* So gross wie erlaubt: neun Gärten, in jedem wohnt ein Geist. Alle drei Schlüssel liegen vor den Türen. */
      text: [
        'Name: Der Riesengarten',
        'Thema: schlossgarten',
        '########################################',
        '#..S.........#............######E#######',
        '#............#.####.#####.####......####',
        '#..##....##..#.#....#..*#.###........###',
        '#..#......#..#.#.####.#.#.##..#....#..##',
        '#......*.....#.#.#K...#.#.#............#',
        '#................#.####...#...#....#...#',
        '#....1.......#.#.#....#.#.#......3.....#',
        '#............#.#.####.#.#.#...#....#...#',
        '#..#......#..#.#......#.#.#.*........*.#',
        '#..##....##..#.####.###.#.#.#........#.#',
        '#............#.....2......#..#......####',
        '#............#..##....##..#.........P*##',
        '####.##############.############X#######',
        '#............#............#............#',
        '#.#..#..#..#.#.##......##.#.Q........R.#',
        '#............#.#........#.#............#',
        '#......K....L#............#.###..##....#',
        '#.#..#..#..#.#....#..#....#..#Z#.##....#',
        '#............#............D............#',
        '#.....2............*1.....#.......3....#',
        '#.#..#..#..#.#............#.#...####...#',
        '#............#....#..#....#.#...#*.....#',
        '#.O..........#.#........#.#...R......R.#',
        '#.#..#..#..#.#.##......##.#............#',
        '#............#............#.O..........#',
        '######D############.####################',
        '#............#............#.....##.....#',
        '#.##......##.#.####..####.#.##..##..##.#',
        '#.#........#.#.#........#.#.#........#.#',
        '#............#.#.######.#.#....####....#',
        '#..#..##..#..#.#.#K...#.#.#...##..##...#',
        '#....####....#.#.####.#.#.#...#.M..#...#',
        '#....####....#............D...#....#...#',
        '#..#..##..#..#.#.##.###.#.#...##..##...#',
        '#...1........#.#.2..F...#.#............#',
        '#.#........#.#.#####.####.#.#...3....#.#',
        '#.##.O....##.###..........#.##.....#####',
        '#*...........#*G..........#*.......%.T##',
        '########################################'
      ].join('\n')
    }
  ];

  /* Das Schlossfest: kommt, wenn alle Beispiele geschafft sind. Die Mitte ist der Platz unter dem Leuchter. */
  var FEAST = {
    middle: [8.5, 5.5],
    text: [
      'Name: Das Schlossfest',
      'Thema: spiegelsaal',
      '#################',
      '#...............#',
      '#..#....1....#..#',
      '#.....2...3.....#',
      '#...............#',
      '#....1.....2....E',
      '#...............#',
      '#.....3...1.....#',
      '#..#..2...3..#..#',
      '#.......S.......#',
      '#...............#',
      '#...............#',
      '#################'
    ].join('\n')
  };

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

    var counts = { S: 0, E: 0, K: 0, D: 0, O: 0, '*': 0, T: 0, M: 0, L: 0, F: 0, '1': 0, '2': 0, '3': 0, '%': 0, Q: 0, R: 0, Z: 0, '4': 0, '5': 0, '6': 0, X: 0, G: 0, P: 0 };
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
    res.light = lightPlan(res);
    if (res.errors.length) return res;

    analyze(res);
    res.ok = res.errors.length === 0;
    return res;
  }

  /* Lichträtsel. Die Mondlampe (Q) schickt einen Strahl, Drehspiegel (R) geben ihn weiter, er muss den Lichtkristall (Z) treffen.
     Klangkristalle (4, 5, 6) leuchtet man vom kleinsten zum grössten an. Ist alles gelöst, öffnen sich die Lichttore (X).
     Liefert { dir: Richtung der Lampe, turns: { 'x,y': richtige Richtung } } oder null. Richtungen wie TURN. */
  var TURN = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  function lightPlan(res) {
    var c = res.counts, beam = c.Q || c.R || c.Z, chime = c['4'] + c['5'] + c['6'], plan = null;
    if (c.X && !beam && !chime) res.errors.push('Das Lichttor (X) geht nie auf. Setz dazu Klangkristalle (4, 5, 6) oder eine Mondlampe (Q) mit Lichtkristall (Z).');
    if (chime && (c['4'] !== 1 || c['5'] !== 1 || c['6'] !== 1)) res.errors.push('Klangkristalle gehören zu dritt: je ein kleiner (4), ein mittlerer (5) und ein grosser (6).');
    if (!beam) return null;
    if (c.Q !== 1 || c.Z !== 1) { res.errors.push('Für den Lichtstrahl braucht es genau eine Mondlampe (Q) und einen Lichtkristall (Z).'); return null; }
    var from = null;
    res.rows.forEach(function (r, y) { if (r.indexOf('Q') >= 0) from = [r.indexOf('Q'), y]; });
    /* Was trifft der Strahl ab x, y in Richtung d zuerst? */
    function hit(x, y, d) {
      for (;;) {
        x += TURN[d][0]; y += TURN[d][1];
        var ch = (res.rows[y] || '').charAt(x) || '#';
        if ('#BDE%XP'.indexOf(ch) >= 0 || POSTS.indexOf(ch) >= 0) return [x, y, ch];
      }
    }
    /* Breitensuche: der Weg mit den wenigsten Spiegeln */
    var queue = [{ x: from[0], y: from[1], way: [] }], seen = {};
    while (queue.length && !plan) {
      var n = queue.shift();
      for (var d = 0; d < 4 && !plan; d++) {
        var h = hit(n.x, n.y, d), way = n.way.concat([[n.x, n.y, d]]), key = h[0] + ',' + h[1];
        if (h[2] === 'Z') { plan = { dir: way[0][2], turns: {} }; way.slice(1).forEach(function (o) { plan.turns[o[0] + ',' + o[1]] = o[2]; }); }
        else if (h[2] === 'R' && !seen[key]) { seen[key] = 1; queue.push({ x: h[0], y: h[1], way: way }); }
      }
    }
    if (!plan) res.errors.push('Der Strahl der Mondlampe (Q) kann den Lichtkristall (Z) nicht treffen. Stell Drehspiegel (R) in gerader Linie dazwischen.');
    return plan;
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
    /* Gitter (G) und Spalt (P) überwindet nur ein Helfer. Für Ausgang, Türen und Lichträtsel gelten sie als Wand. */
    var hop = false, slip = false;
    var solid = function (c) { return c === '#' || c === 'B' || (closed && c === '%') || (c === 'G' && !hop) || (c === 'P' && !slip); };

    /* Was man für die Lichttore braucht. Man muss jedes Teil von einem Feld daneben erreichen. */
    var needs = [];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if ('Q456'.indexOf(g[y][x]) >= 0 || (res.light && res.light.turns[x + ',' + y] !== undefined)) needs.push([x, y]);

    function flood(mask) {
      var f = spread(mask, false);
      var near = function (p) { return DIRS.some(function (d) { var nx = p[0] + d[0], ny = p[1] + d[1]; return nx >= 0 && ny >= 0 && nx < w && ny < h && f.seen[ny * w + nx]; }); };
      f.light = needs.every(near);
      if (!res.counts.X || !f.light) return f;
      f = spread(mask, true); f.light = true;
      return f;
    }
    function spread(mask, gates) {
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
          if (solid(nc) || POSTS.indexOf(nc) >= 0 || (nc === 'X' && !gates)) continue;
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

    /* Was ist mit Helfern erreichbar? Über das Gitter holt der Hüpfer nur Sachen, Geister dahinter bleiben dort. */
    var has = function (f, c) { return g.some(function (r, yy) { return r.some(function (o, xx) { return o === c && f.seen[yy * w + xx]; }); }); };
    slip = has(full, '3');
    var walked = slip ? flood(allMask) : full;
    hop = has(walked, '2');
    var loot = hop ? flood(allMask) : walked;
    if (res.counts.G && !hop) res.warnings.push('Über das Gitter (G) springt nur ein Hüpfer (2). Setz einen ins Level, den man erreicht.');
    if (res.counts.P && !slip) res.warnings.push('Durch den Spalt (P) schlüpft nur ein Schüchterner (3). Setz einen ins Level, den man erreicht.');
    hop = slip = false;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var ic = g[y][x];
      if (ITEM_NAMES[ic] && !('123'.indexOf(ic) >= 0 ? walked : loot).seen[y * w + x]) {
        res.warnings.push(ITEM_NAMES[ic] + ' in Reihe ' + (y + 1) + ', Spalte ' + (x + 1) + ' ist eingemauert.');
      }
    }

    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (g[y][x] !== '%') continue;
      var sides = DIRS.filter(function (d) { var c = (g[y + d[1]] || [])[x + d[0]]; return c && !solid(c); }).length;
      if (sides < 2) res.warnings.push('Die Geheimwand (%) in Reihe ' + (y + 1) + ', Spalte ' + (x + 1) + ' führt nirgendwohin. Lass auf beiden Seiten Boden frei.');
    }

    if (!full.light) {
      res.errors.push('Nicht alle Teile vom Lichträtsel sind erreichbar. Lass neben Mondlampe, Spiegeln und Klangkristallen Boden frei, und zwar vor dem Lichttor (X).');
      return;
    }
    if (!full.exit && loot.exit) {
      res.errors.push('Zum Ausgang (E) kommt man nur über ein Gitter oder durch einen Spalt. Lass noch einen anderen Weg frei.');
      return;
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
      res.errors.push('Mit deinen Schlüsseln kommst du nicht bis zum Ausgang. Liegt ein Schlüssel hinter seiner eigenen Tür?' + (res.counts.G + res.counts.P ? ' Schlüssel hinter Gitter (G) oder Spalt (P) zählen nicht.' : ''));
      return;
    }
    if (!res.counts['%']) return;
    closed = true; memo = {};
    if (!dfs(0)) res.warnings.push('Zum Ausgang geht es nur durch eine Geheimwand (%). Das ist knifflig, aber Funki hilft beim Suchen.');
  }

  return { parse: parse, EXAMPLES: EXAMPLES, FEAST: FEAST, TURN: TURN, POSTS: POSTS, TEMPLATE: TEMPLATE, THEMES: THEMES, THEME_LIST: THEME_LIST };
})();

if (typeof module !== 'undefined') module.exports = LevelTools;
