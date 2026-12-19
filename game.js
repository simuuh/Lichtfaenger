'use strict';

(function () {
  const W = 320, H = 180, TS = 32;
  const $ = (id) => document.getElementById(id);
  const canvas = $('screen');
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const buf = new Uint32Array(img.data.buffer);
  const zBuf = new Float32Array(W);

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const pack = (r, g, b) => (255 << 24) | (c255(b) << 16) | (c255(g) << 8) | c255(r);

  /* ---------- Themen und Texturen ---------- */

  const THEME_DEFS = {
    keller: { style: 'keller', fog: [12, 16, 40], wall: [118, 128, 160], floor: [96, 100, 128], ceil: [46, 48, 74], amb: [0.42, 0.48, 0.9], ambient: 0.27 },
    bibliothek: { style: 'bibliothek', fog: [34, 16, 10], wall: [150, 116, 86], floor: [128, 90, 62], ceil: [64, 44, 34], amb: [0.9, 0.62, 0.48], ambient: 0.27 },
    spiegelsaal: { style: 'spiegelsaal', fog: [16, 26, 56], wall: [140, 172, 204], floor: [150, 166, 196], ceil: [52, 62, 90], amb: [0.5, 0.78, 1.0], ambient: 0.3 }
  };
  const EMIT = [255, 200, 90];
  const LAMP_COL = [1.2, 0.95, 0.65];

  let theme = THEME_DEFS.keller;
  let fogC = [12, 16, 40];
  let tex = {};
  let ambK = 0.2;
  let ambC = [0.4, 0.45, 0.85];

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeStone(base, seed) {
    const t = new Uint32Array(TS * TS), r = rng(seed);
    for (let y = 0; y < TS; y++) {
      const row = (y / 8) | 0, off = row % 2 ? 8 : 0;
      for (let x = 0; x < TS; x++) {
        const bx = (x + off) % 16;
        const mortar = y % 8 === 0 || bx === 0;
        const n = (r() - 0.5) * 26;
        const k = mortar ? 0.55 : 0.85 + ((row * 7 + (((x + off) >> 4) * 13)) % 5) * 0.04;
        t[y * TS + x] = pack(base[0] * k + n, base[1] * k + n, base[2] * k + n);
      }
    }
    return t;
  }

  function makeShelf(seed) {
    const t = new Uint32Array(TS * TS), r = rng(seed);
    const wood = [116, 76, 46];
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const n = (r() - 0.5) * 14;
      t[y * TS + x] = pack(wood[0] + n, wood[1] + n, wood[2] + n);
    }
    const comps = [[2, 10], [12, 21], [23, 30]];
    const cols = [[190, 60, 60], [60, 120, 190], [70, 160, 90], [210, 170, 60], [150, 80, 170], [220, 120, 60], [200, 200, 210]];
    comps.forEach(function (c) {
      const y0 = c[0], y1 = c[1];
      for (let y = y0; y < y1; y++) for (let x = 2; x < TS - 2; x++) t[y * TS + x] = pack(34, 24, 18);
      let x = 2;
      while (x < TS - 2) {
        const w = 2 + ((r() * 3) | 0), hgt = (y1 - y0) - 1 - ((r() * 4) | 0);
        const col = cols[(r() * cols.length) | 0], sh = 0.8 + r() * 0.4;
        for (let xx = x; xx < Math.min(x + w, TS - 2); xx++) {
          const edge = xx === x ? 0.75 : 1;
          for (let yy = y1 - hgt; yy < y1; yy++) {
            t[yy * TS + xx] = pack(col[0] * sh * edge, col[1] * sh * edge, col[2] * sh * edge);
          }
        }
        x += w + (r() < 0.2 ? 1 : 0);
      }
    });
    return t;
  }

  function makeDoor() {
    const t = new Uint32Array(TS * TS), r = rng(21);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const k = x % 8 === 0 ? 0.6 : 1, n = (r() - 0.5) * 18;
      let R = 125 * k + n, G = 82 * k + n, B = 46 * k + n;
      if (x < 2 || x >= TS - 2 || y < 2) { R *= 0.55; G *= 0.55; B *= 0.55; }
      if ((y >= 6 && y < 9) || (y >= 23 && y < 26)) { R = 78 + n; G = 80 + n; B = 92 + n; }
      t[y * TS + x] = pack(R, G, B);
    }
    for (let y = 13; y < 20; y++) for (let x = 12; x < 20; x++) t[y * TS + x] = pack(235, 195, 80);
    [[15, 15], [16, 15], [15, 16], [16, 16], [15, 17], [16, 17]].forEach(function (p) { t[p[1] * TS + p[0]] = pack(40, 28, 10); });
    return t;
  }

  function makeExit(stone) {
    const t = Uint32Array.from(stone);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      let inside = x >= 4 && x < 28 && y >= 3;
      if (inside && y < 10) inside = (x - 15.5) * (x - 15.5) + (y - 10) * (y - 10) <= 144;
      if (!inside) continue;
      const d = Math.min(1, Math.hypot(x - 15.5, y - 16) / 18);
      const ray = 0.92 + 0.08 * Math.sin(Math.atan2(y - 16, x - 15.5) * 7);
      t[y * TS + x] = pack((255 - d * 0) * ray, (248 - d * 58) * ray, (215 - d * 145) * ray);
    }
    return t;
  }

  function hsh(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const scl = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  function tile(fn) {
    const t = new Uint32Array(TS * TS);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const c = fn(x, y); t[y * TS + x] = pack(c[0], c[1], c[2]); }
    return t;
  }
  function edit(src, fn) {
    return tile(function (x, y) {
      const c = src[y * TS + x];
      return fn(x, y, [c & 255, (c >> 8) & 255, (c >> 16) & 255]);
    });
  }
  const GOLD = [214, 172, 78];

  /* Keller */
  function kellerWalls(base) {
    const stone = makeStone(base, 11);
    const moss = edit(stone, function (x, y, c) {
      const m = clamp01((y / TS - 0.3) * 1.7 + (hsh(x >> 1, y >> 1, 3) - 0.5) * 1.3 + (hsh(x >> 3, 0, 8) - 0.5) * 0.6);
      return m > 0.5 ? mixc(c, [58, 104, 54], clamp01((m - 0.5) * 3)) : c;
    });
    const crack = edit(stone, function (x, y, c) {
      const cx = 13 + Math.sin(y * 0.45) * 3 + (y > 16 ? (y - 16) * 0.35 : 0);
      const d = Math.abs(x - cx);
      return d < 1 ? scl(c, 0.3) : d < 2 ? scl(c, 0.75) : c;
    });
    const web = edit(stone, function (x, y, c) {
      if (x + y > 17) return c;
      const r = Math.hypot(x, y);
      const line = y === 0 || x === 0 || Math.abs(x - y) < 0.7 || Math.abs(x - 2 * y) < 0.9 || Math.abs(y - 2 * x) < 0.9;
      const ring = (r > 5 && r < 6.2) || (r > 9 && r < 10.2) || (r > 13 && r < 14.2);
      return line || ring ? mixc(c, [214, 218, 228], 0.6) : c;
    });
    const win = edit(stone, function (x, y, c) {
      const inx = x >= 9 && x < 23;
      let inside = inx && y >= 5 && y < 28;
      if (inside && y < 12) inside = (x - 15.5) * (x - 15.5) + (y - 12) * (y - 12) <= 42;
      if (!inside) return (x >= 8 && x < 24 && y >= 4 && y < 29) ? scl(c, 0.7) : c;
      const bar = (x - 9) % 4 === 1 || y === 17;
      if (bar) return [64, 66, 80];
      return [10 + (28 - y) * 0.6, 16 + (28 - y) * 1.0, 34 + (28 - y) * 1.6];
    });
    return [{ t: stone, w: 55 }, { t: moss, w: 72 }, { t: crack, w: 82 }, { t: web, w: 92 }, { t: win, w: 100 }];
  }
  function kellerFloor(base) {
    const cuts = [[0, 13, 24], [6, 19, 28], [3, 15, 26]], rowStart = [0, 10, 22];
    return tile(function (x, y) {
      const row = y < 10 ? 0 : y < 22 ? 1 : 2, cs = cuts[row];
      let id = 0; for (let i = 0; i < cs.length; i++) if (x >= cs[i]) id = i; else break;
      if (x < cs[0]) id = cs.length - 1;
      const mortar = y === rowStart[row] || cs.indexOf(x) >= 0;
      let k = 0.82 + hsh(id, row, 5) * 0.34;
      const wet = hsh(x >> 2, y >> 2, 9) > 0.86;
      const n = (hsh(x, y, 2) - 0.5) * 14;
      if (mortar) k = 0.45;
      let c = [base[0] * k + n, base[1] * k + n, base[2] * k + n];
      if (wet && !mortar) c = [c[0] * 0.75, c[1] * 0.85, c[2] * 1.1 + 6];
      return c;
    });
  }
  function kellerCeil(base) {
    return tile(function (x, y) {
      let k = (x % 16 < 1 || y % 16 < 1) ? 0.55 : 0.95 + hsh(x >> 4, y >> 4, 4) * 0.12;
      if (((x - y) & 31) < 3) k *= 1.35;
      const n = (hsh(x, y, 6) - 0.5) * 10;
      return [base[0] * k + n, base[1] * k + n, base[2] * k + n];
    });
  }

  /* Bibliothek */
  function bibWalls(base) {
    const paper = [base[0] * 0.75, base[1] * 0.42, base[2] * 0.5];
    const wood = [base[0] * 0.85, base[1] * 0.6, base[2] * 0.45];
    const woodPx = function (x, y, k) {
      const grain = 0.93 + 0.07 * Math.sin(x * 1.3 + hsh(x >> 3, 0, 1) * 6);
      const n = (hsh(x, y, 7) - 0.5) * 10;
      return [wood[0] * k * grain + n, wood[1] * k * grain + n, wood[2] * k * grain + n];
    };
    const wainscot = function (x, y) {
      if (y === 20 || y === 21) return woodPx(x, y, 1.35);
      const inPanel = (x % 16) >= 2 && (x % 16) < 14 && y >= 23 && y < 29;
      if (inPanel) {
        const edge = (x % 16) === 2 || (x % 16) === 13 || y === 23 || y === 28;
        return woodPx(x, y, edge ? 0.6 : 1.05);
      }
      return woodPx(x, y, 0.85);
    };
    const wallpaper = function (x, y) {
      const n = (hsh(x, y, 3) - 0.5) * 9;
      let c = [paper[0] + n, paper[1] + n, paper[2] + n];
      if (x % 8 < 1) c = mixc(c, GOLD, 0.35);
      const dx = Math.abs((x % 16) - 8), dy = Math.abs((y % 16) - 8);
      if (dx + dy <= 2 && y < 20) c = mixc(c, GOLD, 0.6);
      return c;
    };
    const plain = tile(function (x, y) { return y >= 20 ? wainscot(x, y) : wallpaper(x, y); });
    const panel = tile(function (x, y) {
      const inPanel = (x % 16) >= 2 && (x % 16) < 14 && y >= 3 && y < 29;
      if (!inPanel) return woodPx(x, y, 0.8);
      const edge = (x % 16) === 2 || (x % 16) === 13 || y === 3 || y === 28;
      return woodPx(x, y, edge ? 0.55 : 1.05);
    });
    const portrait = edit(plain, function (x, y, c) {
      if (x >= 8 && x < 24 && y >= 3 && y < 18) {
        const fr = x < 10 || x >= 22 || y < 5 || y >= 16;
        if (fr) return mixc(GOLD, [120, 88, 30], ((x + y) % 3) === 0 ? 0.4 : 0);
        let col = [38, 34 + (y - 5) * 0.5, 46];
        if ((x - 16) * (x - 16) + (y - 9) * (y - 9) <= 5) col = [214, 178, 146];
        else if (y >= 11 && Math.abs(x - 16) <= 1 + (y - 11) * 0.9) col = [120, 52, 66];
        return col;
      }
      if (x >= 12 && x < 20 && y >= 19 && y < 20) return GOLD;
      return c;
    });
    return [{ t: plain, w: 50 }, { t: panel, w: 75 }, { t: portrait, w: 100 }];
  }
  function bibFloor(base) {
    return tile(function (x, y) {
      const row = y >> 3, joint = (row * 13 + 5) % 32;
      let k = 0.8 + hsh(row, (x + 32 - joint) >> 4, 11) * 0.4;
      k *= 0.93 + 0.07 * Math.sin(x * 0.8 + row * 5);
      if (y % 8 === 0 || x === joint) k = 0.45;
      const n = (hsh(x, y, 12) - 0.5) * 10;
      return [base[0] * k + n, base[1] * k + n, base[2] * k + n];
    });
  }
  function bibCeil(base) {
    return tile(function (x, y) {
      const n = (hsh(x, y, 14) - 0.5) * 8;
      if (y % 16 < 5) {
        const g = 0.9 + 0.1 * Math.sin(x * 0.7);
        const edge = y % 16 === 0 || y % 16 === 4 ? 0.7 : 1;
        return [base[0] * 0.75 * g * edge + n, base[1] * 0.7 * g * edge + n, base[2] * 0.7 * g * edge + n];
      }
      return [base[0] * 1.5 + n, base[1] * 1.45 + n, base[2] * 1.3 + n];
    });
  }

  /* Spiegelsaal */
  function marblePx(x, y, base, s) {
    const v = Math.sin(x * 0.42 + Math.sin(y * 0.28 + s) * 2.2 + s);
    const vein = Math.abs(v) < 0.1 ? 0.78 : 1;
    const n = (hsh(x, y, s + 3) - 0.5) * 8;
    return [base[0] * vein + n, base[1] * vein + n, base[2] * vein + n];
  }
  function spiegelWalls(base) {
    const mb = [base[0] * 1.35, base[1] * 1.2, base[2] * 1.12];
    const marble = tile(function (x, y) {
      if (y < 2 || y >= 30) return y === 0 || y === 31 ? scl(GOLD, 0.65) : GOLD;
      return marblePx(x, y, mb, 2);
    });
    const mirror = tile(function (x, y) {
      const b = x < 3 || x >= 29 || y < 3 || y >= 29;
      if (b) return ((x + y) & 3) === 0 ? scl(GOLD, 0.7) : GOLD;
      const t = (x + y) / 64;
      let c = mixc([120, 168, 214], [214, 236, 255], t);
      const d = x + y;
      if ((d > 22 && d < 27) || (d > 33 && d < 35)) c = mixc(c, [255, 255, 255], 0.55);
      if (x > 20 && y > 18 && ((x - 20) + (y - 18)) % 6 < 2) c = scl(c, 0.9);
      return c;
    });
    const pil = tile(function (x, y) {
      const cyl = Math.cos((x - 15.5) / 16 * Math.PI * 0.5);
      let k = 0.6 + 0.5 * cyl;
      let c = marblePx(x, y, mb, 6);
      c = scl(c, k);
      if (y < 4 || y >= 28) c = mixc(scl(GOLD, 0.5 + 0.5 * cyl), c, 0.15);
      if (y === 4 || y === 27) c = scl(c, 0.6);
      return c;
    });
    return [{ t: marble, w: 40 }, { t: mirror, w: 80, shim: true }, { t: pil, w: 100 }];
  }
  function spiegelFloor() {
    return tile(function (x, y) {
      const light = ((x >> 4) ^ (y >> 4)) & 1;
      let c = light ? marblePx(x, y, [226, 232, 244], 9) : marblePx(x, y, [64, 74, 112], 13);
      if (x % 16 === 0 || y % 16 === 0) c = scl(GOLD, 0.85);
      return c;
    });
  }
  function spiegelCeil(base) {
    return tile(function (x, y) {
      const border = x % 16 < 2 || y % 16 < 2;
      if (border) return scl(GOLD, 0.55);
      const d = Math.hypot((x % 16) - 8, (y % 16) - 8);
      const k = 1.25 - d * 0.05;
      const n = (hsh(x, y, 15) - 0.5) * 6;
      return [base[0] * k + n, base[1] * k + n, base[2] * k + n];
    });
  }

  function buildTextures(th) {
    let walls, floor, ceil;
    if (th.style === 'bibliothek') { walls = bibWalls(th.wall); floor = bibFloor(th.floor); ceil = bibCeil(th.ceil); }
    else if (th.style === 'spiegelsaal') { walls = spiegelWalls(th.wall); floor = spiegelFloor(); ceil = spiegelCeil(th.ceil); }
    else { walls = kellerWalls(th.wall); floor = kellerFloor(th.floor); ceil = kellerCeil(th.ceil); }
    tex = { walls: walls, '#': walls[0].t, B: makeShelf(5), D: makeDoor(), E: makeExit(walls[0].t), floor: floor, ceil: ceil };
    ambK = th.ambient;
    ambC = th.amb;
    fogC = th.fog || [12, 16, 40];
  }

  function wallVar(mx, my) {
    const h = hsh(mx, my, 77) * 100, ws = tex.walls;
    for (let i = 0; i < ws.length; i++) if (h < ws[i].w) return ws[i];
    return ws[0];
  }

  /* ---------- Sprites (Pixel-Art im Code) ---------- */

  function mkSprite(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    draw(g, w, h);
    return { w: w, h: h, d: g.getImageData(0, 0, w, h).data };
  }
  const rect = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const blob = (g, col, cx, cy, r) => {
    g.fillStyle = col;
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y + 0.5));
      g.fillRect(cx - w, cy + y, 2 * w + 1, 1);
    }
  };
  const rgb = (c) => 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  const GREY = [143, 155, 184];
  const GHOST_COL = { 1: [111, 168, 255], 2: [255, 122, 184], 3: [111, 224, 160] };

  function ghostSprite(type, k, blink) {
    const t = k / 5;
    const body = rgb(mix(GREY, GHOST_COL[type], t));
    const dark = rgb(mix([52, 58, 84], [12, 30, 60], t));
    const happy = k >= 3;
    return mkSprite(26, 30, function (g) {
      let ey;
      if (type === 1) {
        blob(g, body, 13, 9, 7); rect(g, body, 6, 9, 15, 15);
        blob(g, body, 8, 24, 2); blob(g, body, 13, 25, 2); blob(g, body, 18, 24, 2);
        rect(g, rgb(mix([100, 110, 140], [50, 100, 230], t)), 6, 15, 15, 3);
        ey = 6;
      } else if (type === 2) {
        blob(g, body, 13, 12, 10);
        rect(g, body, 8, 22, 3, 2); rect(g, body, 15, 22, 3, 2);
        rect(g, dark, 9, 24, 2, 1); rect(g, dark, 8, 25, 2, 1); rect(g, dark, 9, 26, 2, 1); rect(g, dark, 8, 27, 3, 1);
        rect(g, dark, 16, 24, 2, 1); rect(g, dark, 15, 25, 2, 1); rect(g, dark, 16, 26, 2, 1); rect(g, dark, 15, 27, 3, 1);
        ey = 9;
      } else {
        blob(g, body, 13, 17, 7); rect(g, body, 6, 17, 15, 7);
        blob(g, body, 8, 24, 2); blob(g, body, 13, 25, 2); blob(g, body, 18, 24, 2);
        ey = 13;
      }
      const es = type === 3 ? 4 : 3;
      if (blink) {
        rect(g, dark, 8, ey + 2, es, 1);
        rect(g, dark, 18 - es + 1, ey + 2, es, 1);
      } else {
        rect(g, '#ffffff', 8, ey, es, es + 1);
        rect(g, '#ffffff', 18 - es + 1, ey, es, es + 1);
        const py = happy ? ey + 1 : ey + es - 1;
        rect(g, dark, 9 + (happy ? 1 : 0), py, 1, 1);
        rect(g, dark, 18 - es + 2 + (happy ? 1 : 0), py, 1, 1);
      }
      const my = ey + es + 3;
      if (happy) {
        rect(g, dark, 10, my, 1, 1); rect(g, dark, 11, my + 1, 4, 1); rect(g, dark, 15, my, 1, 1);
        rect(g, '#f4a0b8', 6, my - 1, 2, 1); rect(g, '#f4a0b8', 18, my - 1, 2, 1);
      } else {
        rect(g, dark, 11, my, 4, 1); rect(g, dark, 10, my + 1, 1, 1); rect(g, dark, 15, my + 1, 1, 1);
      }
      if (k === 5) {
        rect(g, '#fff6b0', 2, 4, 1, 3); rect(g, '#fff6b0', 1, 5, 3, 1);
        rect(g, '#fff6b0', 23, 8, 1, 3); rect(g, '#fff6b0', 22, 9, 3, 1);
      }
    });
  }

  function eyesSprite() {
    return mkSprite(26, 30, function (g) {
      rect(g, '#ffffff', 7, 15, 4, 5); rect(g, '#ffffff', 15, 15, 4, 5);
      rect(g, '#223344', 9, 17, 2, 3); rect(g, '#223344', 17, 17, 2, 3);
    });
  }

  function heroSprite(frame) {
    return mkSprite(24, 32, function (g) {
      if (frame === 0) {
        rect(g, '#14142a', 5, 29, 6, 3); rect(g, '#14142a', 13, 29, 6, 3);
        rect(g, '#3b3b6b', 6, 24, 4, 5); rect(g, '#3b3b6b', 14, 24, 4, 5);
      } else {
        rect(g, '#14142a', 5, 28, 6, 3); rect(g, '#14142a', 13, 30, 6, 2);
        rect(g, '#3b3b6b', 6, 24, 4, 4); rect(g, '#3b3b6b', 14, 24, 4, 6);
      }
      rect(g, '#1d9e75', 5, 14, 14, 11);
      rect(g, '#0f6e56', 11, 14, 2, 11);
      rect(g, '#0f6e56', 5, 22, 14, 3);
      rect(g, '#f5c542', 5, 12, 14, 3);
      rect(g, '#f5c542', 15, 14, 3, 7); rect(g, '#d9a52c', 15, 19, 3, 2);
      rect(g, '#5a3a2a', 7, 9, 10, 4);
      blob(g, '#d85a30', 12, 7, 6);
      rect(g, '#f5c542', 7, 6, 11, 2);
      rect(g, '#d85a30', 5, 7, 4, 3); rect(g, '#d85a30', 3, 9, 3, 3); rect(g, '#d85a30', 1, 11, 3, 3);
      blob(g, '#ffffff', 2, 16, 2);
      rect(g, '#1d9e75', 19, 15, 4, 3);
      rect(g, '#e8b894', 21, 17, 2, 2);
    });
  }

  function funkiSprite(frame) {
    return mkSprite(14, 14, function (g) {
      const w = frame ? 0 : 1;
      rect(g, 'rgba(200,230,255,0.9)', 5, 1 + w, 2, 3);
      rect(g, 'rgba(200,230,255,0.9)', 8, 1 + w, 2, 3);
      blob(g, '#f5c542', 8, 8, 3);
      blob(g, '#fff6b0', 4, 9, 2);
      rect(g, '#ffffff', 9, 6, 2, 2);
      rect(g, '#222222', 10, 7, 1, 1);
    });
  }

  function pat(g, rows, map, ox, oy) {
    rows.forEach(function (row, y) {
      for (let x = 0; x < row.length; x++) {
        const c = map[row.charAt(x)];
        if (c) rect(g, c, ox + x, oy + y, 1, 1);
      }
    });
  }

  const SPR = {};
  function buildSprites() {
    SPR.hero = [heroSprite(0), heroSprite(1)];
    SPR.funki = [funkiSprite(0), funkiSprite(1)];
    SPR.ghost = { 1: [], 2: [], 3: [] };
    SPR.ghostB = { 1: [], 2: [], 3: [] };
    for (let t = 1; t <= 3; t++) for (let k = 0; k <= 5; k++) { SPR.ghost[t].push(ghostSprite(t, k, false)); SPR.ghostB[t].push(ghostSprite(t, k, true)); }
    SPR.eyes = eyesSprite();
    SPR.key = mkSprite(14, 14, function (g) {
      blob(g, '#f5c542', 4, 7, 3);
      g.clearRect(3, 6, 2, 2);
      rect(g, '#f5c542', 7, 6, 6, 2);
      rect(g, '#f5c542', 10, 8, 2, 2); rect(g, '#f5c542', 12, 8, 1, 3);
      rect(g, '#fff6b0', 3, 5, 2, 1);
    });
    SPR.oil = mkSprite(14, 14, function (g) {
      rect(g, '#c9a066', 5, 1, 4, 2);
      rect(g, '#8a5a2a', 5, 3, 4, 3);
      rect(g, '#e08a1e', 3, 6, 8, 7);
      rect(g, '#ffd9a0', 4, 7, 1, 5);
      rect(g, '#b86a10', 3, 12, 8, 1);
    });
    SPR.star = mkSprite(14, 14, function (g) {
      pat(g, [
        '.....#.....',
        '.....#.....',
        '....###....',
        '###########',
        '.#########.',
        '..#######..',
        '...#####...',
        '..###.###..',
        '..##...##..',
        '.#.......#.'
      ], { '#': '#ffe27a' }, 1, 2);
      rect(g, '#ffffff', 6, 5, 2, 2);
    });
    SPR.lamp = mkSprite(10, 14, function (g) {
      rect(g, '#2c2c3c', 3, 0, 4, 1);
      rect(g, '#2c2c3c', 2, 1, 6, 1);
      rect(g, '#ffd36b', 2, 2, 6, 9);
      rect(g, '#fff6c8', 4, 4, 2, 5);
      rect(g, '#2c2c3c', 1, 2, 1, 9); rect(g, '#2c2c3c', 8, 2, 1, 9);
      rect(g, '#2c2c3c', 1, 11, 8, 2);
    });
    SPR.lampHud = mkSprite(16, 28, function (g) {
      rect(g, '#2c2c3c', 5, 0, 6, 2);
      rect(g, '#2c2c3c', 4, 2, 8, 2);
      rect(g, '#ffd36b', 4, 4, 8, 13);
      rect(g, '#fff6c8', 6, 6, 4, 9);
      rect(g, '#2c2c3c', 3, 4, 1, 13); rect(g, '#2c2c3c', 12, 4, 1, 13);
      rect(g, '#2c2c3c', 3, 17, 10, 2);
      rect(g, '#e8b894', 4, 19, 8, 6);
      rect(g, '#1d9e75', 2, 24, 12, 4);
    });
  }

  /* ---------- Spielzustand ---------- */

  const OIL_MAX = 100;
  const LAMP = [
    { r: 3.6, half: 24, use: 0.35, chg: 0.6 },
    { r: 5.6, half: 32, use: 1.0, chg: 1.0 },
    { r: 8.2, half: 42, use: 2.6, chg: 1.5 }
  ];
  const NAMES = { 1: ['Wisper', 'Flüsti', 'Raschel'], 2: ['Hopsi', 'Boing', 'Hüpfi'], 3: ['Mimo', 'Schüchti', 'Pünktli'] };
  const STORY = {
    1: ['Danke! Ich flüstere seit 100 Jahren, aber niemand hat zugehört.', 'Endlich Licht! Im Dunkeln habe ich ständig Selbstgespräche geführt.'],
    2: ['Juhu! Ich hüpfe so gern, aber im Dunkeln stosse ich überall an.', 'Boing! Mit Licht sehe ich endlich, wo ich lande.'],
    3: ['Ich habe mich versteckt, weil ich so schüchtern bin. Der Ausgang ist dort!', 'Du bist nett! Komm, ich zeige dir den Weg nach draussen.']
  };

  let map = [], MW = 0, MH = 0;
  let px = 1.5, py = 1.5, ang = 0, dirX = 1, dirY = 0, planeX = 0, planeY = 0.75;
  let third = true, camBack = 2, camX = 0, camY = 0;
  let oil = OIL_MAX, lightLvl = 1, keyCount = 0, stars = 0, starTotal = 0;
  let items = [], ghosts = [], friends = 0, showExit = false;
  let exitPos = [0, 0];
  let time = 0, walkPhase = 0, moving = false;
  let funki = { x: 0, y: 0 };
  let playing = false, lastProgress = 0, hintIdx = 0;
  let source = 'example', sourceIndex = 0, levelInfo = null;
  let lamp = LAMP[1], lampR = 5.6, lampR2 = 31.4, cosHalf = 0.85, lampI = 1;
  let dust = [];
  let bubbleTimer = 0;
  let pushCd = 0;
  const said = {};
  const keys = {};
  const SPEEDS = [
    { name: 'Langsam', move: 1.1, turn: 0.85 },
    { name: 'Normal', move: 1.6, turn: 1.25 },
    { name: 'Schnell', move: 2.4, turn: 2.0 }
  ];
  let speedIdx = 1, velF = 0, velS = 0, angVel = 0, locked = false;

  function isSolid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) return true;
    const c = map[cy][cx];
    return c === '#' || c === 'B' || c === 'D' || c === 'E';
  }
  function isSolidR(x, y, r) {
    return isSolid(Math.floor(x - r), Math.floor(y - r)) || isSolid(Math.floor(x + r), Math.floor(y - r)) ||
      isSolid(Math.floor(x - r), Math.floor(y + r)) || isSolid(Math.floor(x + r), Math.floor(y + r));
  }
  function los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.15);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (isSolid(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false;
    }
    return true;
  }

  function setDir() {
    dirX = Math.cos(ang); dirY = Math.sin(ang);
    planeX = -dirY * 0.66; planeY = dirX * 0.66;
  }

  /* ---------- Meldungen, Ton ---------- */

  const bubble = $('bubble');
  function say(who, text, ms) {
    bubble.hidden = false;
    $('bubbleWho').textContent = who;
    $('bubbleText').textContent = text;
    bubbleTimer = ms || 5200;
  }
  function sayOnce(id, who, text, ms) {
    if (said[id] && time - said[id] < 25) return;
    said[id] = time;
    say(who, text, ms);
  }

  let actx = null, muted = false;
  function beep(f, d, type, vol, slide) {
    if (muted) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const o = actx.createOscillator(), g = actx.createGain(), now = actx.currentTime;
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, now);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, now + d);
      g.gain.setValueAtTime(vol || 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g); g.connect(actx.destination);
      o.start(now); o.stop(now + d);
    } catch (e) { /* kein Ton */ }
  }
  const sfx = {
    pickup: () => beep(660, 0.14, 'triangle', 0.06, 1320),
    door: () => beep(240, 0.3, 'square', 0.035, 110),
    boing: () => beep(260, 0.22, 'sine', 0.07, 700),
    friend: () => { beep(523, 0.14, 'triangle', 0.06); setTimeout(() => beep(659, 0.14, 'triangle', 0.06), 120); setTimeout(() => beep(784, 0.25, 'triangle', 0.06), 240); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.06), i * 150)); }
  };

  /* ---------- Level laden ---------- */

  function loadLevel(parsed) {
    levelInfo = parsed;
    theme = THEME_DEFS[parsed.theme] || THEME_DEFS.keller;
    buildTextures(theme);
    map = parsed.rows.map((r) => r.split(''));
    MH = map.length; MW = map[0].length;
    items = []; ghosts = []; starTotal = 0;
    let sx = 1.5, sy = 1.5;
    const names = { 1: 0, 2: 0, 3: 0 };
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const c = map[y][x];
      if (c === 'S') { sx = x + 0.5; sy = y + 0.5; map[y][x] = '.'; }
      else if (c === 'K' || c === 'O' || c === '*') {
        items.push({ type: c, x: x + 0.5, y: y + 0.5, taken: false, seed: Math.random() * 6 });
        if (c === '*') starTotal++;
        map[y][x] = '.';
      } else if (c === '1' || c === '2' || c === '3') {
        const type = +c;
        const g = {
          type: type, x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, prog: 0, friend: false, seed: Math.random() * 6,
          hopH: 0, grounded: true, hidden: type === 3, name: NAMES[type][names[type] % 3],
          story: STORY[type][names[type] % 2], rate: type === 1 ? 0.8 : type === 2 ? 1.4 : 0.7
        };
        names[type]++;
        if (type === 1) {
          const horiz = !isSolid(x - 1, y) && !isSolid(x + 1, y);
          g.vx = horiz ? 0.7 : 0; g.vy = horiz ? 0 : 0.7;
        }
        ghosts.push(g);
        map[y][x] = '.';
      } else if (c === 'E') { exitPos = [x + 0.5, y + 0.5]; }
    }
    px = sx; py = sy;
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let best = 0, bestLen = -1;
    dirs.forEach(function (d, i) {
      let n = 0;
      while (!isSolid(Math.floor(sx + d[0] * (n + 1)), Math.floor(sy + d[1] * (n + 1))) && n < 30) n++;
      if (n > bestLen) { bestLen = n; best = i; }
    });
    ang = Math.atan2(dirs[best][1], dirs[best][0]);
    setDir();
    oil = OIL_MAX; lightLvl = 1; keyCount = 0; stars = 0; friends = 0; showExit = false;
    time = 0; lastProgress = 0; hintIdx = 0; pushCd = 0; velF = 0; velS = 0; angVel = 0;
    camBack = third ? 2 : 0;
    funki.x = px - 0.4; funki.y = py;
    for (const k in said) delete said[k];
    dust = [];
    for (let i = 0; i < 70; i++) dust.push({ x: -99, y: -99, z: 0.5, vx: 0, vy: 0, vz: 0, life: 0 });
    $('win').hidden = true;
    bubble.hidden = true;
    $('compass').hidden = true;
    $('hudTitle').textContent = parsed.name;
    updateLamp();
    setTimeout(function () {
      if (playing) say('Funki', 'Hallo! Mit W A S D oder den Pfeilen läufst du. Leuchte die Geister an, dann werden sie deine Freunde.', 7500);
    }, 400);
  }

  /* ---------- Licht ---------- */

  function updateLamp() {
    if (oil <= 0) lamp = { r: 2.4, half: 36, use: 0, chg: 0.5, emergency: true };
    else lamp = LAMP[lightLvl];
    const dip = Math.pow(Math.max(0, Math.sin(time * 1.3) * Math.sin(time * 3.1 + 1)), 6) * 0.14;
    const fl = lamp.emergency ? 0.6 : 1 + 0.035 * Math.sin(time * 9) + 0.025 * Math.sin(time * 23.3) + 0.02 * Math.sin(time * 4.1 + 2) - dip;
    lampI = fl;
    lampR = lamp.r; lampR2 = lampR * lampR;
    cosHalf = Math.cos(lamp.half * Math.PI / 180);
  }

  function lightAt(wx, wy) {
    const dx = wx - px, dy = wy - py, d2 = dx * dx + dy * dy;
    let halo = 0;
    if (d2 < 2.56) { const hh = 1 - Math.sqrt(d2) / 1.6; halo = hh * hh * 0.5 * lampI; }
    if (d2 >= lampR2) return halo;
    const d = Math.sqrt(d2), fall = 1 - d / lampR;
    let cone = 1;
    if (d > 0.001) {
      const lo = cosHalf - 0.35, c = (dx * dirX + dy * dirY) / d;
      cone = (c - lo) / (1 - lo);
      cone = cone < 0 ? 0 : cone > 1 ? 1 : cone;
    }
    const Lv = fall * fall * (0.3 + 0.7 * cone) * lampI * 1.25;
    return Lv > halo ? Lv : halo;
  }

  function shadePx(c, L, dist, eK) {
    const a = ambK / (1 + dist * dist * 0.025);
    const kr = a * ambC[0] + L * LAMP_COL[0], kg = a * ambC[1] + L * LAMP_COL[1], kb = a * ambC[2] + L * LAMP_COL[2];
    let r = (c & 255) * kr, g = ((c >> 8) & 255) * kg, b = ((c >> 16) & 255) * kb;
    if (eK) { r += eK * EMIT[0]; g += eK * EMIT[1]; b += eK * EMIT[2]; }
    const f = dist * dist * 0.0045;
    if (f > 0.01) { const ff = f > 0.5 ? 0.5 : f; r += (fogC[0] - r) * ff; g += (fogC[1] - g) * ff; b += (fogC[2] - b) * ff; }
    return (255 << 24) | (c255(b) << 16) | (c255(g) << 8) | c255(r);
  }

  function addGlow(cx, cy, r, col, inten, depth) {
    const x0 = Math.max(0, (cx - r) | 0), x1 = Math.min(W - 1, (cx + r) | 0);
    const y0 = Math.max(0, (cy - r) | 0), y1 = Math.min(H - 1, (cy + r) | 0);
    const r2 = r * r;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (depth > zBuf[x]) continue;
        const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        let f = 1 - Math.sqrt(d2) / r;
        f = f * f * inten;
        const i = y * W + x, c = buf[i];
        buf[i] = (255 << 24) | (c255(((c >> 16) & 255) + col[2] * f) << 16) | (c255(((c >> 8) & 255) + col[1] * f) << 8) | c255((c & 255) + col[0] * f);
      }
    }
  }

  /* ---------- Rendern ---------- */

  function renderWorld(cx, cy) {
    const rd0x = dirX - planeX, rd0y = dirY - planeY, rd1x = dirX + planeX, rd1y = dirY + planeY;
    const half = H / 2, floorT = tex.floor, ceilT = tex.ceil;
    for (let x = 0; x < W; x++) { buf[89 * W + x] = 0xFF1A1428; buf[90 * W + x] = 0xFF1A1428; }
    for (let y = half + 1; y < H; y++) {
      const p = y - half, rowDist = half / p;
      const stx = rowDist * (rd1x - rd0x) / W, sty = rowDist * (rd1y - rd0y) / W;
      let fx = cx + rowDist * rd0x, fy = cy + rowDist * rd0y;
      const yc = H - 1 - y;
      for (let x = 0; x < W; x++) {
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const u = ((fx - ix) * TS) & (TS - 1), v = ((fy - iy) * TS) & (TS - 1);
        const L = lightAt(fx, fy);
        buf[y * W + x] = shadePx(floorT[v * TS + u], L, rowDist, 0);
        buf[yc * W + x] = shadePx(ceilT[v * TS + u], L * 0.6, rowDist, 0);
        fx += stx; fy += sty;
      }
    }
    for (let x = 0; x < W; x++) {
      const cam = 2 * x / W - 1, rdx = dirX + planeX * cam, rdy = dirY + planeY * cam;
      let mx = Math.floor(cx), my = Math.floor(cy);
      const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
      let stepX, stepY, sdx, sdy;
      if (rdx < 0) { stepX = -1; sdx = (cx - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - cx) * ddx; }
      if (rdy < 0) { stepY = -1; sdy = (cy - my) * ddy; } else { stepY = 1; sdy = (my + 1 - cy) * ddy; }
      let side = 0, hit = false, ch = '#', guard = 0;
      while (!hit && guard++ < 90) {
        if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
        if (mx < 0 || my < 0 || mx >= MW || my >= MH) { hit = true; ch = '#'; }
        else {
          const c = map[my][mx];
          if (c === '#' || c === 'B' || c === 'D' || c === 'E') { hit = true; ch = c; }
        }
      }
      let perp = side === 0 ? sdx - ddx : sdy - ddy;
      if (perp < 0.05) perp = 0.05;
      zBuf[x] = perp;
      const lineH = Math.floor(H / perp);
      let ds = Math.floor(-lineH / 2 + H / 2); if (ds < 0) ds = 0;
      let de = Math.floor(lineH / 2 + H / 2); if (de >= H) de = H - 1;
      let wx = side === 0 ? cy + perp * rdy : cx + perp * rdx;
      wx -= Math.floor(wx);
      let tx = Math.floor(wx * TS);
      if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) tx = TS - 1 - tx;
      const L = lightAt(cx + rdx * perp, cy + rdy * perp) * (side ? 0.85 : 1);
      let T = tex[ch], wv = null;
      if (ch === '#') { wv = wallVar(mx, my); T = wv.t; }
      let eK = 0;
      if (wv && wv.shim) eK = 0.1 + 0.09 * Math.sin(time * 1.7 + wx * 5 + mx * 1.3 + my);
      else if (ch === 'D') eK = (keyCount > 0 ? 0.5 : 0.22) * (0.75 + 0.25 * Math.sin(time * 3));
      else if (ch === 'E') eK = (showExit ? 1.1 : 0.7) * (0.8 + 0.2 * Math.sin(time * 2.4));
      const stepT = TS / lineH;
      let tp = (ds - H / 2 + lineH / 2) * stepT;
      for (let y = ds; y <= de; y++) {
        const ty = Math.floor(tp) & (TS - 1);
        tp += stepT;
        buf[y * W + x] = shadePx(T[ty * TS + tx], L, perp, eK);
      }
    }
  }

  function drawShadow(sx, gy, w, hh, ty, lift) {
    const rx = Math.max(2, w * 0.5), ry = Math.max(1, hh * 0.07);
    const k = 0.62 + Math.min(0.2, lift * 0.9);
    const x0 = Math.max(0, Math.floor(sx - rx)), x1 = Math.min(W - 1, Math.floor(sx + rx));
    const y0 = Math.max(0, Math.floor(gy - ry)), y1 = Math.min(H - 1, Math.floor(gy + ry));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (ty >= zBuf[x]) continue;
      const dx = (x - sx) / rx, dy = (y - gy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const i = y * W + x, c = buf[i];
      buf[i] = (255 << 24) | (((((c >> 16) & 255) * k) | 0) << 16) | (((((c >> 8) & 255) * k) | 0) << 8) | (((c & 255) * k) | 0);
    }
  }

  function drawSprites(cx, cy, list) {
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    for (const s of list) {
      const rx = s.x - cx, ry = s.y - cy;
      s.tx = invDet * (dirY * rx - dirX * ry);
      s.ty = invDet * (-planeY * rx + planeX * ry);
    }
    list.sort((a, b) => b.ty - a.ty);
    for (const s of list) {
      if (s.ty < (s.minTy || 0.2)) continue;
      const sx = (W / 2) * (1 + s.tx / s.ty);
      const unit = H / s.ty;
      const hh = unit * s.scale, ww = hh * (s.spr.w / s.spr.h);
      const gy = H / 2 + unit * (0.5 - (s.lift || 0));
      const top = gy - hh;
      const x0 = Math.floor(sx - ww / 2), x1 = Math.floor(sx + ww / 2);
      const f = clamp(0.28 + lightAt(s.x, s.y) * 0.9 + (s.emit || 0), 0, 1.5) / (1 + s.ty * s.ty * 0.012);
      const spr = s.spr, d = spr.d;
      if (s.shadow) drawShadow(sx, H / 2 + unit * 0.5, ww * s.shadow, hh, s.ty, (s.lift || 0));
      const ya = Math.max(0, Math.floor(top)), yb = Math.min(H, Math.floor(gy));
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
        if (s.ty >= zBuf[x]) continue;
        let u = Math.floor((x - x0) * spr.w / ww);
        if (u < 0) u = 0; else if (u >= spr.w) u = spr.w - 1;
        for (let y = ya; y < yb; y++) {
          let v = Math.floor((y - top) * spr.h / hh);
          if (v < 0) v = 0; else if (v >= spr.h) v = spr.h - 1;
          let uu = u;
          if (s.wob) { uu = u + Math.round(Math.sin(time * 4 + v * 0.4 + (s.seed || 0)) * s.wob * (v / spr.h)); if (uu < 0 || uu >= spr.w) continue; }
          const i = (v * spr.w + uu) * 4;
          if (d[i + 3] < 128) continue;
          buf[y * W + x] = pack(d[i] * f, d[i + 1] * f, d[i + 2] * f);
        }
      }
      if (s.glow) addGlow(sx, top + hh * 0.5, hh * (s.glowR || 0.9), s.glow, s.glowI || 0.7, s.ty);
    }
  }

  function drawDust(cx, cy) {
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    for (const p of dust) {
      if (p.life <= 0) continue;
      const rx = p.x - cx, ry = p.y - cy;
      const tx = invDet * (dirY * rx - dirX * ry), ty = invDet * (-planeY * rx + planeX * ry);
      if (ty < 0.3) continue;
      const sx = Math.floor((W / 2) * (1 + tx / ty));
      const sy = Math.floor(H / 2 + (H / ty) * (0.5 - p.z));
      if (sx < 0 || sx >= W - 1 || sy < 0 || sy >= H - 1 || ty >= zBuf[sx]) continue;
      const L = lightAt(p.x, p.y);
      if (L < 0.06) continue;
      const a = clamp(L * 1.1, 0, 1) * clamp(p.life * 1.5, 0, 1);
      const size = ty < 2 ? 2 : 1;
      for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
        const i = (sy + yy) * W + sx + xx, c = buf[i];
        buf[i] = pack((c & 255) + 255 * a, ((c >> 8) & 255) + 238 * a, ((c >> 16) & 255) + 190 * a);
      }
    }
  }

  function drawEgoLantern() {
    const spr = SPR.lampHud, sc = 3;
    const bob = moving ? Math.sin(walkPhase) * 2 : Math.sin(time * 2) * 1;
    const ox = W - 20 - spr.w * sc / 2 + Math.cos(walkPhase * 0.5) * (moving ? 2 : 0);
    const oy = H - 62 + bob;
    addGlow(ox + spr.w * sc / 2, oy + 24, 70, [255, 205, 110], 0.55 * lampI, 0);
    for (let y = 0; y < spr.h; y++) for (let x = 0; x < spr.w; x++) {
      const i = (y * spr.w + x) * 4;
      if (spr.d[i + 3] < 128) continue;
      for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) {
        const X = Math.floor(ox + x * sc + xx), Y = Math.floor(oy + y * sc + yy);
        if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
        buf[Y * W + X] = pack(spr.d[i], spr.d[i + 1], spr.d[i + 2]);
      }
    }
  }

  function render() {
    setDir();
    updateLamp();
    const cx = px - dirX * camBack, cy = py - dirY * camBack;
    camX = cx; camY = cy;
    renderWorld(cx, cy);

    const list = [];
    items.forEach(function (it, i) {
      if (it.taken) return;
      const sprite = it.type === 'K' ? SPR.key : it.type === 'O' ? SPR.oil : SPR.star;
      const col = it.type === 'K' ? [255, 210, 80] : it.type === 'O' ? [255, 150, 40] : [255, 235, 120];
      list.push({
        x: it.x, y: it.y, spr: sprite, scale: it.type === 'O' ? 0.3 : 0.26,
        lift: 0.14 + 0.05 * Math.sin(time * 3 + it.seed), emit: 0.55, glow: col, glowR: 1.5,
        glowI: 0.55 + 0.2 * Math.sin(time * 4 + it.seed), shadow: 0.7, seed: it.seed
      });
    });
    ghosts.forEach(function (g) {
      let sprite, stage = Math.min(5, Math.floor(g.prog * 5.99));
      if (g.friend) stage = 5;
      if (g.type === 3 && g.hidden) sprite = SPR.eyes;
      else sprite = (((time * 0.6 + g.seed) % 4) < 0.1 ? SPR.ghostB : SPR.ghost)[g.type][stage];
      const col = mix([120, 130, 160], GHOST_COL[g.type], g.friend ? 1 : Math.min(1, g.prog * 1.2));
      list.push({
        x: g.x, y: g.y, spr: sprite, scale: g.type === 2 ? 0.7 : g.type === 3 ? 0.55 : 0.75,
        lift: 0.05 + (g.hopH || 0) + 0.04 * Math.sin(time * 2 + g.seed), emit: 0.35 + g.prog * 0.5,
        glow: col, glowR: 1.1, glowI: g.hidden ? 0.1 : 0.45 + g.prog * 0.5,
        shadow: g.hidden ? 0 : 0.6, wob: g.hidden ? 0 : (g.type === 2 ? 0.5 : 1.3), seed: g.seed
      });
    });
    list.push({
      x: funki.x, y: funki.y, spr: SPR.funki[Math.sin(time * 22) > 0 ? 1 : 0], scale: 0.3,
      lift: 0.55 + 0.04 * Math.sin(time * 5), emit: 1, glow: [255, 235, 140], glowR: 1.8, glowI: 0.6, minTy: 0.7
    });
    if (camBack > 0.45) {
      list.push({
        x: px, y: py, spr: SPR.hero[moving && Math.sin(walkPhase) > 0 ? 1 : 0], scale: 0.6,
        lift: moving ? Math.abs(Math.sin(walkPhase)) * 0.015 : 0, emit: 0.1, shadow: 0.55
      });
      list.push({
        x: px - dirY * 0.2 + dirX * 0.05, y: py + dirX * 0.2 + dirY * 0.05, spr: SPR.lamp, scale: 0.16,
        lift: 0.26 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.015 : 0), emit: 1.2,
        glow: [255, 205, 110], glowR: 3.4 * (0.8 + lightLvl * 0.25), glowI: 0.8 * lampI
      });
    }
    drawSprites(cx, cy, list);
    drawDust(cx, cy);
    if (camBack < 0.3) drawEgoLantern();
    ctx.putImageData(img, 0, 0);
  }

  /* ---------- Spiellogik ---------- */

  function blockedByGhost(x, y) {
    for (const g of ghosts) {
      if (g.friend || g.type === 3) continue;
      const nd = Math.hypot(x - g.x, y - g.y);
      if (nd < 0.5 && nd < Math.hypot(px - g.x, py - g.y)) return true;
    }
    return false;
  }

  function tryMove(nx, ny) {
    const r = 0.22;
    if (!isSolidR(nx, py, r) && !blockedByGhost(nx, py)) px = nx;
    if (!isSolidR(px, ny, r) && !blockedByGhost(px, ny)) py = ny;
  }

  function respawnDust(p) {
    for (let k = 0; k < 8; k++) {
      const d = 0.6 + Math.random() * lampR * 0.9;
      const a = ang + (Math.random() - 0.5) * 2 * (lamp.half * Math.PI / 180);
      const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
      if (isSolid(Math.floor(x), Math.floor(y))) continue;
      p.x = x; p.y = y; p.z = 0.1 + Math.random() * 0.8;
      p.vx = (Math.random() - 0.5) * 0.12; p.vy = (Math.random() - 0.5) * 0.12; p.vz = (Math.random() - 0.4) * 0.05;
      p.life = 2.5 + Math.random() * 5;
      return;
    }
    p.life = 0;
  }

  function progress() { lastProgress = time; }

  function befriend(g) {
    g.friend = true; g.prog = 1; g.hidden = false;
    friends++;
    progress();
    sfx.friend();
    say(g.name, g.story, 7000);
    if (g.type === 3) { showExit = true; $('compass').hidden = false; }
    if (g.type === 2) g.hopAmp = 0.12;
    oil = Math.min(OIL_MAX, oil + 8);
  }

  function update(dt) {
    time += dt;
    const sp = SPEEDS[speedIdx];
    const turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    angVel += (turn * sp.turn - angVel) * Math.min(1, dt * 9);
    ang += angVel * dt;
    setDir();
    let fwd = (keys.up ? 1 : 0) - (keys.down ? 0.7 : 0);
    let str = ((keys.sr ? 1 : 0) - (keys.sl ? 1 : 0)) * 0.8;
    const tl = Math.hypot(fwd, str);
    if (tl > 1) { fwd /= tl; str /= tl; }
    velF += (fwd * sp.move - velF) * Math.min(1, dt * 8);
    velS += (str * sp.move - velS) * Math.min(1, dt * 8);
    const speedNow = Math.hypot(velF, velS);
    moving = speedNow > 0.12;
    if (moving) {
      tryMove(px + (dirX * velF - dirY * velS) * dt, py + (dirY * velF + dirX * velS) * dt);
      walkPhase += dt * speedNow * 3.6;
    }

    if (oil > 0) {
      oil = Math.max(0, oil - lamp.use * dt);
      if (oil <= 0) sayOnce('oil0', 'Funki', 'Das Öl ist leer! Such eine Öl-Flasche, dann leuchtet die Laterne wieder richtig.', 6000);
    }
    updateLamp();
    if (oil > 0 && oil < 20) sayOnce('oillow', 'Funki', 'Das Öl wird knapp. Leuchte schwächer (Taste 1) oder such Öl.', 5000);

    let target = third ? 2.0 : 0;
    if (third) {
      let t = 0.1;
      for (; t <= 2.0; t += 0.05) { if (isSolidR(px - dirX * t, py - dirY * t, 0.14)) break; }
      target = Math.max(0, t - 0.1);
    }
    camBack += (target - camBack) * Math.min(1, dt * 10);

    const tx = px - (-dirY) * 0.55 + dirX * 0.1, ty = py - dirX * 0.55 + dirY * 0.1;
    funki.x += (tx - funki.x) * Math.min(1, dt * 4);
    funki.y += (ty - funki.y) * Math.min(1, dt * 4);

    if (pushCd > 0) pushCd -= dt;

    for (const g of ghosts) {
      const dx = g.x - px, dy = g.y - py, d = Math.hypot(dx, dy);
      if (g.friend) {
        g.hopH = (g.type === 2 ? 0.14 * Math.abs(Math.sin(time * 4 + g.seed)) : 0.05 + 0.04 * Math.sin(time * 3 + g.seed));
        continue;
      }
      if (g.type === 1 && d > 0.9) {
        const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
        const ax = g.x + Math.sign(g.vx) * 0.35 + g.vx * dt, ay = g.y + Math.sign(g.vy) * 0.35 + g.vy * dt;
        if (isSolid(Math.floor(ax), Math.floor(ay))) { g.vx = -g.vx; g.vy = -g.vy; }
        else { g.x = nx; g.y = ny; }
      }
      if (g.type === 2) {
        const ph = (time + g.seed) % 1.8;
        g.grounded = ph < 0.7;
        g.hopH = g.grounded ? 0 : Math.sin(Math.PI * (ph - 0.7) / 1.1) * 0.42;
        if (d < 0.8 && pushCd <= 0) {
          const nxp = px - dx / (d || 1) * 0.9, nyp = py - dy / (d || 1) * 0.9;
          if (!isSolidR(nxp, nyp, 0.22)) { px = nxp; py = nyp; }
          pushCd = 1.4;
          sfx.boing();
          sayOnce('hop', 'Funki', 'Hopsi schubst dich! Leuchte ihn an, wenn er gerade gelandet ist.', 5500);
        }
      }
      let lit = false;
      if (d < Math.min(lampR * 0.9, 7) && d > 0.05) {
        const c = (dx * dirX + dy * dirY) / d;
        if (c > cosHalf && los(px, py, g.x, g.y)) lit = true;
      }
      if (g.type === 2 && !g.grounded) lit = false;
      if (lit) {
        const prox = 1.25 - 0.6 * (d / lampR);
        g.prog += dt * lamp.chg * prox * g.rate;
        if (g.hidden && g.prog > 0.05) g.hidden = false;
        if (g.type === 1) sayOnce('lit1', 'Funki', 'Gut! Halte das Licht auf ihn, bis er bunt wird.', 4500);
      } else g.prog = Math.max(0, g.prog - 0.3 * dt);
      if (g.prog >= 1) befriend(g);
    }

    for (const it of items) {
      if (it.taken) continue;
      if (Math.hypot(it.x - px, it.y - py) < 0.55) {
        it.taken = true; progress(); sfx.pickup();
        if (it.type === 'K') { keyCount++; say('Funki', 'Ein Schlüssel! Damit kannst du eine Tür öffnen.', 4000); }
        else if (it.type === 'O') { oil = Math.min(OIL_MAX, oil + 35); say('Funki', 'Öl aufgefüllt!', 2500); }
        else { stars++; say('Funki', 'Ein Stern! ' + stars + ' von ' + starTotal + '.', 2500); }
      }
    }

    const cxm = Math.floor(px), cym = Math.floor(py);
    for (let yy = cym - 1; yy <= cym + 1; yy++) for (let xx = cxm - 1; xx <= cxm + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      const c = map[yy][xx];
      if (c !== 'D' && c !== 'E') continue;
      const dd = Math.hypot(xx + 0.5 - px, yy + 0.5 - py);
      if (c === 'D' && dd < 1.05) {
        if (keyCount > 0) {
          keyCount--; map[yy][xx] = '.'; progress(); sfx.door();
          say('Funki', 'Die Tür ist offen!', 3000);
        } else sayOnce('nokey', 'Funki', 'Die Tür ist zu. Du brauchst einen Schlüssel. Such etwas Goldenes, das leuchtet.', 5000);
      } else if (c === 'E' && dd < 1.05) { finishLevel(); return; }
    }

    for (const p of dust) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.life <= 0 || p.z < 0.02 || p.z > 0.98 || isSolid(Math.floor(p.x), Math.floor(p.y)) ||
        Math.hypot(p.x - px, p.y - py) > lampR) respawnDust(p);
    }

    if (time - lastProgress > 40) {
      const hints = [
        'Tipp: Mit Taste 3 leuchtet die Laterne heller, kostet aber mehr Öl.',
        'Tipp: Geister werden bunt, wenn du sie lange genug anleuchtest.',
        'Tipp: Mit V wechselst du zwischen Schulterblick und Ego-Sicht.',
        'Tipp: Goldene Schlüssel öffnen die leuchtenden Türen.'
      ];
      say('Funki', hints[hintIdx++ % hints.length], 6000);
      lastProgress = time;
    }

    if (bubbleTimer > 0) { bubbleTimer -= dt * 1000; if (bubbleTimer <= 0) bubble.hidden = true; }
  }

  function finishLevel() {
    playing = false;
    exitLock();
    sfx.win();
    const total = ghosts.length;
    $('winTitle').textContent = 'Geschafft!';
    $('winText').textContent = 'Freunde: ' + friends + ' von ' + total + '. Sterne: ' + stars + ' von ' + starTotal + '.';
    const nextBtn = $('winNext');
    nextBtn.hidden = !(source === 'example' && sourceIndex < LevelTools.EXAMPLES.length - 1);
    $('winEdit').hidden = source !== 'custom';
    $('win').hidden = false;
  }

  function updateHud() {
    $('oilFill').style.width = (oil / OIL_MAX * 100).toFixed(0) + '%';
    $('oilFill').style.background = oil <= 0 ? '#e24b4a' : oil < 20 ? '#ef9f27' : '#ffcf6b';
    $('hudKeys').textContent = String(keyCount);
    $('hudFriends').textContent = friends + '/' + ghosts.length;
    $('hudStars').textContent = stars + '/' + starTotal;
    for (let i = 0; i < 3; i++) $('lamp' + (i + 1)).setAttribute('aria-pressed', String(lightLvl === i));
    $('camBtn').textContent = third ? 'Schulterblick' : 'Ego-Sicht';
    $('speedBtn').textContent = 'Tempo: ' + SPEEDS[speedIdx].name;
    if (showExit) {
      const rel = Math.atan2(exitPos[1] - py, exitPos[0] - px) - ang;
      $('compassArrow').style.transform = 'rotate(' + (rel * 180 / Math.PI).toFixed(0) + 'deg)';
    }
  }

  /* ---------- Schleife ---------- */

  let last = 0, hudTick = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    if (playing) {
      update(dt);
      if (playing) { render(); if ((hudTick++ % 3) === 0) updateHud(); }
    } else if (map.length && !$('game').hidden) {
      render();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Eingabe ---------- */

  const KEYMAP = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    q: 'sl', Q: 'sl', e: 'sr', E: 'sr'
  };

  function setLight(i) { lightLvl = i; progress(); }
  function toggleCam() { third = !third; }
  function cycleSpeed() { speedIdx = (speedIdx + 1) % SPEEDS.length; updateHud(); say('Funki', 'Tempo: ' + SPEEDS[speedIdx].name, 1800); }

  window.addEventListener('keydown', function (e) {
    if (!playing) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    const k = KEYMAP[e.key];
    if (k) { keys[k] = true; e.preventDefault(); return; }
    if (e.key === '1') setLight(0);
    else if (e.key === '2') setLight(1);
    else if (e.key === '3') setLight(2);
    else if (e.key === 'v' || e.key === 'V') toggleCam();
    else if (e.key === 't' || e.key === 'T') cycleSpeed();
    else if (e.key === 'm' || e.key === 'M') { muted = !muted; $('muteBtn').textContent = muted ? 'Ton aus' : 'Ton an'; }
    else if (e.key === 'Escape') backToMenu();
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { for (const k in keys) keys[k] = false; });

  let drag = null, moved = 0;
  function exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (x) { /* egal */ } }
  document.addEventListener('pointerlockchange', function () {
    locked = document.pointerLockElement === canvas;
    $('mouseHint').textContent = locked ? 'Maus-Steuerung an. Esc beendet sie.' : 'Klick ins Bild: Maus-Steuerung. Oder mit gedrückter Maustaste ziehen.';
  });
  document.addEventListener('pointerlockerror', function () {
    locked = false;
    $('mouseHint').textContent = 'Maus-Steuerung geht hier nicht. Zieh mit gedrückter Maustaste.';
  });
  canvas.addEventListener('pointerdown', function (e) {
    drag = e.clientX; moved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!playing) return;
    if (locked) { ang += e.movementX * 0.0022; return; }
    if (drag === null) return;
    ang += (e.clientX - drag) * 0.004;
    moved += Math.abs(e.clientX - drag);
    drag = e.clientX;
  });
  canvas.addEventListener('pointerup', function (e) {
    const wasClick = drag !== null && moved < 4;
    drag = null;
    if (wasClick && e.pointerType === 'mouse' && playing && !locked) {
      try {
        const r = canvas.requestPointerLock();
        if (r && r.catch) r.catch(function () { $('mouseHint').textContent = 'Maus-Steuerung geht hier nicht. Zieh mit gedrückter Maustaste.'; });
      } catch (x) { /* egal */ }
    }
  });
  canvas.addEventListener('pointercancel', function () { drag = null; });

  document.querySelectorAll('[data-k]').forEach(function (b) {
    const k = b.getAttribute('data-k');
    const on = function (e) { keys[k] = true; e.preventDefault(); };
    const off = function () { keys[k] = false; };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointerleave', off);
    b.addEventListener('pointercancel', off);
  });

  /* ---------- Menü und Editor ---------- */

  function show(view) {
    $('menu').hidden = view !== 'menu';
    $('editor').hidden = view !== 'editor';
    $('game').hidden = view !== 'game';
  }

  function startParsed(parsed, src, idx) {
    source = src; sourceIndex = idx || 0;
    show('game');
    playing = true;
    for (const k in keys) keys[k] = false;
    loadLevel(parsed);
    updateHud();
    $('screen').scrollIntoView({ block: 'nearest' });
  }

  function backToMenu() {
    playing = false;
    exitLock();
    for (const k in keys) keys[k] = false;
    show(source === 'custom' ? 'editor' : 'menu');
    if (source === 'custom') refreshEditor();
  }

  function startExample(i) {
    const parsed = LevelTools.parse(LevelTools.EXAMPLES[i].text);
    startParsed(parsed, 'example', i);
  }

  const ta = $('lvltext');
  const st = $('senttext');
  const asciiOut = $('asciiOut');
  const msgBox = $('editMsgs');
  const prev = $('preview');
  let edMode = 'saetze';
  let customParsed = null;
  let genToken = 0;
  const PREV_COL = {
    '#': '#4a4f78', B: '#8a5a30', '.': '#1a1a30', S: '#46c28a', E: '#ffd36b', K: '#f5c542', D: '#a0642d',
    O: '#e08a1e', '*': '#ffe27a', '1': '#6fa8ff', '2': '#ff7ab8', '3': '#6fe0a0'
  };

  function activeText() { return edMode === 'saetze' ? st.value : ta.value; }

  function showMsgs(errors, warnings) {
    msgBox.textContent = '';
    const add = function (cls, text) {
      const p = document.createElement('p');
      p.className = cls; p.textContent = text; msgBox.appendChild(p);
    };
    if (errors.length) errors.forEach((m) => add('err', m));
    else add('ok', 'Das Level ist in Ordnung und lösbar.');
    warnings.forEach((m) => add('warn', m));
  }

  function drawPreview(parsed) {
    const pc = prev.getContext('2d');
    if (!parsed || !parsed.rows || !parsed.rows.length) { pc.clearRect(0, 0, prev.width, prev.height); return; }
    const cell = Math.max(6, Math.min(16, Math.floor(320 / parsed.w), Math.floor(260 / parsed.h)));
    prev.width = parsed.w * cell; prev.height = parsed.h * cell;
    pc.font = Math.floor(cell * 0.8) + 'px sans-serif';
    pc.textAlign = 'center'; pc.textBaseline = 'middle';
    for (let y = 0; y < parsed.h; y++) for (let x = 0; x < parsed.w; x++) {
      const c = parsed.rows[y].charAt(x);
      pc.fillStyle = PREV_COL[c] || '#000';
      pc.fillRect(x * cell, y * cell, cell, cell);
      if (c !== '#' && c !== '.' && c !== 'B' && cell >= 9) {
        pc.fillStyle = (c === 'E' || c === 'K' || c === '*' || c === 'S') ? '#1a1a30' : '#ffffff';
        pc.fillText(c, x * cell + cell / 2, y * cell + cell / 2 + 1);
      }
    }
  }

  function applyResult(res) {
    customParsed = res.ok && res.parsed ? res.parsed : null;
    showMsgs(res.errors, res.warnings);
    drawPreview(res.parsed);
    if (edMode === 'saetze') asciiOut.value = res.ascii || '';
  }

  function refreshEditor() {
    const token = ++genToken;
    if (edMode === 'zeichen') {
      const p = LevelTools.parse(ta.value);
      p.parsed = p;
      applyResult(p);
      return Promise.resolve(p);
    }
    return SentenceLang.describe(st.value).then(function (res) {
      if (token === genToken) applyResult(res);
      return res;
    });
  }

  let prevTimer = 0;
  function scheduleRefresh() { clearTimeout(prevTimer); prevTimer = setTimeout(refreshEditor, 200); }
  ta.addEventListener('input', scheduleRefresh);
  st.addEventListener('input', scheduleRefresh);

  function renderTemplates() {
    const box = $('exTemplates');
    box.textContent = '';
    const add = function (label, text, target) {
      const b = document.createElement('button');
      b.className = 'ghost'; b.textContent = label;
      b.addEventListener('click', function () { target.value = text; refreshEditor(); });
      box.appendChild(b);
    };
    if (edMode === 'saetze') SentenceLang.EXAMPLES.forEach(function (e) { add('Vorlage: ' + e.title, e.text, st); });
    else LevelTools.EXAMPLES.forEach(function (e, i) { add('Vorlage: Level ' + (i + 1), e.text, ta); });
  }

  function setMode(m) {
    edMode = m;
    $('modeS').setAttribute('aria-pressed', String(m === 'saetze'));
    $('modeC').setAttribute('aria-pressed', String(m === 'zeichen'));
    $('sentPane').hidden = m !== 'saetze';
    $('sentHelp').hidden = m !== 'saetze';
    $('asciiPanel').hidden = m !== 'saetze';
    $('charPane').hidden = m !== 'zeichen';
    $('charHelp').hidden = m !== 'zeichen';
    renderTemplates();
    return refreshEditor();
  }

  function saved() {
    try { return JSON.parse(localStorage.getItem('lf_levels') || '[]'); } catch (e) { return []; }
  }
  function renderSaved() {
    const box = $('savedList');
    box.textContent = '';
    const list = saved();
    if (!list.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Noch nichts gespeichert.'; box.appendChild(p); return; }
    list.forEach(function (it, i) {
      const row = document.createElement('div'); row.className = 'saved-row';
      const b = document.createElement('button');
      b.textContent = it.name + (it.mode === 'saetze' ? ' (Sätze)' : ' (Zeichen)');
      b.addEventListener('click', function () {
        const m = it.mode === 'saetze' ? 'saetze' : 'zeichen';
        (m === 'saetze' ? st : ta).value = it.text;
        setMode(m);
      });
      const x = document.createElement('button'); x.textContent = 'Löschen'; x.className = 'ghost';
      x.addEventListener('click', function () {
        const l = saved(); l.splice(i, 1);
        try { localStorage.setItem('lf_levels', JSON.stringify(l)); } catch (e) { /* egal */ }
        renderSaved();
      });
      row.appendChild(b); row.appendChild(x); box.appendChild(row);
    });
  }

  function legend() {
    const box = $('legend');
    const rows = [
      ['#', 'Wand'], ['B', 'Bücherregal'], ['.', 'Boden'], ['S', 'Start'], ['E', 'Ausgang'], ['K', 'Schlüssel'],
      ['D', 'Tür'], ['O', 'Öl'], ['*', 'Stern'], ['1', 'Flüsterer'], ['2', 'Hüpfer'], ['3', 'Schüchterner']
    ];
    rows.forEach(function (r) {
      const li = document.createElement('li');
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = PREV_COL[r[0]];
      sw.textContent = r[0];
      sw.style.color = ['E', 'K', '*', 'S'].indexOf(r[0]) >= 0 ? '#1a1a30' : '#fff';
      li.appendChild(sw); li.appendChild(document.createTextNode(' ' + r[1]));
      box.appendChild(li);
    });
  }

  function copyText(text, okMsg) {
    const done = function (m) { $('copyMsg').textContent = m; setTimeout(function () { $('copyMsg').textContent = ''; }, 3500); };
    const fallback = function () { (edMode === 'saetze' ? st : ta).select(); done('Markiere den Text und kopiere ihn von Hand.'); };
    try {
      navigator.clipboard.writeText(text).then(function () { done(okMsg); }, fallback);
    } catch (e) { fallback(); }
  }

  function wireUi() {
    const ex = $('exampleBtns');
    LevelTools.EXAMPLES.forEach(function (e, i) {
      const b = document.createElement('button');
      b.className = 'big'; b.textContent = e.title;
      b.addEventListener('click', function () { startExample(i); });
      ex.appendChild(b);
    });
    $('toEditor').addEventListener('click', function () {
      source = 'custom';
      show('editor');
      if (!ta.value.trim()) ta.value = LevelTools.TEMPLATE;
      if (!st.value.trim()) st.value = SentenceLang.EXAMPLES[0].text;
      setMode(edMode);
      renderSaved();
    });
    $('modeS').addEventListener('click', function () { setMode('saetze'); });
    $('modeC').addEventListener('click', function () { setMode('zeichen'); });
    $('edBack').addEventListener('click', function () { show('menu'); });
    $('edTest').addEventListener('click', function () {
      refreshEditor().then(function (r) {
        if (r.ok && r.parsed) startParsed(r.parsed, 'custom', 0);
        else msgBox.scrollIntoView({ block: 'nearest' });
      });
    });
    $('edTemplate').addEventListener('click', function () {
      if (edMode === 'saetze') st.value = SentenceLang.TEMPLATE; else ta.value = LevelTools.TEMPLATE;
      refreshEditor();
    });
    $('edToChars').addEventListener('click', function () {
      if (asciiOut.value.trim()) ta.value = asciiOut.value;
      setMode('zeichen');
    });
    $('edCopy').addEventListener('click', function () { copyText(activeText(), 'Text kopiert. Schick ihn jemandem, der ihn hier einfügt.'); });
    $('edSave').addEventListener('click', function () {
      const text = activeText();
      const nm = /^\s*(?:name|titel)\s*:\s*(.+)$/im.exec(text);
      const entry = { name: nm ? nm[1].trim().slice(0, 40) : 'Level', text: text, mode: edMode };
      const l = saved();
      const idx = l.findIndex((x) => x.name === entry.name && x.mode === entry.mode);
      if (idx >= 0) l[idx] = entry; else l.push(entry);
      try { localStorage.setItem('lf_levels', JSON.stringify(l.slice(-20))); $('copyMsg').textContent = 'Gespeichert in diesem Browser.'; }
      catch (e) { $('copyMsg').textContent = 'Speichern geht hier nicht. Kopiere den Text stattdessen.'; }
      setTimeout(function () { $('copyMsg').textContent = ''; }, 3500);
      renderSaved();
    });
    $('menuBtn').addEventListener('click', backToMenu);
    $('camBtn').addEventListener('click', toggleCam);
    $('speedBtn').addEventListener('click', cycleSpeed);
    $('muteBtn').addEventListener('click', function () { muted = !muted; $('muteBtn').textContent = muted ? 'Ton aus' : 'Ton an'; });
    for (let i = 0; i < 3; i++) $('lamp' + (i + 1)).addEventListener('click', function () { setLight(i); });
    $('winAgain').addEventListener('click', function () {
      if (source === 'custom') { if (customParsed) startParsed(customParsed, 'custom', 0); }
      else startExample(sourceIndex);
    });
    $('winNext').addEventListener('click', function () { startExample(sourceIndex + 1); });
    $('winEdit').addEventListener('click', function () { backToMenu(); });
    $('winMenu').addEventListener('click', function () { source = 'example'; show('menu'); });
    legend();
  }

  buildSprites();
  buildTextures(theme);
  wireUi();
  show('menu');
  requestAnimationFrame(frame);

  window.__lf = {
    state: function () { return { px: px, py: py, ang: ang, oil: oil, keys: keyCount, friends: friends, stars: stars, playing: playing, third: third, camBack: camBack }; },
    start: startExample,
    step: function (dt) { if (playing) { update(dt); if (playing) render(); } },
    set: function (o) { if (o.px !== undefined) px = o.px; if (o.py !== undefined) py = o.py; if (o.ang !== undefined) ang = o.ang; if (o.third !== undefined) third = o.third; if (o.light !== undefined) lightLvl = o.light; },
    ghosts: function () { return ghosts.map(function (g) { return { t: g.type, x: g.x, y: g.y, p: g.prog, f: g.friend }; }); },
    keys: keys
  };
})();
