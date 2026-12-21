'use strict';

/* Raycaster: zeichnet den Zustand aus logic.js in ein Canvas. Verändert die Logik nicht.
   Schnittstelle für alle Renderer: create(canvas, G) liefert { load(parsed), tick(dt), render(), project(x, y, h) }. */
var Render2D = (function () {
  const W = 320, H = 180, TS = 32;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const pack = (r, g, b) => (255 << 24) | (c255(b) << 16) | (c255(g) << 8) | c255(r);

  function create(canvas, G) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const buf = new Uint32Array(img.data.buffer);
  const zBuf = new Float32Array(W);

  /* ---------- Themen und Texturen ---------- */

  const THEME_DEFS = {
    keller: { style: 'keller', fog: [12, 16, 40], wall: [118, 128, 160], floor: [96, 100, 128], ceil: [46, 48, 74], amb: [0.42, 0.48, 0.9], ambient: 0.27 },
    bibliothek: { style: 'bibliothek', fog: [34, 16, 10], wall: [150, 116, 86], floor: [128, 90, 62], ceil: [64, 44, 34], amb: [0.9, 0.62, 0.48], ambient: 0.27 },
    spiegelsaal: { style: 'spiegelsaal', fog: [16, 26, 56], wall: [140, 172, 204], floor: [150, 166, 196], ceil: [52, 62, 90], amb: [0.5, 0.78, 1.0], ambient: 0.3 },
    schlossgarten: { style: 'schlossgarten', fog: [14, 24, 50], wall: [66, 122, 66], floor: [74, 116, 66], ceil: [20, 30, 70], amb: [0.6, 0.78, 1.0], ambient: 0.36, sky: true },
    kueche: { style: 'kueche', fog: [36, 20, 12], wall: [206, 176, 132], floor: [168, 92, 62], ceil: [92, 66, 46], amb: [1.0, 0.76, 0.54], ambient: 0.3 },
    kristallhoehle: { style: 'kristallhoehle', fog: [14, 12, 40], wall: [98, 88, 136], floor: [78, 72, 112], ceil: [44, 38, 72], amb: [0.5, 0.62, 1.0], ambient: 0.3 }
  };
  const EMIT = [255, 200, 90];
  let LAMP_COL = [1.2, 0.95, 0.65], lampGlow = [255, 205, 110];

  let theme = THEME_DEFS.keller;
  let feastK = 1;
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

  /* Lichttor: helle Stäbe in einem Steinbogen */
  function makeLightGate(stone) {
    const t = Uint32Array.from(stone);
    for (let y = 3; y < TS; y++) for (let x = 4; x < 28; x++) {
      if (y < 10 && (x - 15.5) * (x - 15.5) + (y - 10) * (y - 10) > 144) continue;
      t[y * TS + x] = x % 4 < 2 || y === 13 || y === 22 ? pack(190, 230, 255) : pack(34, 48, 96);
    }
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

  /* Schlossgarten */
  function gartenWalls(base) {
    const hedge = tile(function (x, y) {
      const leaf = hsh((x + (y >> 1)) >> 1, y >> 1, 21), n = (hsh(x, y, 22) - 0.5) * 22;
      const k = (leaf < 0.2 ? 0.5 : 0.75 + leaf * 0.45) * (y < 3 ? 1.25 : 1.05 - y / TS * 0.3);
      return [base[0] * k + n * 0.6, base[1] * k + n, base[2] * k + n * 0.6];
    });
    const roses = edit(hedge, function (x, y, c) {
      for (const p of [[6, 8], [20, 5], [13, 16], [26, 19], [4, 23], [18, 26]]) {
        const d = Math.hypot(x - p[0], y - p[1]);
        if (d < 1) return [255, 214, 120];
        if (d < 2.6) return p[0] % 4 ? [226, 112, 150] : [236, 226, 240];
      }
      return c;
    });
    return [{ t: hedge, w: 68 }, { t: roses, w: 100 }];
  }
  function gartenFloor(base) {
    return tile(function (x, y) {
      const k = 0.75 + hsh(x, y >> 1, 24) * 0.4, f = hsh(x, y, 25);
      if (f > 0.992) return [236, 226, 190];
      return [base[0] * k, base[1] * k, base[2] * k];
    });
  }

  /* Schlossküche */
  function kuechenWalls(base) {
    const wood = [120, 78, 46];
    const plain = tile(function (x, y) {
      const n = (hsh(x, y, 31) - 0.5) * 10;
      if (y === 16 || y === 17) return scl(wood, y === 16 ? 1.2 : 0.85);
      if (y < 16) return [base[0] + n, base[1] + n, base[2] + n];
      /* Weisse Kacheln mit blauem Muster */
      const tx = x % 8, ty = (y - 18) % 7, id = hsh(x >> 3, y - 18 < 7 ? 0 : 1, 32);
      if (tx === 0 || ty === 6) return [150, 156, 168];
      const d = Math.abs(tx - 4) + Math.abs(ty - 2.5);
      if (d < 1.6 || (id > 0.5 && d > 4.4)) return [74, 112, 178];
      return [222 + n, 226 + n, 232 + n];
    });
    const pans = edit(plain, function (x, y, c) {
      if (y === 2 && x > 2 && x < 29) return [70, 72, 84];
      for (const p of [[7, 10, 4], [16, 11, 3], [24, 9, 4]]) {
        const d = Math.hypot(x - p[0], y - p[1]);
        if (d <= p[2]) return d < p[2] - 1.4 ? [232, 150, 86] : [176, 96, 48];
        if (x === p[0] && y > 2 && y < p[1]) return [104, 62, 38];
      }
      return c;
    });
    const herbs = edit(plain, function (x, y, c) {
      for (const p of [8, 16, 24]) {
        if (x === p && y < 5) return [150, 120, 80];
        const w = 1 + (y - 4) * 0.4;
        if (y >= 4 && y < 12 && Math.abs(x - p) <= w) return p === 16 ? [236, 226, 206] : scl([104, 158, 78], 0.7 + hsh(x, y, 33) * 0.5);
      }
      return c;
    });
    const oven = edit(plain, function (x, y, c) {
      if (x < 4 || x >= 28 || y < 5) return c;
      const in0 = x >= 9 && x < 23 && y >= 15 && (y > 19 || Math.hypot(x - 15.5, y - 20) < 7);
      if (!in0) return ((y - 5) % 5 === 0 || (x + ((y - 5) / 5 | 0) * 4) % 8 === 0) ? [96, 62, 52] : scl([176, 92, 66], 0.85 + hsh(x >> 3, y / 5 | 0, 34) * 0.3);
      const fire = 30 - Math.abs(x - 15.5) * 1.1 - (x % 3) * 1.5;
      return y > 44 - fire ? (y > 48 - fire ? [255, 226, 130] : [255, 146, 50]) : [46, 24, 22];
    });
    return [{ t: plain, w: 52 }, { t: pans, w: 70 }, { t: herbs, w: 86 }, { t: oven, w: 100 }];
  }
  function kuechenFloor(base) {
    return tile(function (x, y) {
      const n = (hsh(x, y, 35) - 0.5) * 10;
      if (x % 16 === 0 || y % 16 === 0) return scl(base, 0.5);
      const k = 0.85 + hsh(x >> 4, y >> 4, 36) * 0.3;
      return [base[0] * k + n, base[1] * k + n, base[2] * k + n];
    });
  }
  /* Vorratsregal: Gläser, Krüge und Brote statt Bücher */
  function makePantry(seed) {
    const r = rng(seed), cols = [[206, 70, 60], [226, 160, 60], [112, 160, 84], [176, 106, 160], [222, 206, 170]];
    const t = tile(function (x, y) { const n = (r() - 0.5) * 12; return [124 + n, 82 + n, 50 + n]; });
    [[2, 10], [12, 21], [23, 30]].forEach(function (c, row) {
      for (let y = c[0]; y < c[1]; y++) for (let x = 2; x < TS - 2; x++) t[y * TS + x] = pack(44, 30, 22);
      for (let i = 0; i < 4; i++) {
        const x0 = 3 + i * 7, top = c[1] - 6 + (r() < 0.4 ? 1 : 0), col = cols[(r() * cols.length) | 0], bread = (i + row) % 5 === 4;
        for (let y = top; y < c[1]; y++) for (let x = x0; x < x0 + 5; x++) {
          const k = x === x0 ? 1.25 : x === x0 + 4 ? 0.7 : 1, p = bread ? [204, 138, 70] : y === top ? [226, 220, 206] : col;
          if (bread && y < top + 2) continue;
          t[y * TS + x] = pack(p[0] * k, p[1] * k, p[2] * k);
        }
      }
    });
    return t;
  }

  /* Kristallhöhle */
  const GEMS = [[96, 226, 240], [196, 130, 255], [255, 128, 200]];
  function rockPx(x, y, base, s) {
    const a = hsh(((x + (y >> 2)) & 31) >> 2, y >> 2, s), b = hsh(x >> 1, y >> 1, s + 1), n = (hsh(x, y, s + 2) - 0.5) * 12;
    const k = 0.68 + a * 0.4 + b * 0.14;
    return [base[0] * k + n, base[1] * k + n, base[2] * k + n];
  }
  function hoehlenWalls(base) {
    const rock = tile((x, y) => rockPx(x, y, base, 41));
    /* Kristalle wachsen schräg aus dem Fels: Fuss x, y, Neigung, Breite, Länge */
    const grown = (list, gem) => edit(rock, function (x, y, c) {
      for (const p of list) {
        const up = p[1] - y, off = x - p[0] - up * p[2];
        if (up < 0 || up > p[4]) continue;
        const w = Math.min(p[3], (p[4] - up) * 0.7);
        if (Math.abs(off) <= w) return off < -w * 0.3 ? mixc(gem, [255, 255, 255], 0.55) : off > w * 0.4 ? scl(gem, 0.62) : gem;
      }
      return c;
    });
    return [{ t: rock, w: 58 },
      { t: grown([[16, 31, 0, 3.5, 19], [10, 31, -0.35, 2.5, 12], [22, 31, 0.4, 2.5, 13]], GEMS[0]), w: 74, shim: true },
      { t: grown([[9, 24, -0.2, 2.5, 13], [14, 25, 0.25, 2.5, 16], [25, 31, 0.1, 2, 9]], GEMS[1]), w: 88, shim: true },
      { t: grown([[20, 22, 0.3, 2.5, 12], [15, 23, -0.15, 2.5, 15], [5, 31, -0.1, 2, 10]], GEMS[2]), w: 100, shim: true }];
  }
  function hoehlenFloor(base) {
    return tile(function (x, y) {
      const f = hsh(x, y, 47);
      return f > 0.994 ? GEMS[(x + y) % 3] : rockPx(x, y, base, 44);
    });
  }

  /* Nachthimmel als Rundbild: Spalte = Blickrichtung, Zeile = Höhe im Bild */
  const SKY_W = 1600, SKY_H = H / 2;
  let sky = null;
  function makeSky() {
    const t = new Uint32Array(SKY_W * SKY_H);
    for (let y = 0; y < SKY_H; y++) for (let x = 0; x < SKY_W; x++) {
      const k = y / SKY_H, star = hsh(x, y, 26), d = Math.hypot(x - 130, y - 26);
      let c = [12 + 26 * k, 18 + 38 * k, 48 + 56 * k];
      if (star > 0.9965) c = star > 0.999 ? [255, 250, 220] : [150, 164, 210];
      if (d < 20) c = d < 11 ? [255, 246, 208] : mixc([120, 130, 160], c, (d - 11) / 9);
      t[y * SKY_W + x] = pack(c[0], c[1], c[2]);
    }
    return t;
  }

  function buildTextures(th) {
    let walls, floor, ceil;
    if (th.style === 'bibliothek') { walls = bibWalls(th.wall); floor = bibFloor(th.floor); ceil = bibCeil(th.ceil); }
    else if (th.style === 'spiegelsaal') { walls = spiegelWalls(th.wall); floor = spiegelFloor(); ceil = spiegelCeil(th.ceil); }
    else if (th.style === 'schlossgarten') { walls = gartenWalls(th.wall); floor = gartenFloor(th.floor); ceil = floor; sky = sky || makeSky(); }
    else if (th.style === 'kueche') { walls = kuechenWalls(th.wall); floor = kuechenFloor(th.floor); ceil = bibCeil(th.ceil); }
    else if (th.style === 'kristallhoehle') { walls = hoehlenWalls(th.wall); floor = hoehlenFloor(th.floor); ceil = hoehlenFloor(th.ceil); }
    else { walls = kellerWalls(th.wall); floor = kellerFloor(th.floor); ceil = kellerCeil(th.ceil); }
    tex = { walls: walls, '#': walls[0].t, B: th.style === 'kueche' ? makePantry(5) : makeShelf(5), secret: makeSecret(walls[0].t), D: makeDoor(), X: makeLightGate(walls[0].t), E: makeExit(walls[0].t), floor: floor, ceil: ceil };
    ambK = th.ambient;
    ambC = th.amb;
    fogC = th.fog || [12, 16, 40];
  }

  /* Wandstein mit Stern: das Zeichen für den Geheimstein. */
  const STAR = pack(225, 160, 50);
  function makeSecret(stone) {
    const t = new Uint32Array(stone);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const dx = x - 15.5, dy = y - 15.5, d = Math.hypot(dx, dy);
      const edge = 6.5 + 3.5 * Math.cos(5 * Math.atan2(dx, -dy));
      if (d < edge) t[y * TS + x] = STAR;
      else if (d < edge + 2) t[y * TS + x] = pack(40, 36, 60);
    }
    return t;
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

  /* Kopfschmuck von hinten, über die Mütze gemalt */
  function paintHat(g, hat) {
    if (hat === 'krone') {
      rect(g, '#f5c542', 6, 4, 13, 2);
      [['#ff8a98', 6], ['#8ac8ff', 9], ['#c79aff', 12], ['#8af0a0', 15], ['#ffe08a', 18]].forEach((o, i) => rect(g, o[0], o[1], i % 2 ? 0 : 1, i === 4 ? 1 : 2, i % 2 ? 4 : 3));
    } else if (hat === 'kranz') {
      rect(g, '#3f8a42', 5, 5, 15, 3);
      ['#ff8ac0', '#ffffff', '#ffd36b', '#8ac8ff'].forEach((c, i) => { rect(g, c, 5 + i * 4, 5 + (i % 2), 3, 2); rect(g, '#fff2a8', 6 + i * 4, 5 + (i % 2), 1, 1); });
    } else if (hat === 'schleife') {
      blob(g, '#b9a5ff', 13, 3, 2); blob(g, '#b9a5ff', 20, 3, 2); rect(g, '#8ce1eb', 13, 3, 1, 1); rect(g, '#8ce1eb', 20, 3, 1, 1);
      rect(g, '#7a5ad0', 16, 2, 2, 4);
    }
  }
  /* Fundstücke: zwei Bilder pro Stück (Blume: Knospe und Blüte, Falter: Flügelschlag) */
  function findSprites(f) {
    const a = rgb(f.rgb), hi = rgb(mix(f.rgb, [255, 255, 255], 0.6)), lo = rgb(mix(f.rgb, [30, 20, 70], 0.45));
    if (f.kind === 'falter') return ANIMALS.schmetterling.art.map((rows) => mkSprite(rows[0].length, rows.length, (g) => pat(g, rows, { a: a, b: hi, k: '#8a7ab0' }, 0, 0)));
    if (f.kind === 'kristall') {
      const s = mkSprite(13, 14, (g) => pat(g, ['......h......', '.....hha.....', '.....haa.....', '....hhaao....', '....hhaao....', '....hhaao..h.', '.h..hhaao.ha.', 'hha.hhaao.hao', 'hao.hhaao.hao', 'haoohhaaoohao', 'haoohhaaoohao', '.aoohhaaooao.', '..oohhaaooo..', '....ooooo....'], { h: hi, a: a, o: lo }, 0, 0));
      return [s, s];
    }
    const pot = ['...ggsgg...', '.....s.....', '..ppppppp..', '..pqqqqqp..', '...ppppp...', '...ppppp...'], col = { a: a, h: hi, y: '#ffe27a', s: '#4c9a48', g: '#6fc05c', p: '#a8582c', q: '#c87a44' };
    return [['...........', '...........', '...........', '....gag....', '....gag....', '.....s.....', '.....s.....'], ['...aa.aa...', '..ahaaaha..', '..aayyyaa..', '.ahayyyaha.', '..aayyyaa..', '..ahaaaha..', '...aasaa...']]
      .map((top) => mkSprite(11, 13, (g) => { pat(g, top, col, 0, 0); pat(g, pot, col, 0, 7); }));
  }

  function heroSprite(frame, hat) {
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
      paintHat(g, hat);
      rect(g, '#1d9e75', 19, 15, 4, 3);
      rect(g, '#e8b894', 21, 17, 2, 2);
    });
  }

  /* frame 2: schläft */
  function funkiSprite(frame) {
    return mkSprite(14, 14, function (g) {
      const w = frame === 1 ? 0 : 1;
      rect(g, 'rgba(200,230,255,0.9)', 5, 1 + w, 2, 3);
      rect(g, 'rgba(200,230,255,0.9)', 8, 1 + w, 2, 3);
      blob(g, '#f5c542', 8, 8, 3);
      blob(g, '#fff6b0', 4, 9, 2);
      if (frame === 2) { rect(g, '#222222', 9, 7, 2, 1); return; }
      rect(g, '#ffffff', 9, 6, 2, 2);
      rect(g, '#222222', 10, 7, 1, 1);
    });
  }

  /* Tiere von der Seite, Blick nach rechts. legs: Spalten der Beine, bei zwei Bildern flattern die Flügel. */
  const ANIMALS = {
    eichhoernchen: { size: 0.22, legs: [6, 9], leg: '#8a4420', col: { r: '#b8602c', c: '#f4dcc0', k: '#1a1a30' }, art: [['.rr.......r.r.', 'rrrr.....rrrr.', 'rrrr.....rrkrr', 'rr.r..rrrrrrr.', 'rr..rrrrrrc...', '.rr.rrrrrcc...', '..rrrrrrrc....']] },
    igel: { size: 0.17, legs: [3, 8], leg: '#c89468', col: { s: '#c8b090', b: '#6e5238', t: '#e4bc90', k: '#1a1a30' }, art: [['...s.s.s.....', '..sbsbsbs....', '.sbbsbbsbbt..', 'sbbsbbsbttkt.', 'bbbbbbbbttttk', '.bbbbbbbttt..']],
      ball: ['....s.s.s....', '..sbsbsbsb...', '.sbbsbbsbbs..', '.bsbbsbbsbb..', '.bbbsbbsbbb..', '..bbbbbbbb...'] },
    ente: { size: 0.26, legs: [4, 6], leg: '#e88a20', col: { g: '#2f8a58', k: '#1a1a30', o: '#f0a030', w: '#ffffff', b: '#a88860', d: '#7c6244' }, art: [['........ggg..', '.......ggkgoo', '........ggg..', 'b.......ww...', 'bbbbbbbbbb...', '.bbbdddbbb...', '.bbbbbbbb....', '..bbbbbb.....']] },
    gans: { size: 0.38, legs: [4, 7], leg: '#e88a20', col: { w: '#f4f4fa', k: '#1a1a30', o: '#f0902a', l: '#c4c8dc' }, art: [['.........www..', '.........wkwoo', '.........ww...', '.........ww...', '.........ww...', 'ww......www...', 'wwwwwwwwwww...', '.wwwlllwwww...', '.wwwwwwwww....', '..wwwwwww.....']] },
    vogel: { size: 0.15, legs: [4], leg: '#8a6a40', col: { b: '#8a6a50', k: '#1a1a30', o: '#f0b040', r: '#e86a3a' }, art: [['....bbb..', '...bbkboo', 'b.bbbrr..', 'bbbbbrr..', '..bbbr...']] },
    taube: { size: 0.22, legs: [5, 7], leg: '#e07878', col: { g: '#a4acc4', k: '#1a1a30', o: '#f0d0a0', p: '#7c9a8c', l: '#70789a' }, art: [['.......ggg..', '.......gkgo.', '.......pgg..', 'g....gggg...', 'ggggllggg...', '..gglllgg...', '...ggggg....']] },
    maus: { size: 0.14, legs: [4, 8], leg: '#e8a0a8', col: { g: '#a8a4b4', p: '#f0a8b4', k: '#1a1a30' }, art: [['.......gp.g..', '......ggggg..', '...ggggggkgp.', 'p.ggggggggg..', '.pgggggggg...']] },
    hamster: { size: 0.16, legs: [3, 8], leg: '#e8a0a8', col: { o: '#e0a050', w: '#fff0d8', k: '#1a1a30', p: '#f0a8b4' }, art: [['.......o.o..', '..ooooooooo.', '.ooooooookop', 'oooooooowww.', 'ooowwwwwww..', '.owwwwwww...']] },
    katze: { size: 0.36, legs: [3, 5, 9, 11], leg: '#3c3850', col: { b: '#4c4864', y: '#ffe060', p: '#f0a8b4', w: '#f4f0f8' }, art: [['b..........b.b', 'b..........bbb', 'bb........bbyb', '.b........bbbp', '.bbbbbbbbbbww.', '..bbbbbbbbbw..', '..bbbbbbbbb...']] },
    schmetterling: { size: 0.17, col: { a: '#ff9a4a', b: '#ffe08a', k: '#2a2040' }, art: [['aa.....aa', 'abaa.aaba', '.abakaba.', '..aakaa..', '.abakaba.', '.aa...aa.'], ['..a...a..', '..aa.aa..', '..abkba..', '...aka...', '..abkba..', '...a.a...']] },
    fledermaus: { size: 0.2, col: { a: '#8a78b4', b: '#6a5a94', y: '#ffe060' }, art: [['b...........b', 'bb..a...a..bb', 'bbb.aaaaa.bbb', '.bbbayayabbb.', '..bbaaaaabb..', '....aaaaa....', '.....aaa.....'], ['....a...a....', '....aaaaa....', '..bbayayabb..', '.bbbaaaaabbb.', 'bbb.aaaaa.bbb', 'bb...aaa...bb', 'b...........b']] },
    spinne: { size: 0.38, col: { t: '#b0b8d0', a: '#7a6aa8', w: '#ffffff', k: '#1a1a30' }, art: [['.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.....t.....', '.a..aaa..a.', 'a.aaaaaaa.a', '..aawawaa..', 'a.aakakaa.a', '.a.aaaaa.a.', 'a...aaa...a']] }
  };
  /* Minka ist die Katze mit dem roten Halsband. Schläft sie, ist sie eine Kugel. */
  ANIMALS.minka = Object.assign({}, ANIMALS.katze, {
    col: Object.assign({ r: '#e8506a' }, ANIMALS.katze.col), art: [ANIMALS.katze.art[0].map((r, y) => (y === 4 ? '.bbbbbbbbbrrr.' : r))],
    ball: ['..............', '..............', '..............', '...bbbbbb.....', '..bbbbbbbbb.b.', '.bbbbbbbbbbbbb', '.bbbbbbbrbbbbp', '..wwbbbbbrbbw.', '...bbbbbbbbb..']
  });
  function animalSprites() {
    const out = {};
    Object.keys(ANIMALS).forEach(function (kind) {
      const A = ANIMALS[kind], arts = A.ball ? A.art.concat([A.ball]) : A.art;
      const make = (rows, frame, flip, legs) => mkSprite(rows[0].length, rows.length + (A.legs ? 2 : 0), function (g, w) {
        if (flip) { g.translate(w, 0); g.scale(-1, 1); }
        pat(g, rows, A.col, 0, 0);
        if (legs) A.legs.forEach((x, i) => rect(g, A.leg, x + ((i + frame) % 2 ? 1 : 0), rows.length, 1, (i + frame) % 2 ? 1 : 2));
      });
      /* [Bild][nach links?], das letzte Bild des Igels ist die Kugel */
      const frames = A.legs ? [[A.art[0], 0], [A.art[0], 1]] : arts.map((a, i) => [a, i]);
      out[kind] = frames.map((f) => [false, true].map((flip) => make(f[0], f[1], flip, !!A.legs)));
      if (A.ball) out[kind].push([false, true].map((flip) => make(A.ball, 0, flip, false)));
    });
    return out;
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
    SPR.hero = {};
    [''].concat(GameLogic.HATS.map((h) => h.id)).forEach((h) => { SPR.hero[h] = [heroSprite(0, h), heroSprite(1, h)]; });
    SPR.funki = [funkiSprite(0), funkiSprite(1), funkiSprite(2)];
    SPR.zzz = mkSprite(5, 5, (g) => pat(g, ['#####', '...#.', '..#..', '.#...', '#####'], { '#': '#e8f0ff' }, 0, 0));
    SPR.heart = mkSprite(9, 8, (g) => pat(g, ['.##...##.', '#w#######', '#w#######', '#########', '.#######.', '..#####..', '...###...', '....#....'], { '#': '#ff5a7a', w: '#ffd0da' }, 0, 0));
    SPR.oh = mkSprite(5, 7, (g) => pat(g, ['.##..', '.##..', '.##..', '.##..', '.....', '.##..', '.##..'], { '#': '#ffe27a' }, 0, 0));
    SPR.ghost = { 1: [], 2: [], 3: [] };
    SPR.ghostB = { 1: [], 2: [], 3: [] };
    for (let t = 1; t <= 3; t++) for (let k = 0; k <= 5; k++) { SPR.ghost[t].push(ghostSprite(t, k, false)); SPR.ghostB[t].push(ghostSprite(t, k, true)); }
    SPR.animals = animalSprites();
    /* Lichträtsel: alles steht auf einem Sockel. */
    const base = (g, w, y) => { rect(g, '#6a6f90', (w >> 1) - 4, y, 8, 3); rect(g, '#50557a', (w >> 1) - 5, y + 3, 10, 5); };
    SPR.mirror = mkSprite(14, 24, function (g) { base(g, 14, 16); g.fillStyle = '#f5c542'; g.beginPath(); g.ellipse(7, 8, 6.5, 8, 0, 0, 7); g.fill(); g.fillStyle = '#bfe4ff'; g.beginPath(); g.ellipse(7, 8, 4.5, 6, 0, 0, 7); g.fill(); rect(g, '#ffffff', 5, 5, 1, 4); });
    SPR.moon = mkSprite(14, 22, function (g) { base(g, 14, 14); rect(g, '#f5c542', 4, 12, 6, 2); blob(g, '#dbe8ff', 7, 6, 5); rect(g, '#ffffff', 5, 3, 2, 2); });
    const gem = (a, b, h) => mkSprite(14, 8 + h, function (g) { base(g, 14, h); const half = h / 2, w = Math.min(5, 1 + h / 4); for (let y = 0; y < h; y++) { const r = Math.max(1, Math.round(w * (1 - Math.abs(y - half) / half))); rect(g, a, 7 - r, y, 2 * r, 1); rect(g, b, 7 - r, y, r, 1); } });
    SPR.crystal = gem('#ffe08a', '#fff4c8', 18); SPR.chimes = [gem('#6fc8e8', '#b8f0ff', 7), gem('#a070e0', '#d8b8ff', 12), gem('#e070b0', '#ffc0e0', 18)];
    SPR.fence = mkSprite(6, 17, function (g) { rect(g, '#c9973a', 0, 4, 6, 2); rect(g, '#c9973a', 0, 12, 6, 2); rect(g, '#f5c542', 2, 1, 2, 16); rect(g, '#ffe27a', 1, 1, 4, 2); });
    SPR.dot = mkSprite(3, 3, (g) => rect(g, '#f4fbff', 0, 0, 3, 3)); SPR.gold = mkSprite(3, 3, (g) => rect(g, '#ffcf4a', 0, 0, 3, 3));
    SPR.finds = {};
    GameLogic.FINDS.forEach((f) => { SPR.finds[f.name] = findSprites(f); });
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
    const trunk = ['bbbbbbbbbbbbbbbbbb', 'bwwgwwwwwwwwwwgwwb', 'bwwgwwwggggwwwgwwb', 'bggggggggkggggggggb', 'bwwgwwwggggwwwgwwb', 'bwwgwwwwwwwwwwgwwb', 'bwwgwwwwwwwwwwgwwb', 'bbbbbbbbbbbbbbbbbb'], lid = ['..bbbbbbbbbbbbbb..', '.bwwgwwwwwwwwgwwb.', 'bwwwgwwwwwwwwgwwwb', 'bwwwgwwwwwwwwgwwwb'];
    const chestCol = { b: '#5a3218', w: '#a8642c', g: '#f5c542', k: '#2a1a10', y: '#fff2a8', r: '#ff8ac0', c: '#8ad0ff' };
    SPR.chest = [
      mkSprite(18, 12, (g) => { pat(g, lid, chestCol, 0, 0); pat(g, trunk, chestCol, 0, 4); }),
      mkSprite(18, 16, (g) => { pat(g, lid, chestCol, 0, 0); pat(g, ['bkkkkkkkkkkkkkkkkb', 'bkkykkkrkkkykkckkb', 'bkyyykrrrkyyykccykb', 'byyyyyyyyyyyyyyyyb'], chestCol, 0, 4); pat(g, trunk, chestCol, 0, 8); }),
      mkSprite(18, 16, (g) => { pat(g, lid, chestCol, 0, 0); for (let y = 4; y < 8; y++) pat(g, ['bkkkkkkkkkkkkkkkkb'], chestCol, 0, y); pat(g, trunk, chestCol, 0, 8); })
    ];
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

  /* ---------- Zustand aus der Logik ---------- */

  let map = [], MW = 0, MH = 0;
  let px = 0, py = 0, ang = 0, dirX = 1, dirY = 0, planeX = 0, planeY = 0.66, camBack = 0;
  let keyCount = 0, items = [], ghosts = [], showExit = false, time = 0, walkPhase = 0, moving = false;
  let funki = { x: 0, y: 0 }, lamp = null, lampR = 0, lampR2 = 0, cosHalf = 0, lampI = 1, lightLvl = 0, secret = null;
  let dust = [];
  const isSolid = G.isSolid;

  function sync() {
    G.refresh();
    map = G.map; MW = G.MW; MH = G.MH;
    px = G.px; py = G.py; ang = G.ang; dirX = G.dirX; dirY = G.dirY; camBack = G.camBack;
    planeX = -dirY * 0.66; planeY = dirX * 0.66;
    keyCount = G.keyCount; items = G.items; ghosts = G.ghosts; showExit = G.showExit;
    time = G.time; walkPhase = G.walkPhase; moving = G.moving; funki = G.funki;
    feastK = G.feast ? 0.6 + 2 * G.feast.light : 1;
    const tint = G.tint, warm = tint.id === 'warm';
    LAMP_COL = warm ? [1.2, 0.95, 0.65] : tint.rgb.map((v) => v / 215);
    lampGlow = warm ? [255, 205, 110] : tint.rgb;
    lamp = G.lamp; lampR = lamp.r; lampR2 = lampR * lampR; cosHalf = G.cosHalf; lampI = G.lampI; lightLvl = G.lightLvl; secret = G.secret;
  }

  /* ---------- Licht ---------- */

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
    const a = ambK * feastK / (1 + dist * dist * 0.025);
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
        if (!theme.sky) buf[yc * W + x] = shadePx(ceilT[v * TS + u], L * 0.6, rowDist, 0);
        fx += stx; fy += sty;
      }
    }
    if (theme.sky) for (let x = 0; x < W; x++) {
      const a = (ang + Math.atan((2 * x / W - 1) * 0.66)) / (2 * Math.PI);
      const u = Math.floor((a - Math.floor(a)) * SKY_W) % SKY_W;
      for (let y = 0; y < SKY_H; y++) buf[y * W + x] = sky[y * SKY_W + u];
    }
    for (let x = 0; x < W; x++) {
      const cam = 2 * x / W - 1, rdx = dirX + planeX * cam, rdy = dirY + planeY * cam;
      let mx = Math.floor(cx), my = Math.floor(cy);
      const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
      let stepX, stepY, sdx, sdy;
      if (rdx < 0) { stepX = -1; sdx = (cx - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - cx) * ddx; }
      if (rdy < 0) { stepY = -1; sdy = (cy - my) * ddy; } else { stepY = 1; sdy = (my + 1 - cy) * ddy; }
      let side = 0, hit = false, ch = '#', guard = 0, slab = null;
      while (!hit && guard++ < 90) {
        if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
        if (mx < 0 || my < 0 || mx >= MW || my >= MH) { hit = true; ch = '#'; }
        else {
          const c = map[my][mx];
          if (c === '#' || c === 'B' || c === 'D' || c === 'E' || c === 'X') { hit = true; ch = c; }
          else if (c === '%') {
            /* Geheimwand: schiebt sich zur Seite, durch den offenen Teil sieht man hindurch. */
            const p = side === 0 ? sdx - ddx : sdy - ddy, w = side === 0 ? cy + p * rdy : cx + p * rdx;
            const s = G.slabAt(mx, my);
            if (w - Math.floor(w) >= s.open) { hit = true; slab = s; ch = s.look; }
          }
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
      if (slab) wx -= slab.open;
      let tx = Math.floor(wx * TS);
      if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) tx = TS - 1 - tx;
      /* Kichert dahinter ein Geist, wackeln die Bücher. */
      const shake = ch === 'B' && ghosts.some((g) => g.giggle > 0 && g.shelf && g.shelf[0] === mx && g.shelf[1] === my);
      if (shake) tx = Math.max(0, Math.min(TS - 1, tx + Math.round(Math.sin(time * 38) * 1.5)));
      const L = lightAt(cx + rdx * perp, cy + rdy * perp) * (side ? 0.85 : 1);
      let T = tex[ch], wv = null;
      if (ch === '#') { wv = wallVar(mx, my); T = wv.t; }
      const isSecret = secret && mx === secret.x && my === secret.y;
      if (isSecret) { T = tex.secret; wv = null; }
      let eK = 0;
      if (wv && wv.shim) eK = 0.1 + 0.09 * Math.sin(time * 1.7 + wx * 5 + mx * 1.3 + my);
      else if (ch === 'D') eK = (keyCount > 0 ? 0.5 : 0.22) * (0.75 + 0.25 * Math.sin(time * 3));
      else if (ch === 'E') eK = (showExit ? 1.1 : 0.7) * (0.8 + 0.2 * Math.sin(time * 2.4));
      else if (ch === 'X') eK = 0.12 + 0.06 * Math.sin(time * 3);
      if (slab && !slab.gap && (tx === 0 || tx === TS - 1)) eK = 0.22 + 0.14 * Math.sin(time * 2.5);
      const stepT = TS / lineH;
      let tp = (ds - H / 2 + lineH / 2) * stepT;
      for (let y = ds; y <= de; y++) {
        const ty = Math.floor(tp) & (TS - 1);
        tp += stepT;
        let texel = T[ty * TS + tx];
        /* Spalt: dunkles Loch am Boden mit hellem Rand */
        if (slab && slab.gap) { const hx = (tx - 15.5) / 5.5, hy = (TS - ty) / 10, e = hx * hx + hy * hy; if (e < 1) texel = 0xFF0C0A08; else if (e < 1.5) texel = 0xFF90D060; }
        /* Beim Geheimstein glimmt nur der Stern, nicht die ganze Wand. */
        if (isSecret) eK = (texel | 0) === STAR ? 0.2 + 0.12 * Math.sin(time * 5) + secret.prog * 0.6 : 0;
        buf[y * W + x] = shadePx(texel, L, perp, eK);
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
      const unit = H / s.ty;
      /* side: im Bild nach rechts verschoben */
      const sx = (W / 2) * (1 + s.tx / s.ty) + (s.side || 0) * unit;
      const hh = unit * s.scale, ww = hh * (s.spr.w / s.spr.h) * (s.wide || 1);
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
    addGlow(ox + spr.w * sc / 2, oy + 24, 70, lampGlow, 0.55 * lampI, 0);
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
    sync();
    const cx = px - dirX * camBack, cy = py - dirY * camBack;
    renderWorld(cx, cy);

    const list = [];
    items.forEach(function (it, i) {
      if (it.type === 'T') {
        /* Kurz nach dem Öffnen ist der Schatz herausgenommen. */
        const empty = it.taken && time - it.opened > 2.4;
        list.push({ x: it.x, y: it.y, spr: SPR.chest[empty ? 2 : it.taken ? 1 : 0], scale: it.taken ? 0.42 : 0.32, emit: 0.2, glow: [255, 210, 90], glowR: 1.2, glowI: empty ? 0 : it.taken ? 0.6 : 0.2, shadow: 0.8 });
        return;
      }
      if (it.type === 'L') {
        const k = it.prog;
        list.push({ x: it.x, y: it.y, spr: SPR.finds[it.find.name][k > 0.6 ? 1 : 0], scale: 0.36 + 0.1 * k, emit: 0.2 + 0.5 * k, glow: it.find.rgb, glowR: 1.2, glowI: 0.15 + 0.6 * k, shadow: 0.6 });
        return;
      }
      if (it.taken) return;
      if (it.type === 'F') {
        list.push({ x: it.x + 0.12 * Math.sin(time * 1.7 + it.seed), y: it.y + 0.12 * Math.cos(time * 2.1 + it.seed), spr: SPR.finds[it.find.name][Math.floor(time * 7 + it.seed) % 2], scale: 0.17, lift: 0.5 + 0.06 * Math.sin(time * 3 + it.seed), emit: 0.8, glow: it.find.rgb, glowR: 2, glowI: 0.6, shadow: 0.6 });
        return;
      }
      if (it.type === 'M') {
        list.push({ x: it.x, y: it.y, spr: SPR.finds[it.find.name][0], scale: 0.3, lift: 0.1 + 0.03 * Math.sin(time * 2 + it.seed), emit: 0.5, glow: it.find.rgb, glowR: 1.4, glowI: 0.55 + 0.2 * Math.sin(time * 3 + it.seed), shadow: 0.7 });
        return;
      }
      const sprite = it.type === 'K' ? SPR.key : it.type === 'O' ? SPR.oil : SPR.star;
      const col = it.type === 'K' ? [255, 210, 80] : it.type === 'O' ? [255, 150, 40] : [255, 235, 120];
      list.push({
        x: it.x, y: it.y, spr: sprite, scale: it.type === 'O' ? 0.3 : 0.26,
        lift: 0.14 + 0.05 * Math.sin(time * 3 + it.seed), emit: 0.55, glow: col, glowR: 1.5,
        glowI: 0.55 + 0.2 * Math.sin(time * 4 + it.seed), shadow: 0.7, seed: it.seed
      });
    });
    G.fences.forEach(function (f) {
      for (let i = -3; i <= 3; i++) list.push({ x: f.x + 0.5 + (f.alongY ? 0 : i * 0.143), y: f.y + 0.5 + (f.alongY ? i * 0.143 : 0), spr: SPR.fence, scale: 0.42, emit: 0.15 });
    });
    if (G.light) {
      const L = G.light, put = (o, spr, scale, k, col) => list.push({ x: o.x + 0.5, y: o.y + 0.5, spr: spr, scale: scale, emit: 0.25 + 0.6 * k, glow: col, glowR: 1.1, glowI: 0.1 + 0.5 * k, shadow: 0.7 });
      const dot = (x, y, spr, size, lift) => list.push({ x: x, y: y, spr: spr, scale: size, lift: lift, emit: 1.2, minTy: 1.5 });
      if (L.lamp) put(L.lamp, SPR.moon, 0.62, L.lamp.prog, [170, 200, 255]);
      if (L.crystal) put(L.crystal, SPR.crystal, 0.8, L.crystal.prog, [255, 224, 138]);
      L.chimes.forEach(function (o, i) {
        const tip = L.hinted && !o.on && L.chimes.find((q) => !q.on) === o ? 0.45 + 0.35 * Math.sin(time * 6) : 0;
        put(o, SPR.chimes[i], [0.42, 0.56, 0.74][i], o.on ? 1 : Math.max(o.prog * 0.8, tip), [[140, 225, 255], [190, 140, 255], [255, 140, 205]][i]);
      });
      L.mirrors.forEach(function (m) {
        const d = LevelTools.TURN[m.dir];
        list.push({ x: m.x + 0.5, y: m.y + 0.5, spr: SPR.mirror, scale: 0.75, wide: Math.max(0.25, Math.abs(d[0] * dirX + d[1] * dirY)), emit: 0.3, glow: [170, 200, 255], glowR: 1, glowI: m.lit ? 0.6 : 0.1, shadow: 0.6 });
        /* Goldene Punkte zeigen, wohin der Strahl weitergeht. */
        for (let i = 0; i < 4; i++) dot(m.x + 0.5 + d[0] * (0.2 + i * 0.1), m.y + 0.5 + d[1] * (0.2 + i * 0.1), SPR.gold, 0.075 - i * 0.012, 0.78);
      });
      L.beams.forEach(function (b) {
        const n = Math.ceil(Math.hypot(b[2] - b[0], b[3] - b[1]) / 0.12);
        for (let i = 1; i < n; i++) dot(b[0] + (b[2] - b[0]) * i / n, b[1] + (b[3] - b[1]) * i / n, SPR.dot, 0.05, 0.48);
      });
    }
    ghosts.forEach(function (g) {
      let sprite, stage = Math.min(5, Math.floor(g.prog * 5.99));
      if (g.friend) stage = 5;
      if (g.hidden && !g.dazzled) sprite = SPR.eyes;
      else sprite = (g.dazzled || ((time * 0.6 + g.seed) % 4) < 0.1 ? SPR.ghostB : SPR.ghost)[g.type][stage];
      /* Neuer Freund: Er hüpft hoch und dreht sich, Sterne fliegen heraus. */
      const j = g.joy, up = j < 1 ? Math.sin(Math.PI * j) : 0;
      if (j < 1) for (let i = 0; i < 10; i++) {
        const a = i * 0.628 + 0.3, r = 0.75 * (1 - (1 - j) * (1 - j));
        list.push({ x: g.x, y: g.y, side: Math.cos(a) * r, spr: SPR.star, scale: 0.13 * (1 - j) + 0.02, lift: 0.4 + Math.sin(a) * r * 0.6, emit: 1, glow: GHOST_COL[g.type], glowR: 1.2, glowI: 0.5 * (1 - j) });
      }
      const col = mix([120, 130, 160], GHOST_COL[g.type], g.friend ? 1 : Math.min(1, g.prog * 1.2));
      list.push({
        x: g.x, y: g.y, spr: sprite, scale: (g.type === 2 ? 0.7 : g.type === 3 ? 0.55 : 0.75) * (1 + 0.15 * up),
        wide: j < 1 ? Math.max(0.15, Math.abs(Math.cos(4 * Math.PI * (1 - Math.pow(1 - j, 3))))) : 1,
        lift: 0.05 + 0.2 * up + (g.hopH || 0) + 0.04 * Math.sin(time * 2 + g.seed), emit: 0.35 + g.prog * 0.5,
        glow: col, glowR: 1.1, glowI: g.hidden ? (g.giggle > 0 ? 0.35 : 0.1) : 0.45 + g.prog * 0.5,
        shadow: g.hidden ? 0 : 0.6, wob: g.hidden ? 0 : g.hears ? 3 : (g.type === 2 ? 0.5 : 1.3), seed: g.seed
      });
    });
    G.animals.forEach(function (a) {
      const kind = a.main ? 'minka' : a.kind, A = ANIMALS[kind], frames = SPR.animals[kind], left = Math.cos(a.dir) * -dirY + Math.sin(a.dir) * dirX < 0;
      const step = !A.legs || a.moving ? Math.floor(a.phase / 2) % Math.min(2, frames.length) : 0, n = a.curl > 0.5 ? 2 : step;
      const air = a.h > 0.3, near = air ? clamp(Math.hypot(a.x - cx, a.y - cy) / 1.1, 0.2, 1) : 1;
      list.push({ x: a.x, y: a.y, spr: frames[n][left ? 1 : 0], scale: A.size * near, lift: a.h * 0.6, emit: 0.18, shadow: a.kind === 'spinne' ? 0 : 0.6 });
      if (a.main && a.heart > 0) list.push({ x: a.x, y: a.y, spr: SPR.heart, scale: 0.16, lift: 0.36 + 0.3 * (1 - a.heart), side: 0.04 * Math.sin(a.heart * 9), emit: 1 });
      if (a.main && a.bond === 'schlaeft') { const k = (time * 0.35) % 1; list.push({ x: a.x, y: a.y, spr: SPR.zzz, scale: 0.05 + 0.05 * k, lift: 0.25 + 0.25 * k, side: 0.1 * k, emit: 1 }); }
    });
    /* Nah an der Kamera kleiner, sonst verdeckt er das halbe Bild. */
    const mood = funki.mood, sits = mood === 'kopf' || mood === 'schlaeft', fs = clamp(Math.hypot(funki.x - cx, funki.y - cy) / 1.1, 0.2, 1);
    /* Auf dem Kopf ein Stück nach hinten zeichnen, damit ihn die Mütze nicht verdeckt. */
    const fx = funki.x - (sits ? dirX * 0.03 : 0), fy = funki.y - (sits ? dirY * 0.03 : 0), fl = funki.h - (sits ? 0.11 : 0.17);
    if (mood === 'schlaeft') for (let i = 0; i < 3; i++) {
      const k = (time * 0.35 + i / 3) % 1;
      list.push({ x: fx, y: fy, side: (0.08 + 0.16 * k) * fs, spr: SPR.zzz, scale: (0.05 + 0.05 * k) * fs, lift: fl + (0.2 + 0.3 * k) * fs, emit: 1 });
    }
    if (mood === 'schreck') list.push({ x: fx, y: fy, side: 0.12, spr: SPR.oh, scale: 0.16 * fs, lift: fl + 0.3 * fs, emit: 1 });
    list.push({
      x: fx, y: fy, spr: SPR.funki[mood === 'schlaeft' ? 2 : sits ? 0 : Math.sin(time * 22) > 0 ? 1 : 0], scale: 0.3 * fs,
      lift: fl + (sits ? 0.006 * Math.sin(time * 2) : 0.04 * Math.sin(time * 5)), side: mood === 'schreck' ? 0.03 * Math.sin(time * 50) : 0, emit: 1, glow: [255, 235, 140], glowR: 1.8, glowI: 0.6
    });
    if (camBack > 0.45) {
      list.push({
        x: px, y: py, spr: SPR.hero[G.hat || ''][moving && Math.sin(walkPhase) > 0 ? 1 : 0], scale: 0.6,
        lift: moving ? Math.abs(Math.sin(walkPhase)) * 0.015 : 0, emit: 0.1, shadow: 0.55
      });
      list.push({
        x: px - dirY * 0.2 + dirX * 0.05, y: py + dirX * 0.2 + dirY * 0.05, spr: SPR.lamp, scale: 0.16,
        lift: 0.26 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.015 : 0), emit: 1.2,
        glow: lampGlow, glowR: 3.4 * (1.05 + lightLvl * 0.25), glowI: 0.8 * lampI
      });
    }
    drawSprites(cx, cy, list);
    drawDust(cx, cy);
    if (camBack < 0.3) drawEgoLantern();
    ctx.putImageData(img, 0, 0);
  }

  /* Malt einen Geist für die Galerie in ein kleines Canvas. known: bunt und fröhlich, sonst grau. */
  function portrait(cv, type, known) {
    const s = SPR.ghost[type][known ? 5 : 0];
    cv.width = s.w; cv.height = s.h;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(s.d), s.w, s.h), 0, 0);
  }

  /* Fundstück für die Sammlung, unbekannte grau */
  function findPicture(cv, f, known) {
    const s = SPR.finds[f.name][f.kind === 'blume' && known ? 1 : 0], d = new Uint8ClampedArray(s.d), pad = 2;
    if (!known) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] + d[i + 1] + d[i + 2]) / 3;
    /* Gleiches Seitenverhältnis wie die Karte, damit nichts verzerrt. */
    const h = Math.max(s.h + pad, Math.ceil((s.w + pad) * 90 / 78)); cv.height = h; cv.width = Math.round(h * 78 / 90);
    cv.getContext('2d').putImageData(new ImageData(d, s.w, s.h), (cv.width - s.w) >> 1, (h - s.h) >> 1);
  }

  /* Tierfreund für die Sammlung, unbekannte als Schatten */
  function animalPicture(cv, kind, known) {
    const s = SPR.animals[kind][0][0], d = new Uint8ClampedArray(s.d), w = s.w + 2, h = Math.ceil(w * 90 / 78);
    if (!known) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 90;
    cv.width = w; cv.height = h;
    cv.getContext('2d').putImageData(new ImageData(d, s.w, s.h), 1, (h - s.h) >> 1);
  }

  /* Wo im Bild liegt ein Punkt der Karte? x, y von 0 bis 1, size: Bildanteil von 1 Feld Höhe. null = hinter der Kamera. */
  function project(x, y, h) {
    sync();
    const rx = x - px + dirX * camBack, ry = y - py + dirY * camBack, inv = 1 / (planeX * dirY - dirX * planeY);
    const tx = inv * (dirY * rx - dirX * ry), ty = inv * (-planeY * rx + planeX * ry);
    return ty < 0.2 ? null : { x: (1 + tx / ty) / 2, y: 0.5 + (0.5 - h) / ty, size: 1 / ty };
  }

  /* ---------- Staub ---------- */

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

  function tick(dt) {
    sync();
    for (const p of dust) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.life <= 0 || p.z < 0.02 || p.z > 0.98 || isSolid(Math.floor(p.x), Math.floor(p.y)) ||
        Math.hypot(p.x - px, p.y - py) > lampR) respawnDust(p);
    }
  }

  function load(parsed) {
    theme = THEME_DEFS[parsed.theme] || THEME_DEFS.keller;
    buildTextures(theme);
    dust = [];
    for (let i = 0; i < 70; i++) dust.push({ x: -99, y: -99, z: 0.5, vx: 0, vy: 0, vz: 0, life: 0 });
  }

  buildSprites();
  buildTextures(theme);
  return { load: load, tick: tick, render: render, project: project, portrait: portrait, findPicture: findPicture, animalPicture: animalPicture };
  }

  return { create: create };
})();
