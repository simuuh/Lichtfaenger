'use strict';

var SentenceLang = (function () {
  var LT = (typeof LevelTools !== 'undefined') ? LevelTools : require('./levels.js');

  var NUM = { ein: 1, eine: 1, einen: 1, einem: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
  var VOCAB = ['raum', 'zimmer', 'gang', 'durchgang', 'tuer', 'verbindung', 'schluessel', 'oel', 'oelflasche', 'stern', 'sterne', 'truhe', 'truhen', 'schatztruhe',
    'kristall', 'kristalle', 'magiekristall', 'blume', 'blumen', 'leuchtblume', 'falter', 'leuchtfalter',
    'fluesterer', 'huepfer', 'schuechterner', 'geist', 'geister', 'regal', 'regale', 'saeule', 'saeulen', 'ausgang', 'start',
    'gitter', 'spalt', 'geheimgang', 'geheimtuer', 'geheimwand', 'ecke', 'mitte', 'links', 'rechts', 'oben', 'unten'];

  var EXAMPLES = [
    {
      title: 'Schloss mit Turm',
      text: [
        'Name: Mein Schloss',
        'Thema: bibliothek',
        'Raum Eingang 6x5. Start in der Mitte.',
        'Raum Bibliothek 8x6 rechts von Eingang.',
        'Raum Turm 5x5 unter Bibliothek.',
        'Gang von Eingang nach Bibliothek.',
        'Tür von Bibliothek nach Turm.',
        'In Bibliothek: 2 Geister, 1 Schlüssel in der Ecke, 3 Regale.',
        'Im Eingang: 1 Öl.',
        'Im Turm: Ausgang und 2 Sterne.'
      ].join('\n')
    },
    {
      title: 'Zwei kleine Räume',
      text: [
        'Name: Kleiner Test',
        'Raum A 5x4. Raum B 6x4 rechts von A.',
        'Gang von A nach B.',
        'Start in A. Ausgang in B. 1 Stern in B.'
      ].join('\n')
    }
  ];
  var TEMPLATE = EXAMPLES[1].text;

  function norm(s) {
    return String(s).toLowerCase().replace(/[“”„‟«»]/g, '"').replace(/ä/g, 'ae').replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/\s+/g, ' ').trim();
  }
  function lowerQ(s) { return String(s).toLowerCase().replace(/[“”„‟«»]/g, '"').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function lev(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[a.length][b.length];
  }

  var DISPLAY = {
    schluessel: 'Schlüssel', oel: 'Öl', oelflasche: 'Ölflasche', fluesterer: 'Flüsterer', huepfer: 'Hüpfer',
    schuechterner: 'Schüchterner', saeule: 'Säule', saeulen: 'Säulen', tuer: 'Tür', geheimtuer: 'Geheimtür', durchgang: 'Durchgang'
  };
  function suggest(sNorm, known) {
    var words = sNorm.split(/[^a-z0-9_]+/).filter(function (w) { return w.length >= 5; });
    for (var i = 0; i < words.length; i++) {
      if (known[words[i]]) continue;
      var best = null, bd = 3;
      for (var j = 0; j < VOCAB.length; j++) {
        var d = lev(words[i], VOCAB[j]);
        if (d > 0 && d < bd && d <= Math.max(1, Math.floor(VOCAB[j].length / 4))) { bd = d; best = VOCAB[j]; }
      }
      if (best) return { word: words[i], best: DISPLAY[best] || cap(best) };
    }
    return null;
  }
  function suggestText(sNorm, known) {
    var sg = suggest(sNorm, known);
    return sg ? ' Meintest du "' + sg.best + '"?' : '';
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mkRng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function defRe(ch) {
    return new RegExp('(?:^|\\s)(?:raum|zimmer|saal|halle|kammer)\\s+(?:"([^"]+)"|([' + ch + ']+))\\s*(?:ist\\s+|mit\\s+)?(\\d+)\\s*(?:x|\\*|mal)\\s*(\\d+)(.*)$');
  }
  var DEF_N = defRe('a-z0-9_-'), DEF_O = defRe('a-z0-9_äöüß-');
  var REL_RE = /\b(links|rechts|unter|unterhalb|ueber|oberhalb)\s+(?:von\s+|vom\s+)?(?:(?:dem|der|den|die|das)\s+)?(?:"([^"]+)"|([a-z0-9_-]+))/;
  var REL_DIR = { links: 'left', rechts: 'right', unter: 'below', unterhalb: 'below', ueber: 'above', oberhalb: 'above' };
  var ITEM_RE = /(?:(\d+|ein|eine|einen|einem|zwei|drei|vier|fuenf|sechs|sieben|acht|neun|zehn)\s+)?(start|ausgang|ziel|schluessel|oelflaschen?|oel|sterne?|schatztruhen?|truhen?|fluesterer|huepfer|schuechterne[rn]?|geister|geist|regale?|saeulen|saeule|(?:magie)?kristalle?|(?:leucht)?blumen?|(?:leucht)?falter|schmetterlinge?)\b/g;
  var ITEM_KIND = {
    start: 'S', ausgang: 'E', ziel: 'E', schluessel: 'K', oelflasche: 'O', oelflaschen: 'O', oel: 'O', stern: '*', sterne: '*',
    truhe: 'T', truhen: 'T', schatztruhe: 'T', schatztruhen: 'T',
    fluesterer: '1', huepfer: '2', schuechterner: '3', schuechterne: '3', schuechternen: '3', geist: 'G', geister: 'G',
    kristall: 'M', kristalle: 'M', magiekristall: 'M', magiekristalle: 'M', blume: 'L', blumen: 'L', leuchtblume: 'L', leuchtblumen: 'L',
    falter: 'F', leuchtfalter: 'F', schmetterling: 'F', schmetterlinge: 'F',
    regal: 'B', regale: 'B', saeule: '#', saeulen: '#'
  };
  var POS = [
    [/\b(?:oben links|links oben)\b/, 'TL'], [/\b(?:oben rechts|rechts oben)\b/, 'TR'],
    [/\b(?:unten links|links unten)\b/, 'BL'], [/\b(?:unten rechts|rechts unten)\b/, 'BR'],
    [/\becke\b/, 'CORNER'], [/\bmitte\b/, 'C'], [/\blinks\b/, 'L'], [/\brechts\b/, 'R'],
    [/\boben\b/, 'T'], [/\bunten\b/, 'B'], [/\bwand\b/, 'EDGE']
  ];

  function overlaps(a, b) {
    return !(b.ix >= a.ix + a.w + 1 || b.ix + b.w <= a.ix - 1 || b.iy >= a.iy + a.h + 1 || b.iy + b.h <= a.iy - 1);
  }

  function friendly(msg, mode) {
    var m = msg.replace(/ \((?:S|E|K|D|O|T|M|L|F|\*|1|2|3|%|Q|R|Z|X|G|P)\)/g, '');
    if (/^Der Ausgang .*eingemauert/.test(m)) m = 'Der Ausgang ist nicht erreichbar. Verbinde die Räume mit einem Gang oder einer Tür, zum Beispiel: Gang von Eingang nach Turm.';
    if (/^Es fehlt ein Start/.test(m)) m += ' Schreib zum Beispiel: Start in Eingang.';
    if (/^Es fehlt ein Ausgang/.test(m)) m += ' Schreib zum Beispiel: Ausgang in Turm.';
    return m;
  }

  function compile(text) {
    var out = { ok: false, ascii: '', parsed: null, errors: [], warnings: [], name: 'Eigenes Level', theme: 'keller', source: 'saetze' };
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var sentences = [];
    lines.forEach(function (line, i) {
      var m = /^\s*(name|titel)\s*:\s*(.+)$/i.exec(line);
      if (m) { out.name = m[2].trim().slice(0, 40); return; }
      m = /^\s*(thema|theme)\s*:\s*(.+)$/i.exec(line);
      if (m) {
        var v = norm(m[2]);
        if (LT.THEMES.indexOf(v) >= 0) out.theme = v;
        else out.warnings.push('Das Thema "' + m[2].trim() + '" kenne ich nicht. Es gibt: ' + LT.THEME_LIST + '.');
        return;
      }
      if (/^\s*\/\//.test(line)) return;
      line.split(/[.;!]+/).forEach(function (part) {
        var raw = part.trim();
        if (raw) sentences.push({ raw: raw, n: i + 1, s: norm(raw), o: lowerQ(raw), kind: null });
      });
    });

    /* ---- Durchgang 1: Räume ---- */
    var rooms = [], byKey = {};
    sentences.forEach(function (st) {
      var m = DEF_N.exec(st.s);
      if (!m) return;
      st.kind = 'room';
      var mo = DEF_O.exec(st.o);
      var key = m[1] || m[2];
      var disp = mo ? (mo[1] || mo[2]) : key;
      var w = +m[3], h = +m[4];
      if (w < 2 || h < 2 || w > 20 || h > 20) {
        out.errors.push('Raum ' + cap(disp) + ': Die Grösse muss zwischen 2x2 und 20x20 liegen.');
        return;
      }
      if (byKey[key]) { out.errors.push('Den Raum ' + cap(disp) + ' gibt es schon. Gib dem zweiten Raum einen anderen Namen.'); return; }
      var rel = 'right', anchor = rooms.length ? rooms[rooms.length - 1] : null;
      var rm = REL_RE.exec(m[5] || '');
      if (rm) {
        var ak = rm[2] || rm[3];
        if (byKey[ak]) { anchor = byKey[ak]; rel = REL_DIR[rm[1]]; }
        else { out.errors.push('Raum ' + cap(disp) + ': Den Raum "' + ak + '" kenne ich noch nicht. Beschreibe ihn weiter oben im Text.'); return; }
      }
      var room = { key: key, disp: cap(disp), w: w, h: h, ix: 0, iy: 0, cornerN: 0, edgeN: 0, rng: mkRng(hash(key)) };
      if (anchor) {
        if (rel === 'right') { room.ix = anchor.ix + anchor.w + 1; room.iy = anchor.iy; }
        else if (rel === 'left') { room.ix = anchor.ix - w - 1; room.iy = anchor.iy; }
        else if (rel === 'below') { room.ix = anchor.ix; room.iy = anchor.iy + anchor.h + 1; }
        else { room.ix = anchor.ix; room.iy = anchor.iy - h - 1; }
      }
      for (var i = 0; i < rooms.length; i++) {
        if (overlaps(rooms[i], room)) {
          out.errors.push('Raum ' + room.disp + ' überlappt mit Raum ' + rooms[i].disp + '. Setz ihn an eine andere Stelle, zum Beispiel "unter ' + rooms[i].disp + '".');
          return;
        }
      }
      rooms.push(room); byKey[key] = room;
    });

    if (!rooms.length) {
      out.errors.push('Ich habe noch keinen Raum gefunden. Schreib zum Beispiel: Raum Eingang 6x5.');
      return out;
    }

    /* ---- Durchgang 2: Verbindungen und Inhalte ---- */
    var keysByLen = rooms.map(function (r) { return r.key; }).sort(function (a, b) { return b.length - a.length; });
    function mentions(s) {
      var found = [];
      keysByLen.forEach(function (k) {
        var re = new RegExp('(^|[^a-z0-9_-])(' + esc(k) + ')(?=$|[^a-z0-9_-])', 'g'), m;
        while ((m = re.exec(s))) {
          var idx = m.index + m[1].length;
          if (!found.some(function (f) { return idx < f.end && idx + k.length > f.idx; })) found.push({ key: k, idx: idx, end: idx + k.length });
        }
      });
      return found.sort(function (a, b) { return a.idx - b.idx; });
    }
    function strip(s, ms) {
      var r = s;
      ms.slice().sort(function (a, b) { return b.idx - a.idx; }).forEach(function (f) {
        r = r.slice(0, f.idx) + ' '.repeat(f.end - f.idx) + r.slice(f.end);
      });
      return r;
    }

    var conns = [], ops = [], ctx = null, ghostSeq = 0;
    var knownWords = {};
    VOCAB.forEach(function (w) { knownWords[w] = 1; });
    rooms.forEach(function (r) { r.key.split(/[^a-z0-9_]+/).forEach(function (w) { knownWords[w] = 1; }); });

    sentences.forEach(function (st) {
      if (st.kind === 'room') {
        var dm = DEF_N.exec(st.s);
        var dk = dm[1] || dm[2];
        if (byKey[dk]) ctx = dk;
        return;
      }
      var ms = mentions(st.s);
      var isConn = /\b(tuer|tueren|gitter|spalt|gang|gaenge|geheim\w*|durchgang|verbindung|verbind\w*|oeffnung)\b/.test(st.s);
      var distinct = [];
      ms.forEach(function (f) { if (distinct.indexOf(f.key) < 0) distinct.push(f.key); });
      if (isConn && distinct.length >= 2) {
        st.kind = 'conn';
        conns.push({ a: distinct[0], b: distinct[1], secret: /\bgeheim/.test(st.s), post: /\bgitter\b/.test(st.s) ? 'G' : /\bspalt\b/.test(st.s) ? 'P' : '', door: /\b(tuer|tueren|verschlossen|abgeschlossen)\b/.test(st.s), raw: st.raw });
        ctx = distinct[distinct.length - 1];
        return;
      }
      var body = st.s, headerKey = null, bodyMs = ms;
      var ci = st.s.indexOf(':');
      if (ci >= 0) {
        var hm = mentions(st.s.slice(0, ci));
        if (hm.length) headerKey = hm[0].key;
        body = st.s.slice(ci + 1);
        bodyMs = mentions(body);
      }
      var sentenceKey = headerKey || (distinct.length ? distinct[0] : null);
      var clauses = strip(body, bodyMs).split(/,|\bund\b|\bsowie\b|\bplus\b/);
      var clauseMentions = body.split(/,|\bund\b|\bsowie\b|\bplus\b/);
      var any = false;
      clauses.forEach(function (cl, ixc) {
        var cm = mentions(clauseMentions[ixc] || '');
        var room = cm.length ? cm[0].key : (headerKey || sentenceKey || ctx);
        var pos = null;
        for (var p = 0; p < POS.length; p++) if (POS[p][0].test(cl)) { pos = POS[p][1]; break; }
        var sgw = suggest(cl.replace(ITEM_RE, ' '), knownWords);
        if (sgw) out.warnings.push('Ich kenne das Wort "' + sgw.word + '" nicht. Meintest du "' + sgw.best + '"?');
        ITEM_RE.lastIndex = 0;
        var im;
        while ((im = ITEM_RE.exec(cl))) {
          any = true;
          var kind = ITEM_KIND[im[2]];
          var count = im[1] ? (NUM[im[1]] || parseInt(im[1], 10) || 1) : 1;
          if (kind === 'S' || kind === 'E') count = 1;
          if (!room) { out.warnings.push('Zu "' + st.raw + '" finde ich keinen Raum. Schreib den Raumnamen dazu.'); continue; }
          for (var c = 0; c < count; c++) {
            var k2 = kind;
            if (kind === 'G') { k2 = String((ghostSeq++ % 3) + 1); }
            ops.push({ room: room, kind: k2, pos: pos, raw: st.raw });
          }
        }
      });
      if (any) { st.kind = 'items'; if (ms.length) ctx = ms[ms.length - 1].key; if (headerKey) ctx = headerKey; return; }
      out.warnings.push('Diesen Satz verstehe ich nicht: "' + st.raw + '".' + suggestText(st.s, knownWords));
    });

    /* ---- Durchgang 3: Gitter bauen ---- */
    var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    rooms.forEach(function (r) {
      minX = Math.min(minX, r.ix - 1); minY = Math.min(minY, r.iy - 1);
      maxX = Math.max(maxX, r.ix + r.w); maxY = Math.max(maxY, r.iy + r.h);
    });
    var gw = maxX - minX + 1, gh = maxY - minY + 1, ox = -minX, oy = -minY;
    if (gw > 40 || gh > 40) {
      out.errors.push('Das Level wird zu gross (' + gw + ' x ' + gh + ' Felder, erlaubt sind 40 x 40). Mach die Räume kleiner oder ordne sie enger an.');
      return out;
    }
    var grid = [], y, x;
    for (y = 0; y < gh; y++) { grid.push([]); for (x = 0; x < gw; x++) grid[y].push('#'); }
    rooms.forEach(function (r) {
      for (var yy = 0; yy < r.h; yy++) for (var xx = 0; xx < r.w; xx++) grid[r.iy + yy + oy][r.ix + xx + ox] = '.';
    });

    var reserved = {}, occ = {}, usedOpen = {};
    var rk = function (gx, gy) { return gx + ',' + gy; };

    conns.forEach(function (cn) {
      var a = byKey[cn.a], b = byKey[cn.b];
      var cells = null, horiz = false;
      var wallX = null, wallY = null;
      if (a.ix + a.w + 1 === b.ix || b.ix + b.w + 1 === a.ix) {
        wallX = a.ix + a.w + 1 === b.ix ? a.ix + a.w : b.ix + b.w;
        var lo = Math.max(a.iy, b.iy), hi = Math.min(a.iy + a.h, b.iy + b.h);
        if (hi > lo) { cells = []; for (y = lo; y < hi; y++) cells.push([wallX, y]); horiz = true; }
      }
      if (!cells && (a.iy + a.h + 1 === b.iy || b.iy + b.h + 1 === a.iy)) {
        wallY = a.iy + a.h + 1 === b.iy ? a.iy + a.h : b.iy + b.h;
        var lx = Math.max(a.ix, b.ix), hx = Math.min(a.ix + a.w, b.ix + b.w);
        if (hx > lx) { cells = []; for (x = lx; x < hx; x++) cells.push([x, wallY]); horiz = false; }
      }
      if (!cells) {
        out.errors.push('Die Räume ' + a.disp + ' und ' + b.disp + ' liegen nicht nebeneinander. Setz ' + b.disp + ' zum Beispiel "rechts von ' + a.disp + '".');
        return;
      }
      var pick = null, mid = (cells.length - 1) >> 1;
      var order = [];
      for (var d = 0; d < cells.length; d++) { if (mid + d < cells.length) order.push(mid + d); if (d && mid - d >= 0) order.push(mid - d); }
      for (var oi = 0; oi < order.length; oi++) {
        var c = cells[order[oi]];
        if (!usedOpen[rk(c[0], c[1])]) { pick = c; break; }
      }
      if (!pick) pick = cells[mid];
      usedOpen[rk(pick[0], pick[1])] = 1;
      var gx = pick[0] + ox, gy = pick[1] + oy;
      grid[gy][gx] = cn.post ? cn.post : cn.secret ? '%' : cn.door ? 'D' : (grid[gy][gx] === 'D' ? 'D' : '.');
      occ[rk(gx, gy)] = 1;
      var nb = horiz ? [[gx - 1, gy], [gx + 1, gy]] : [[gx, gy - 1], [gx, gy + 1]];
      nb.forEach(function (p) { reserved[rk(p[0], p[1])] = 1; });
      reserved[rk(gx, gy)] = 1;
    });

    function isFree(r, cx, cy) {
      var gx = r.ix + cx + ox, gy = r.iy + cy + oy;
      return cx >= 0 && cy >= 0 && cx < r.w && cy < r.h && !occ[rk(gx, gy)] && !reserved[rk(gx, gy)];
    }
    function prefCell(r, code, kind) {
      var w = r.w, h = r.h, cx = (w - 1) >> 1, cy = (h - 1) >> 1;
      if (!code) code = kind === 'S' ? 'L' : kind === 'E' ? 'T' : 'SPREAD';
      switch (code) {
        case 'TL': return [0, 0];
        case 'TR': return [w - 1, 0];
        case 'BL': return [0, h - 1];
        case 'BR': return [w - 1, h - 1];
        case 'CORNER': var cs = [[0, 0], [w - 1, h - 1], [w - 1, 0], [0, h - 1]]; return cs[r.cornerN++ % 4];
        case 'C': return [cx, cy];
        case 'L': return [0, cy];
        case 'R': return [w - 1, cy];
        case 'T': return [cx, 0];
        case 'B': return [cx, h - 1];
        case 'EDGE': var es = [[cx, 0], [w - 1, cy], [cx, h - 1], [0, cy]]; return es[r.edgeN++ % 4];
        default:
          var lx = w > 2 ? 1 : 0, ly = h > 2 ? 1 : 0, rw = w > 2 ? w - 2 : w, rh = h > 2 ? h - 2 : h;
          return [lx + Math.floor(r.rng() * rw), ly + Math.floor(r.rng() * rh)];
      }
    }
    function nearestFree(r, pc) {
      var best = null, bd = 1e9;
      for (var yy = 0; yy < r.h; yy++) for (var xx = 0; xx < r.w; xx++) {
        if (!isFree(r, xx, yy)) continue;
        var d = Math.abs(xx - pc[0]) + Math.abs(yy - pc[1]);
        if (d < bd) { bd = d; best = [xx, yy]; }
      }
      return best;
    }
    function put(r, cell, ch) {
      var gx = r.ix + cell[0] + ox, gy = r.iy + cell[1] + oy;
      grid[gy][gx] = ch; occ[rk(gx, gy)] = 1;
    }

    var shelfCount = {};
    ops.forEach(function (op) {
      var r = byKey[op.room];
      if (!r) return;
      if (op.kind === 'B') {
        var n = shelfCount[r.key] = (shelfCount[r.key] || 0);
        shelfCount[r.key]++;
        var len = Math.min(3, Math.max(1, Math.floor((r.w - 2) / 2))), placed = false;
        if (r.h >= 3 && r.w >= 4) {
          var sides = (n % 2) ? ['R', 'L'] : ['L', 'R'];
          for (var row = 1; row <= r.h - 2 && !placed; row += 2) {
            for (var si = 0; si < 2 && !placed; si++) {
              var st0 = sides[si] === 'L' ? 0 : r.w - len;
              var okRun = true, k;
              for (k = 0; k < len; k++) if (!isFree(r, st0 + k, row)) okRun = false;
              if (okRun) { for (k = 0; k < len; k++) put(r, [st0 + k, row], 'B'); placed = true; }
            }
          }
        }
        if (!placed) out.warnings.push('In ' + r.disp + ' ist kein Platz für alle Regale.');
        return;
      }
      var pc = prefCell(r, op.pos, op.kind);
      var cell = isFree(r, pc[0], pc[1]) ? pc : nearestFree(r, pc);
      if (!cell) { out.warnings.push('In ' + r.disp + ' ist kein Platz mehr für alles. "' + op.raw + '" passt nicht ganz hinein.'); return; }
      put(r, cell, op.kind);
    });

    var rows = grid.map(function (rw) { return rw.join(''); });
    out.ascii = 'Name: ' + out.name + '\nThema: ' + out.theme + '\n' + rows.join('\n');
    var parsed = LT.parse(out.ascii);
    out.parsed = parsed;
    parsed.errors.forEach(function (m) { out.errors.push(friendly(m)); });
    parsed.warnings.forEach(function (m) { out.warnings.push(friendly(m)); });
    out.ok = out.errors.length === 0 && parsed.ok;
    return out;
  }

  var api = {
    compile: compile,
    EXAMPLES: EXAMPLES,
    TEMPLATE: TEMPLATE,
    llm: null,
    describe: function (text) {
      if (api.llm) {
        return Promise.resolve(api.llm(text)).then(function (satzText) {
          var res = compile(satzText);
          res.source = 'llm';
          return res;
        });
      }
      return Promise.resolve(compile(text));
    }
  };
  return api;
})();

if (typeof module !== 'undefined') module.exports = SentenceLang;
