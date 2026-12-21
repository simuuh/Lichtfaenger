'use strict';

/* 3D-Grafik mit Three.js (vendor/three.js). Liest nur den Zustand aus logic.js.
   create(canvas, G, quality) liefert { load, tick, render, project, setQuality, info }.
   Karte (x, y) liegt in 3D auf (x, z), y zeigt nach oben, ein Feld ist 1 gross. */
var Render3D = (function () {
  /* Themen mit fertigem 3D-Look. Alle anderen zeigt game.js in 2D. */
  const THEMES = ['keller', 'bibliothek', 'spiegelsaal', 'schlossgarten', 'kueche', 'kristallhoehle'];
  /* h: Raumhöhe, core: Wand hinter den Steinen, sky/ground: Grundlicht von oben und unten */
  const STYLES = {
    keller: { h: 1.6, fog: 0x0a0c1c, density: 0.11, sky: 0x8a94cc, ground: 0x2e2a40, hemi: 0.8, core: 0x2b2d42, arch: 0x8088a6, stone: 0x99a0bd },
    bibliothek: { h: 2.2, fog: 0x100a10, density: 0.1, sky: 0x9a8cb8, ground: 0x33262c, hemi: 0.75, core: 0x241a18, arch: 0x5e4436, stone: 0x7c5c48 },
    spiegelsaal: { h: 2.5, fog: 0x0c1226, density: 0.075, sky: 0xa8b8e8, ground: 0x4a5272, hemi: 1.15, core: 0x2c3858, arch: 0xb4c2dc, stone: 0xd8aa4c },
    schlossgarten: { h: 1.5, fog: 0x14203e, density: 0.065, sky: 0x8ca6e8, ground: 0x24382c, hemi: 0.85, moon: 0.9, core: 0x16301e, arch: 0x2c5a34, stone: 0x3f7a42 },
    kueche: { h: 2, fog: 0x160d0a, density: 0.085, sky: 0xc8b49c, ground: 0x4a3226, hemi: 0.85, core: 0x4a3626, arch: 0x9a7250, stone: 0xb05c42 },
    kristallhoehle: { h: 1.9, fog: 0x0c0a20, density: 0.085, sky: 0x8c90d8, ground: 0x342c58, hemi: 0.85, core: 0x2c2746, arch: 0x4c4470, stone: 0x6c64a0 }
  };
  const ARCH_R = 0.42, ARCH_Y = 0.88; /* Bogen: Radius und Höhe des Ansatzes */
  const CHUNK = 8;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const GREY = 0x8f9bb8;
  const GHOST_COL = { 1: 0x6fa8ff, 2: 0xff7ab8, 3: 0x6fe0a0 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* Fester Zufall pro Feld, damit ein Level immer gleich aussieht. */
  function hash(x, y, s) {
    let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(s + 1, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function create(canvas, G, quality) {
    const T = THREE;
    const renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    /* Neutral hält helle Farben kräftig, sonst wirken bunte Geister fast weiss. */
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.info.autoReset = false;
    const scene = new T.Scene();
    scene.background = new T.Color(0x0a0c1c);
    scene.fog = new T.FogExp2(0x0a0c1c, 0.11);
    const camera = new T.PerspectiveCamera(56, 16 / 9, 0.04, 60);

    /* ---------- Material ---------- */

    const steps = new T.DataTexture(new Uint8Array([50, 125, 195, 255]), 4, 1, T.RedFormat);
    steps.minFilter = steps.magFilter = T.NearestFilter;
    steps.needsUpdate = true;
    /* Laterne, Fackeln und Funki zählen sich zusammen. Bis KNEE bleibt das Licht, wie es ist, darüber
       steigt es nur noch sanft. Helle Flächen haben wenig Spielraum, sonst werden sie ganz weiss, dunkle mehr. */
    const KNEE = '0.6', SUM = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
    function softLight(shader) {
      shader.fragmentShader = shader.fragmentShader.replace(SUM, [
        'vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
        'float pale = clamp(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.01, 1.0);',
        'float level = max(lit.r, max(lit.g, lit.b)) / pale, room = mix(2.2, 0.4, sqrt(pale));',
        'float over = max(level - ' + KNEE + ', 0.0);',
        'if (over > 0.0) lit *= (' + KNEE + ' + room * over / (over + room)) / level;',
        'vec3 outgoingLight = lit + totalEmissiveRadiance;'].join('\n'));
    }
    const toon = (color, more) => Object.assign(new T.MeshToonMaterial(Object.assign({ color: color, gradientMap: steps }, more)), { onBeforeCompile: softLight });
    const glow = (color, more) => new T.MeshBasicMaterial(Object.assign({ color: color }, more));

    const M = {
      tint: toon(0xffffff), wood: toon(0x7a4a28), iron: toon(0x34384e),
      gold: toon(0xf5c542, { emissive: 0xd08a10, emissiveIntensity: 0.7 }),
      trim: toon(0xf5c542, { emissive: 0xd08a10, emissiveIntensity: 0.2 }), /* Beschläge der Truhe, matter als Gold */
      oil: toon(0xe08a1e, { emissive: 0xc05a00, emissiveIntensity: 0.6 }),
      star: toon(0xffe27a, { emissive: 0xffb020, emissiveIntensity: 0.7 }),
      flameOut: glow(0xff9a2c, { transparent: true, opacity: 0.9 }), flameIn: glow(0xfff2c0),
      white: toon(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.45 }), dark: glow(0x141428), pink: glow(0xf4a0b8)
    };

    /* Weicher Lichtfleck für Flammen und Gegenstände. */
    const haloTex = (function () {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.3, 'rgba(255,255,255,0.32)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      return new T.CanvasTexture(c);
    })();
    function halo(color, size, opacity) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color: color, opacity: opacity, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.setScalar(size);
      return s;
    }

    /* ---------- Formen ---------- */

    /* Stein mit abgeschrägten Kanten, Rückseite offen: 1 x 1, ragt um 1 nach +z. */
    const stoneGeo = (function () {
      const a = 0.5, b = 0.44, c = 0.42, p = [];
      const quad = (q) => { [0, 1, 2, 0, 2, 3].forEach((i) => p.push(q[i][0], q[i][1], q[i][2])); };
      const o = [[-a, -a, 0], [a, -a, 0], [a, a, 0], [-a, a, 0]], f = [[-b, -c, 1], [b, -c, 1], [b, c, 1], [-b, c, 1]];
      quad(f);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([o[i], o[j], f[j], f[i]]); }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.computeVertexNormals();
      return g;
    })();
    const boxGeo = new T.BoxGeometry(1, 1, 1);
    const ballGeo = new T.SphereGeometry(1, 16, 12);

    function opening(path, r) {
      path.moveTo(-r, 0); path.lineTo(-r, ARCH_Y); path.absarc(0, ARCH_Y, r, Math.PI, 0, true); path.lineTo(r, 0); path.lineTo(-r, 0);
      return path;
    }
    const archGeos = {};
    function archGeo(h) {
      if (archGeos[h]) return archGeos[h];
      const s = new T.Shape();
      s.moveTo(-0.5, 0); s.lineTo(-ARCH_R, 0); s.lineTo(-ARCH_R, ARCH_Y); s.absarc(0, ARCH_Y, ARCH_R, Math.PI, 0, true);
      s.lineTo(ARCH_R, 0); s.lineTo(0.5, 0); s.lineTo(0.5, h); s.lineTo(-0.5, h); s.lineTo(-0.5, 0);
      const g = new T.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false, curveSegments: 10 });
      g.translate(0, 0, -0.17);
      archGeos[h] = g;
      return g;
    }
    const doorGeo = new T.ExtrudeGeometry(opening(new T.Shape(), ARCH_R - 0.01), { depth: 0.07, bevelEnabled: false, curveSegments: 10 });
    doorGeo.translate(0, 0, -0.035);
    const gateGeo = new T.ShapeGeometry(opening(new T.Shape(), ARCH_R), 10);
    const starGeo = (function () {
      const s = new T.Shape();
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1;
        if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 1 });
      g.translate(0, 0, -0.1);
      return g;
    })();

    function mesh(geo, mat, parent, x, y, z, sx, sy, sz) {
      const m = new T.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (sx !== undefined) m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
      if (parent) parent.add(m);
      return m;
    }
    const cyl = (r1, r2, h, n) => new T.CylinderGeometry(r1, r2, h, n || 10);

    /* Teile der Gegenstände, einmal gebaut und geteilt */
    const ringGeo = new T.TorusGeometry(0.05, 0.016, 8, 16), shaftGeo = cyl(0.014, 0.014, 0.15, 8), corkGeo = cyl(0.02, 0.024, 0.04, 8);
    const bottleGeo = new T.LatheGeometry([[0, -0.1], [0.07, -0.1], [0.078, -0.06], [0.07, 0.02], [0.028, 0.06], [0.026, 0.1]].map((p) => new T.Vector2(p[0], p[1])), 14);
    const springGeo = new T.TorusGeometry(0.035, 0.009, 6, 12);

    const sheetGeo = new T.PlaneGeometry(1, 1); sheetGeo.translate(0, 0, 0.012);
    const candleGeo = cyl(0.017, 0.019, 0.11, 8), chainGeo = cyl(0.008, 0.008, 1, 6);
    const hoopGeo = new T.TorusGeometry(0.3, 0.018, 8, 24), rugGeo = new T.PlaneGeometry(1.9, 1.9);
    rugGeo.rotateX(-Math.PI / 2);
    const gothic = function (r, h) {
      const p = new T.Shape();
      p.moveTo(-r, 0); p.lineTo(-r, h); p.quadraticCurveTo(-r * 0.9, h + r * 0.9, 0, h + r * 1.35); p.quadraticCurveTo(r * 0.9, h + r * 0.9, r, h); p.lineTo(r, 0); p.lineTo(-r, 0);
      return p;
    };
    const windowGeo = new T.ShapeGeometry(gothic(0.26, 0.55), 8), windowRim = new T.ShapeGeometry(gothic(0.32, 0.56), 8);

    /* Gemalte Flächen */
    function painted(w, h, draw) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      return t;
    }
    const oval = (g, col, x, y, a, b) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
    M.wax = toon(0xf6ead0, { emissive: 0xffc890, emissiveIntensity: 0.35 });
    M.paper = toon(0xffffff, { map: painted(128, 192, function (g, w, h) {
      g.fillStyle = '#5c2434'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#682a3a'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
      const deco = (x, y) => {
        g.fillStyle = '#94703f';
        g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 7, y); g.lineTo(x, y + 13); g.lineTo(x - 7, y); g.fill();
        [[-11, 0], [11, 0], [0, -19], [0, 19]].forEach((o) => oval(g, '#94703f', x + o[0], y + o[1], 3, 3));
        oval(g, '#5c2434', x, y, 2.5, 4);
      };
      for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) deco(i * 64 + (j % 2 ? 56 : 24), 24 + j * 48);
    }) });
    M.rug = toon(0xffffff, { map: painted(128, 128, function (g) {
      [['#7a1f2c', 0], ['#d8a84a', 6], ['#2f4a78', 10], ['#d8a84a', 24], ['#8c2a36', 27]].forEach((o) => { g.fillStyle = o[0]; g.fillRect(o[1], o[1], 128 - 2 * o[1], 128 - 2 * o[1]); });
      g.save(); g.translate(64, 64);
      for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); oval(g, '#d8a84a', 0, -20, 5, 12); }
      g.restore(); oval(g, '#2f4a78', 64, 64, 9, 9);
      g.fillStyle = '#d8a84a'; for (let i = 0; i < 7; i++) [[17, 17 + i * 15.6], [111, 17 + i * 15.6], [17 + i * 15.6, 17], [17 + i * 15.6, 111]].forEach((p) => oval(g, '#e8c878', p[0], p[1], 2.5, 2.5));
    }) });
    const ghostFace = function (g, col, hat) {
      oval(g, col, 40, 50, 20, 24); g.fillRect(20, 50, 40, 34);
      [26, 40, 54].forEach((x) => oval(g, col, x, 84, 7, 6));
      [33, 47].forEach((x) => { oval(g, '#fff', x, 48, 4.5, 6); oval(g, '#1a1a30', x, 49, 2, 3); });
      g.strokeStyle = '#1a1a30'; g.lineWidth = 2; g.beginPath(); g.arc(40, 58, 6, 0.3, 2.8); g.stroke();
      hat(g);
    };
    M.pictures = [
      function (g) { g.fillStyle = '#3c5a58'; g.fillRect(0, 0, 80, 100); ghostFace(g, '#9fb8e8', (q) => { q.fillStyle = '#1c1c38'; q.fillRect(22, 27, 36, 4); q.fillRect(29, 8, 22, 20); q.fillStyle = '#b04050'; q.fillRect(29, 22, 22, 4); }); },
      function (g) { g.fillStyle = '#5a3c58'; g.fillRect(0, 0, 80, 100); ghostFace(g, '#f0a8c8', (q) => { q.fillStyle = '#f0c040'; q.beginPath(); q.moveTo(24, 30); q.lineTo(22, 12); q.lineTo(32, 21); q.lineTo(40, 8); q.lineTo(48, 21); q.lineTo(58, 12); q.lineTo(56, 30); q.fill(); }); },
      function (g) {
        g.fillStyle = '#26386a'; g.fillRect(0, 0, 80, 100); oval(g, '#ffeeb0', 58, 22, 10, 10);
        g.fillStyle = '#38507a'; g.beginPath(); g.moveTo(0, 70); g.quadraticCurveTo(40, 45, 80, 72); g.lineTo(80, 100); g.lineTo(0, 100); g.fill();
        g.fillStyle = '#151c38'; g.fillRect(20, 42, 34, 34); g.fillRect(14, 34, 10, 42); g.fillRect(50, 30, 10, 46);
        [[12, 34, 19, 20, 26, 34], [48, 30, 55, 14, 62, 30]].forEach((p) => { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.fill(); });
        g.fillStyle = '#ffd070'; [[28, 50], [40, 50], [17, 42], [53, 38]].forEach((p) => g.fillRect(p[0], p[1], 5, 7));
      }
    ].map((draw) => toon(0xffffff, { map: painted(80, 100, draw) }));
    M.night = glow(0xffffff, { map: painted(64, 128, function (g, w, h) {
      const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, '#3a5aa8'); c.addColorStop(1, '#7a9ad8'); g.fillStyle = c; g.fillRect(0, 0, w, h);
      oval(g, '#fff6d8', 44, 42, 9, 9); oval(g, '#4a6ab4', 40, 39, 8, 8);
      [[14, 30], [24, 62], [52, 74], [12, 88], [30, 22]].forEach((p) => oval(g, '#ffffff', p[0], p[1], 1.3, 1.3));
    }) });
    /* ShapeGeometry nutzt Meter als Bildkoordinaten. Hier auf 0 bis 1 umrechnen. */
    (function () { const p = windowGeo.attributes.position, uv = windowGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.52 + 0.5, p.getY(i) / 0.91); })();
    M.moon = glow(0x7aa0ff, { transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });

    /* Spiegelsaal: Marmor und Spiegel mit Goldrahmen */
    M.marble = toon(0xffffff, { map: painted(128, 128, function (g) {
      g.fillStyle = '#f4f6fc'; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 9; i++) {
        g.strokeStyle = i % 3 ? 'rgba(130,146,184,0.12)' : 'rgba(110,124,168,0.24)'; g.lineWidth = i % 3 ? 5 : 1;
        const y = hash(i, 1, 1) * 150 - 10, b = hash(i, 2, 1) * 60 - 30;
        g.beginPath(); g.moveTo(y - 30, -5); g.bezierCurveTo(y + b, 40, y + 20 - b, 80, y + 45 + b, 133); g.stroke();
      }
    }) });
    M.crystal = toon(0xe8f4ff, { emissive: 0xa8ccff, emissiveIntensity: 0.55 });
    const round = function (r, h) { const p = new T.Shape(); p.moveTo(-r, 0); p.lineTo(-r, h); p.absarc(0, h, r, Math.PI, 0, true); p.lineTo(r, 0); p.lineTo(-r, 0); return p; };
    const MIRROR_R = 0.36, MIRROR_Y = 0.36, MIRROR_H = 1.2;
    const mirrorGeo = new T.ShapeGeometry(round(MIRROR_R, MIRROR_H), 12).toNonIndexed();
    const frameGeo = (function () {
      const s = round(MIRROR_R + 0.05, MIRROR_H + 0.05), hole = round(MIRROR_R, MIRROR_H);
      s.holes.push(new T.Path(hole.getPoints(12).map((p) => new T.Vector2(p.x, p.y + 0.05)).reverse()));
      const g = new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false, curveSegments: 12 });
      g.translate(0, MIRROR_Y - 0.05, 0);
      return g;
    })();
    /* Einfacher Spiegel: gemalter Glanz und ein Rundbild des Saals. Echte Spiegelung nur auf «Hoch». */
    const probe = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const probeCam = new T.CubeCamera(0.1, 40, probe); scene.add(probeCam);
    M.mirror = glow(0xffffff, { envMap: probe.texture, combine: T.MixOperation, reflectivity: 0.6, map: painted(64, 128, function (g, w, h) {
      const c = g.createLinearGradient(0, 0, w, h); c.addColorStop(0, '#6f8cb8'); c.addColorStop(0.5, '#3c5384'); c.addColorStop(1, '#5f7cae');
      g.fillStyle = c; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(220,236,255,0.35)';
      [[10, 12], [30, 4]].forEach((o) => { g.beginPath(); g.moveTo(o[0], h); g.lineTo(o[0] + o[1], h); g.lineTo(o[0] + o[1] + 50, 0); g.lineTo(o[0] + 50, 0); g.fill(); });
    }) });

    /* Schlossgarten: Blätter, Gras und Nachthimmel */
    const leafGeo = new T.IcosahedronGeometry(1, 0), bladeGeo = new T.ConeGeometry(1, 1, 3); bladeGeo.translate(0, 0.5, 0);
    const poleGeo = cyl(0.016, 0.024, 1.1, 8), glassGeo = cyl(0.062, 0.044, 0.13, 6), roofGeo = new T.ConeGeometry(0.095, 0.07, 6);
    M.glass = glow(0xffdc90);
    /* Schlossküche: blau bemalte Kacheln, Kupfer, Glut */
    M.tiles = toon(0xffffff, { map: painted(128, 96, function (g) {
      g.fillStyle = '#8f98ac'; g.fillRect(0, 0, 128, 96);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
        const x = i * 32, y = j * 32;
        g.fillStyle = '#e4e8f0'; g.fillRect(x + 1, y + 1, 30, 30);
        for (let k = 0; k < 4; k++) { g.save(); g.translate(x + 16, y + 16); g.rotate(k * Math.PI / 2 + ((i + j) % 2) * Math.PI / 4); oval(g, '#4a74b4', 0, -6, 2.4, 5); oval(g, '#7a9ccc', 12, 12, 2, 2); g.restore(); }
      }
    }) });
    M.copper = toon(0xd87a42, { emissive: 0x9a4418, emissiveIntensity: 0.3 });
    M.ember = glow(0xff7a28);
    /* Kristallhöhle: drei leuchtende Farben */
    const GEMS = [0x58dcf0, 0xb47cff, 0xff78c0];
    GEMS.forEach((c, i) => { M['gem' + i] = toon(c, { emissive: c, emissiveIntensity: 0.4 }); });
    let skyDome = null;
    function makeSkyDome() {
      const tex = painted(2048, 1024, function (g, w, h) {
        const c = g.createLinearGradient(0, 0, 0, h / 2);
        c.addColorStop(0, '#080e26'); c.addColorStop(0.65, '#14204a'); c.addColorStop(1, '#3c5490');
        g.fillStyle = c; g.fillRect(0, 0, w, h / 2 + 1); g.fillStyle = '#14203e'; g.fillRect(0, h / 2, w, h / 2);
        for (let i = 0; i < 900; i++) {
          const r = 0.8 + (i % 9 === 0 ? 1.4 : 0.4);
          g.globalAlpha = 0.35 + hash(i, 5, 1) * 0.65;
          oval(g, i % 5 ? '#dfe8ff' : '#fff0c0', hash(i, 4, 1) * w, hash(i, 3, 1) * 500, r, r);
        }
        g.globalAlpha = 1;
        const mx = 1760, my = 418, r = g.createRadialGradient(mx, my, 20, mx, my, 120);
        r.addColorStop(0, 'rgba(200,216,255,0.5)'); r.addColorStop(1, 'rgba(200,216,255,0)'); g.fillStyle = r; g.fillRect(mx - 120, my - 120, 240, 240);
        oval(g, '#fff4d0', mx, my, 27, 27);
        [[-8, -6, 6], [9, 4, 4], [-3, 11, 3]].forEach((o) => oval(g, '#ecdcae', mx + o[0], my + o[1], o[2], o[2]));
        /* Hügel und das Schloss am Horizont */
        g.fillStyle = '#1c2a52'; g.beginPath(); g.moveTo(0, h / 2 + 2);
        for (let x = 0; x <= w; x += 16) { const a = x / w * Math.PI * 2; g.lineTo(x, h / 2 - 16 - 8 * Math.sin(a * 3) - 5 * Math.sin(a * 7 + 1)); }
        g.lineTo(w, h / 2 + 2); g.fill();
        [860, 1900].forEach(function (x0) {
          g.save(); g.translate(x0 * 0.4, h / 2 * 0.4); g.scale(0.6, 0.6);
          g.fillStyle = '#18244a'; g.fillRect(x0 - 70, h / 2 - 62, 140, 64);
          [[-82, 92, 26], [-34, 112, 22], [12, 134, 28], [60, 98, 26]].forEach(function (o) {
            g.fillStyle = '#18244a'; g.fillRect(x0 + o[0], h / 2 - o[1], o[2], o[1]);
            g.beginPath(); g.moveTo(x0 + o[0] - 4, h / 2 - o[1]); g.lineTo(x0 + o[0] + o[2] / 2, h / 2 - o[1] - 34); g.lineTo(x0 + o[0] + o[2] + 4, h / 2 - o[1]); g.fill();
            g.fillStyle = '#ffd070'; g.fillRect(x0 + o[0] + o[2] / 2 - 2, h / 2 - o[1] + 10, 5, 8);
          });
          g.restore();
        });
      });
      const m = new T.Mesh(new T.SphereGeometry(40, 32, 20), glow(0xffffff, { map: tex, side: T.BackSide, fog: false, depthWrite: false }));
      m.renderOrder = -1; m.frustumCulled = false; scene.add(m);
      return m;
    }

    const flameGeo = new T.ConeGeometry(0.05, 0.2, 8); flameGeo.translate(0, 0.08, 0);
    function flame(parent, x, y, z, size) {
      return { a: mesh(flameGeo, M.flameOut, parent, x, y, z, size), b: mesh(flameGeo, M.flameIn, parent, x, y, z, size * 0.6), s: size };
    }
    /* Heller Schein auf der Wand, auch wenn gerade kein echtes Licht dort steht */
    const glowMat = glow(0xff9a48, { map: haloTex, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false });
    const glowSoft = glowMat.clone(); glowSoft.opacity = 0.16;
    function wallGlow(g, y, wide, mat) { mesh(sheetGeo, mat || glowMat, g, 0, y, 0.09, wide ? 1.9 : 0.95, 1.5, 1); }

    /* ---------- Lichter (feste Anzahl, damit nichts ruckelt) ---------- */

    let style = STYLES.keller, H = style.h;
    const sky = new T.HemisphereLight(style.sky, style.ground, style.hemi);
    scene.add(sky);
    /* Mondlicht, nur im Garten hell. Bleibt immer da, damit die Anzahl Lichter gleich ist. */
    const moonLight = new T.DirectionalLight(0xb8ccff, 0);
    moonLight.position.set(-0.6, 1, 0.45); scene.add(moonLight);
    const lantern = new T.SpotLight(0xffc67a, 6, 8, 0.6, 0.55, 1);
    lantern.castShadow = true;
    lantern.shadow.bias = -0.002; lantern.shadow.normalBias = 0.02;
    lantern.shadow.camera.near = 0.08;
    scene.add(lantern, lantern.target);
    const near = new T.PointLight(0xffb866, 0.8, 2.6, 1.4);
    const funkiLight = new T.PointLight(0xe8ff9a, 0.8, 1.8, 1.5);
    scene.add(near, funkiLight);
    /* Feste Wandlichter: Ihre Schatten werden nur neu gerechnet, wenn sich etwas ändert. */
    const wallLights = [0, 1, 2, 3].map(function () {
      const l = new T.PointLight(0xff8f3a, 0, 5, 1.4);
      l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.mapSize.set(512, 512);
      l.shadow.camera.near = 0.05; l.shadow.bias = -0.004; l.shadow.normalBias = 0.03; l.userData = { src: null, k: 0 }; scene.add(l); return l; });
    const ghostLights = [0, 1].map(function () { const l = new T.PointLight(0xffffff, 0, 3.6, 1.4); scene.add(l); return l; });

    /* Sichtbarer Lichtkegel der Laterne. t kann am Rand knapp über 1 liegen, und pow einer negativen
       Zahl ist ungültig: Der Leuchteffekt machte daraus ein schwarzes Bild. Darum max(). */
    const beamGeo = new T.ConeGeometry(1, 1, 28, 1, true);
    beamGeo.translate(0, -0.5, 0); beamGeo.rotateZ(Math.PI / 2);
    const beam = new T.Mesh(beamGeo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { k: { value: 0.1 }, col: { value: new T.Vector3(1, 0.78, 0.42) } },
      vertexShader: 'varying float t; varying vec3 n; varying vec3 v; void main(){ t = position.x; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float k; uniform vec3 col; varying float t; varying vec3 n; varying vec3 v; void main(){ float e = abs(dot(normalize(n), normalize(v))); float a = k * pow(max(1.0 - t, 0.0), 1.6) * e * e * smoothstep(0.0, 0.06, t); gl_FragColor = vec4(col * a, 1.0); }'
    }));
    scene.add(beam);

    /* ---------- Laternenkind und Funki ---------- */

    const hero = (function () {
      const g = new T.Group(), coat = toon(0x1d9e75), coatD = toon(0x0f6e56), scarf = toon(0xf5c542), cap = toon(0xd85a30);
      const skin = toon(0xe8b894), hair = toon(0x5a3a2a), trousers = toon(0x3b3b6b), boots = toon(0x1c1c38);
      const legs = [-1, 1].map(function (s) {
        const l = new T.Group(); l.position.set(0, 0.17, s * 0.05); g.add(l);
        mesh(cyl(0.032, 0.032, 0.14, 8), trousers, l, 0, -0.06, 0);
        mesh(ballGeo, boots, l, 0.018, -0.14, 0, 0.058, 0.034, 0.04);
        return l;
      });
      mesh(cyl(0.075, 0.135, 0.24, 12), coat, g, 0, 0.26, 0);
      mesh(cyl(0.136, 0.14, 0.035, 12), coatD, g, 0, 0.145, 0);
      const sc = mesh(new T.TorusGeometry(0.072, 0.028, 8, 16), scarf, g, 0, 0.385, 0); sc.rotation.x = Math.PI / 2;
      const tail = mesh(boxGeo, scarf, g, -0.1, 0.32, 0.04, 0.02, 0.15, 0.05); tail.rotation.z = -0.25;
      mesh(ballGeo, skin, g, 0.012, 0.475, 0, 0.092);
      mesh(ballGeo, hair, g, -0.014, 0.478, 0, 0.096, 0.09, 0.098);
      [-1, 1].forEach(function (s) { mesh(ballGeo, M.dark, g, 0.098, 0.48, s * 0.034, 0.012, 0.018, 0.012); mesh(ballGeo, M.pink, g, 0.092, 0.452, s * 0.052, 0.008, 0.01, 0.014); });
      mesh(new T.SphereGeometry(0.106, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, g, -0.008, 0.5, 0);
      const rim = mesh(new T.TorusGeometry(0.1, 0.018, 8, 18), scarf, g, -0.008, 0.508, 0); rim.rotation.x = Math.PI / 2;
      const tip = mesh(new T.ConeGeometry(0.065, 0.2, 10), cap, g, -0.095, 0.6, 0); tip.rotation.z = 1.0;
      const bob = mesh(ballGeo, toon(0xe8e4f0), g, -0.185, 0.645, 0, 0.034);
      const armL = mesh(cyl(0.024, 0.03, 0.16, 8), coat, g, 0, 0.28, -0.115); armL.rotation.x = 0.35;
      const armR = mesh(cyl(0.024, 0.03, 0.18, 8), coat, g, 0.07, 0.325, 0.12); armR.rotation.z = 1.25;
      mesh(ballGeo, skin, g, 0.165, 0.35, 0.125, 0.026);
      /* Kopfschmuck: einer davon ist sichtbar, je nach G.hat */
      const hats = { krone: new T.Group(), kranz: new T.Group(), schleife: new T.Group() };
      const lit = (c, k) => toon(c, { emissive: c, emissiveIntensity: k });
      const band = mesh(new T.TorusGeometry(0.092, 0.014, 8, 20), M.gold, hats.krone, -0.008, 0.56, 0); band.rotation.x = Math.PI / 2;
      const jewel = new T.OctahedronGeometry(1), jewels = [0xff6e78, 0x6eb9ff, 0xbe82ff, 0x6ee68c, 0xffcd5a].map((c) => lit(c, 0.45));
      for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; mesh(jewel, jewels[i % 5], hats.krone, -0.008 + Math.cos(a) * 0.092, i % 2 ? 0.59 : 0.605, Math.sin(a) * 0.092, 0.018, i % 2 ? 0.032 : 0.05, 0.018); }
      const leaves = mesh(new T.TorusGeometry(0.104, 0.018, 8, 20), toon(0x3f8a42), hats.kranz, -0.008, 0.545, 0); leaves.rotation.x = Math.PI / 2;
      const blooms = [0xff82be, 0xffffff, 0xffcd5a, 0x82beff].map((c) => lit(c, 0.25));
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, fl = new T.Group(); fl.position.set(-0.008 + Math.cos(a) * 0.118, 0.552, Math.sin(a) * 0.118); fl.rotation.y = -a; hats.kranz.add(fl);
        for (let j = 0; j < 5; j++) mesh(ballGeo, blooms[i % 4], fl, 0, Math.cos(j * 1.257) * 0.019, Math.sin(j * 1.257) * 0.019, 0.008, 0.014, 0.014);
        mesh(ballGeo, M.star, fl, 0.008, 0, 0, 0.009);
      }
      hats.schleife.position.set(-0.05, 0.59, 0.085); hats.schleife.rotation.x = 0.35;
      const silk = lit(0xb9a5ff, 0.3), dots = lit(0x8ce1eb, 0.5);
      [-1, 1].forEach(function (s) {
        mesh(ballGeo, silk, hats.schleife, 0, 0.026, s * 0.05, 0.012, 0.036, 0.044); mesh(ballGeo, silk, hats.schleife, 0, -0.022, s * 0.038, 0.012, 0.026, 0.03);
        mesh(ballGeo, dots, hats.schleife, -0.01, 0.028, s * 0.056, 0.006, 0.013, 0.015);
      });
      mesh(ballGeo, toon(0x6a4ab8), hats.schleife, -0.004, 0, 0, 0.016, 0.034, 0.014);
      Object.keys(hats).forEach((k) => { hats[k].visible = false; g.add(hats[k]); });
      scene.add(g);
      return { g: g, hats: hats, legs: legs, armL: armL, bob: bob, tail: tail };
    })();

    const lamp = (function () {
      const g = new T.Group();
      const glass = glow(0xffd98a);
      mesh(cyl(0.034, 0.04, 0.085, 6), glass, g, 0, 0, 0);
      mesh(cyl(0.046, 0.05, 0.014, 6), M.iron, g, 0, -0.048, 0);
      mesh(cyl(0.016, 0.05, 0.034, 6), M.iron, g, 0, 0.058, 0);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; mesh(boxGeo, M.iron, g, Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04, 0.006, 0.09, 0.006); }
      mesh(new T.TorusGeometry(0.024, 0.005, 6, 12), M.iron, g, 0, 0.09, 0);
      const h = halo(0xffb04a, 0.55, 0.6); g.add(h);
      scene.add(g);
      return { g: g, halo: h, glass: glass };
    })();

    const sign = (text, color) => {
      const s = new T.Sprite(new T.SpriteMaterial({ depthWrite: false, fog: false, map: painted(64, 64, function (c) { c.font = 'bold 56px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 8; c.strokeStyle = '#1a1a30'; c.strokeText(text, 32, 32); c.fillStyle = color; c.fillText(text, 32, 32); }) }));
      s.visible = false; scene.add(s); return s;
    };
    const funki = (function () {
      const g = new T.Group(), eyes = [], body = toon(0xf5c542, { emissive: 0xf5a020, emissiveIntensity: 0.5 });
      mesh(ballGeo, body, g, 0.03, 0, 0, 0.05);
      mesh(ballGeo, toon(0xfff6b0, { emissive: 0xd8f060, emissiveIntensity: 0.5 }), g, -0.05, -0.015, 0, 0.044);
      [-1, 1].forEach(function (s) {
        eyes.push(mesh(ballGeo, M.white, g, 0.066, 0.016, s * 0.021, 0.017), mesh(ballGeo, M.dark, g, 0.081, 0.016, s * 0.021, 0.008));
        const f = mesh(cyl(0.003, 0.003, 0.05, 4), M.dark, g, 0.05, 0.062, s * 0.018); f.rotation.x = s * 0.4;
      });
      const wingM = glow(0xcfe6ff, { transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false });
      const wings = [-1, 1].map(function (s) { const w = new T.Group(); w.position.set(0, 0.04, 0); g.add(w); mesh(ballGeo, wingM, w, 0, 0.012, s * 0.05, 0.028, 0.004, 0.05); w.userData.s = s; return w; });
      g.add(halo(0xeaff8a, 0.45, 0.28));
      scene.add(g);
      /* Zeichen über Funki: z beim Schlafen, ! beim Erschrecken */
      return { g: g, wings: wings, eyes: eyes, zzz: [0, 1, 2].map(() => sign('z', '#e8f0ff')), oh: sign('!', '#ffe27a') };
    })();

    /* Herz und Schlafzeichen von Minka */
    const catSigns = { heart: sign('♥', '#ff5a7a'), zzz: sign('z', '#e8f0ff') };

    const shadowDisc = new T.Mesh(new T.CircleGeometry(0.17, 20), glow(0x000000, { transparent: true, opacity: 0.38, depthWrite: false }));
    shadowDisc.rotation.x = -Math.PI / 2;
    scene.add(shadowDisc);

    /* ---------- Staub im Licht ---------- */

    const DUST = 110, dustPos = new Float32Array(DUST * 3).fill(-99), dustV = [];
    for (let i = 0; i < DUST; i++) dustV.push({ x: 0, y: 0, z: 0, life: 0 });
    const dustGeo = new T.BufferGeometry();
    dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
    const dust = new T.Points(dustGeo, new T.PointsMaterial({ map: haloTex, color: 0xffdf9e, size: 0.035, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false }));
    dust.frustumCulled = false;
    scene.add(dust);

    /* Glühwürmchen im Garten */
    const FLIES = 80, flyHome = [], flyGeo = new T.BufferGeometry();
    flyGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(FLIES * 3), 3));
    flyGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(FLIES * 3), 3));
    const flies = new T.Points(flyGeo, new T.PointsMaterial({ map: haloTex, size: 0.13, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    flies.frustumCulled = false; flies.visible = false; scene.add(flies);
    function poseFlies(t) {
      const p = flyGeo.attributes.position, c = flyGeo.attributes.color;
      flyHome.forEach(function (f, i) {
        const k = Math.max(0, Math.sin(t * (0.7 + f.s * 0.6) + f.s * 40));
        p.setXYZ(i, f.x + 0.3 * Math.sin(t * 0.5 + f.s * 20), 0.5 + f.s * 0.8 + 0.15 * Math.sin(t * 0.9 + f.s * 33), f.y + 0.3 * Math.cos(t * 0.4 + f.s * 27));
        c.setXYZ(i, 0.95 * k, k, 0.4 * k);
      });
      p.needsUpdate = c.needsUpdate = true;
    }

    /* ---------- Geister ---------- */

    function clothGeo(profile, waves) {
      const g = new T.LatheGeometry(profile.map((p) => new T.Vector2(p[0], p[1])), 36), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.max(0, 1 - y / 0.24), w = Math.sin(Math.atan2(z, x) * waves) * k;
        p.setXYZ(i, x * (1 + 0.13 * w), y + 0.045 * w * k, z * (1 + 0.13 * w));
      }
      g.computeVertexNormals();
      return g;
    }
    const bodyGeo = {
      1: clothGeo([[0.25, 0], [0.225, 0.12], [0.2, 0.26], [0.19, 0.4], [0.165, 0.5], [0.12, 0.58], [0.06, 0.625], [0, 0.635]], 6),
      2: new T.SphereGeometry(0.25, 24, 18),
      3: clothGeo([[0.185, 0], [0.18, 0.1], [0.178, 0.2], [0.16, 0.3], [0.12, 0.37], [0.06, 0.41], [0, 0.42]], 5)
    };
    const mouthGeo = new T.TorusGeometry(0.035, 0.009, 6, 12, Math.PI);

    function makeGhost(type) {
      const g = new T.Group(), inner = new T.Group(); g.add(inner);
      const mat = toon(GREY, { transparent: true, opacity: 0.85, emissive: GREY, side: T.DoubleSide });
      const body = mesh(bodyGeo[type], mat, inner, 0, type === 2 ? 0.36 : 0, 0);
      const eyeY = { 1: 0.44, 2: 0.41, 3: 0.25 }[type], r = { 1: 0.178, 2: 0.232, 3: 0.168 }[type], es = type === 3 ? 0.045 : 0.036;
      const face = new T.Group(); face.position.set(0, eyeY, 0); inner.add(face);
      const eyes = [-1, 1].map(function (s) {
        const e = new T.Group(); e.position.set(r * 0.93, 0, s * 0.068); face.add(e);
        mesh(ballGeo, M.white, e, 0, 0, 0, es * 0.6, es * 1.15, es);
        e.userData.pupil = mesh(ballGeo, M.dark, e, es * 0.42, 0, 0, es * 0.32, es * 0.56, es * 0.48);
        return e;
      });
      const mouth = mesh(mouthGeo, M.dark, face, r * 0.99, -0.1, 0); mouth.rotation.y = Math.PI / 2;
      const cheeks = [-1, 1].map((s) => mesh(ballGeo, M.pink, face, r * 0.87, -0.062, s * 0.112, 0.012, 0.015, 0.024));
      const springs = [];
      if (type === 2) [-1, 1].forEach(function (s) {
        const sp = new T.Group(); sp.position.set(0, 0.13, s * 0.09); inner.add(sp); springs.push(sp);
        for (let i = 0; i < 3; i++) { const c = mesh(springGeo, M.iron, sp, 0, -0.035 * i, 0); c.rotation.x = Math.PI / 2 + 0.25; }
      });
      const h = halo(GREY, 1.1, 0.2); h.position.y = 0.32; inner.add(h);
      const stars = [0, 1, 2].map(function () { const s = mesh(starGeo, M.star, g, 0, 0, 0, 0.03); s.visible = false; return s; });
      /* Bücher, die am Regal wackeln, wenn der Geist dahinter kichert */
      const books = new T.Group(); books.visible = false;
      DIRS.forEach(function (d) {
        [-0.2, 0.16].forEach(function (u, j) {
          mesh(boxGeo, j ? M.star : M.pink, books, d[0] * 0.6 + d[1] * u, 0.58 + j * 0.4, d[1] * 0.6 + d[0] * u, 0.09, 0.24, 0.09);
        });
      });
      return { books: books, g: g, inner: inner, mat: mat, body: body, face: face, eyes: eyes, mouth: mouth, cheeks: cheeks, springs: springs, halo: h, stars: stars, yaw: 0, col: new T.Color() };
    }

    /* ---------- Tiere ---------- */

    /* Alle schauen nach +x und stehen auf y = 0. Geteilte Formen und Farben, darum ist ein Tier billig. */
    const furs = {};
    const fur = (c) => furs[c] || (furs[c] = toon(c, { emissive: c, emissiveIntensity: 0.12 }));
    const coneGeo = new T.ConeGeometry(1, 1, 8), stickG = cyl(1, 1, 1, 6);
    const wingMat = (c) => furs['w' + c] || (furs['w' + c] = toon(c, { emissive: c, emissiveIntensity: 0.25, side: T.DoubleSide }));
    const wingGeo = new T.CircleGeometry(1, 10); wingGeo.rotateX(-Math.PI / 2); wingGeo.translate(0, 0, 1);
    function makeAnimal(kind, main) {
      const g = new T.Group(), body = new T.Group(), head = new T.Group(), tail = new T.Group(), legs = [], wings = [], lids = [];
      g.add(body); body.add(head, tail);
      const ball = (p, c, x, y, z, a, b, d) => mesh(ballGeo, fur(c), p, x, y, z, a, b === undefined ? a : b, d === undefined ? a : d);
      const eyes = (x, y, z, r) => [-1, 1].forEach((s) => mesh(ballGeo, M.dark, head, x, y, s * z, r));
      const ears = (c, x, y, z, r, h) => [-1, 1].forEach((s) => mesh(h ? coneGeo : ballGeo, fur(c), head, x, y, s * z, h ? r : r * 0.5, h || r, r));
      const beak = (c, x, y, r, l) => { const b = mesh(coneGeo, fur(c), head, x, y, 0, r, l, r); b.rotation.z = -Math.PI / 2; };
      const leg = (c, x, z, h, r) => { const l = new T.Group(); l.position.set(x, h, z); body.add(l); mesh(stickG, fur(c), l, 0, -h / 2, 0, r, h, r); legs.push(l); };
      const four = (c, x0, x1, z, h, r) => { leg(c, x0, -z, h, r); leg(c, x1, z, h, r); leg(c, x0, z, h, r); leg(c, x1, -z, h, r); };
      const wing = (c, x, y, z, a, b) => [-1, 1].forEach(function (s) {
        const w = new T.Group(); w.position.set(x, y, s * z); w.userData.s = s; body.add(w); wings.push(w);
        mesh(wingGeo, wingMat(c), w, 0, 0, 0, a, 1, b * s);
      });
      if (kind === 'eichhoernchen') {
        ball(body, 0xb8602c, 0, 0.085, 0, 0.085, 0.06, 0.05); ball(body, 0xf4dcc0, 0.03, 0.07, 0, 0.055, 0.045, 0.04);
        head.position.set(0.09, 0.14, 0); ball(head, 0xb8602c, 0, 0, 0, 0.045, 0.04, 0.038); ball(head, 0xf4dcc0, 0.032, -0.012, 0, 0.018);
        ears(0xb8602c, -0.01, 0.045, 0.022, 0.013, 0.05); eyes(0.034, 0.01, 0.024, 0.009);
        tail.position.set(-0.07, 0.08, 0); ball(tail, 0xb8602c, -0.035, 0.05, 0, 0.035, 0.07, 0.035); ball(tail, 0xd07a3c, -0.04, 0.12, 0, 0.045, 0.055, 0.04);
        four(0x8a4420, -0.045, 0.05, 0.03, 0.05, 0.011);
      } else if (kind === 'igel') {
        ball(body, 0x6e5238, -0.01, 0.075, 0, 0.095, 0.075, 0.075);
        for (let i = 0; i < 26; i++) {
          const u = -0.2 + (i % 13) / 13 * 2.7, v = i < 13 ? 0.5 : 1.05, s = new T.Vector3(-Math.cos(u) * Math.sin(v) - 0.15, Math.cos(v), Math.sin(u * 2.3) * Math.sin(v)).normalize();
          const p = mesh(coneGeo, fur(0xc8b090), body, s.x * 0.095 - 0.01, 0.075 + s.y * 0.075, s.z * 0.075, 0.009, 0.04, 0.009);
          p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), s);
        }
        head.position.set(0.085, 0.055, 0); ball(head, 0xe4bc90, 0, 0, 0, 0.042, 0.036, 0.04); ball(head, 0xe4bc90, 0.038, -0.006, 0, 0.022, 0.015, 0.015);
        mesh(ballGeo, M.dark, head, 0.06, -0.003, 0, 0.009); ears(0x8a6a48, -0.005, 0.032, 0.026, 0.013); eyes(0.027, 0.014, 0.022, 0.007);
        four(0xc89468, -0.05, 0.045, 0.04, 0.025, 0.011);
      } else if (kind === 'ente' || kind === 'gans') {
        const goose = kind === 'gans', k = goose ? 1.3 : 1, c = goose ? 0xf0f0f8 : 0xa88860, hc = goose ? c : 0x2f8a58, nh = goose ? 0.3 : 0.2;
        ball(body, c, 0, 0.1 * k, 0, 0.1 * k, 0.06 * k, 0.065 * k); ball(tail, c, -0.1 * k, 0.125 * k, 0, 0.035 * k, 0.025 * k, 0.028 * k);
        mesh(stickG, fur(hc), body, 0.075 * k, (0.1 * k + nh) / 2 + 0.02, 0, 0.02 * k, nh - 0.08 * k, 0.02 * k);
        if (!goose) ball(body, 0xffffff, 0.075, 0.15, 0, 0.025, 0.01, 0.025);
        head.position.set(0.08 * k, nh + 0.01, 0); ball(head, hc, 0, 0, 0, 0.038 * k, 0.034 * k, 0.033 * k);
        mesh(ballGeo, fur(0xf0902a), head, 0.048 * k, -0.006, 0, 0.026 * k, 0.009 * k, 0.018 * k); eyes(0.022 * k, 0.01, 0.026 * k, 0.007 * k);
        [-1, 1].forEach((s) => ball(body, goose ? 0xc8cce0 : 0x7c6244, -0.015, 0.11 * k, s * 0.055 * k, 0.07 * k, 0.036 * k, 0.016 * k));
        leg(0xe88a20, 0, -0.03 * k, 0.05 * k, 0.008); leg(0xe88a20, 0, 0.03 * k, 0.05 * k, 0.008);
      } else if (kind === 'vogel' || kind === 'taube') {
        const dove = kind === 'taube', k = dove ? 1.35 : 1, c = dove ? 0xa4acc4 : 0x8a6a50;
        ball(body, c, 0, 0.062 * k, 0, 0.055 * k, 0.038 * k, 0.036 * k); ball(body, dove ? 0x7c9a8c : 0xe86a3a, 0.025 * k, 0.06 * k, 0, 0.034 * k, 0.034 * k, 0.03 * k);
        ball(tail, dove ? 0x70789a : 0x6a5040, -0.07 * k, 0.065 * k, 0, 0.034 * k, 0.007 * k, 0.018 * k);
        head.position.set(0.048 * k, 0.108 * k, 0); ball(head, c, 0, 0, 0, 0.027 * k); beak(0xf0b040, 0.034 * k, -0.002, 0.008 * k, 0.026 * k); eyes(0.015 * k, 0.008, 0.02 * k, 0.005 * k);
        wing(dove ? 0x8a92b0 : 0x7a5a44, 0, 0.075 * k, 0.03 * k, 0.034 * k, 0.045 * k);
        leg(0xd88a60, 0.005, -0.013, 0.03 * k, 0.004); leg(0xd88a60, 0.005, 0.013, 0.03 * k, 0.004);
      } else if (kind === 'maus' || kind === 'hamster') {
        const ham = kind === 'hamster', c = ham ? 0xe0a050 : 0xa8a4b4, w = ham ? 0.062 : 0.04;
        ball(body, c, 0, ham ? 0.065 : 0.048, 0, ham ? 0.08 : 0.07, ham ? 0.058 : 0.04, w); if (ham) ball(body, 0xfff0d8, 0.015, 0.05, 0, 0.068, 0.046, 0.055);
        head.position.set(0.07, ham ? 0.085 : 0.062, 0); ball(head, c, 0, 0, 0, 0.04, 0.034, 0.034); ball(head, ham ? 0xfff0d8 : c, 0.026, -0.008, 0, 0.022, 0.017, ham ? 0.03 : 0.017);
        mesh(ballGeo, M.pink, head, 0.048, -0.004, 0, 0.006); ears(ham ? 0xc88838 : 0xf0a8b4, -0.008, 0.034, 0.026, ham ? 0.014 : 0.022); eyes(0.027, 0.01, 0.02, 0.0075);
        if (!ham) { const s = mesh(stickG, fur(0xf0a8b4), tail, -0.12, 0.035, 0, 0.0045, 0.12, 0.0045); s.rotation.z = Math.PI / 2 - 0.25; }
        four(0xe8a0a8, -0.035, 0.04, 0.024, 0.02, 0.007);
      } else if (kind === 'katze') {
        ball(body, 0x4c4864, 0, 0.16, 0, 0.14, 0.06, 0.055); ball(body, 0xf4f0f8, 0.09, 0.145, 0, 0.05, 0.048, 0.042);
        head.position.set(0.15, 0.24, 0); ball(head, 0x4c4864, 0, 0, 0, 0.062, 0.055, 0.06); ball(head, 0xf4f0f8, 0.045, -0.018, 0, 0.024, 0.018, 0.028);
        ears(0x4c4864, -0.005, 0.06, 0.034, 0.02, 0.05); mesh(ballGeo, M.pink, head, 0.068, -0.008, 0, 0.007);
        [-1, 1].forEach((s) => { lids.push(mesh(ballGeo, M.star, head, 0.05, 0.012, s * 0.026, 0.012), mesh(ballGeo, M.dark, head, 0.06, 0.012, s * 0.027, 0.005, 0.009, 0.004)); });
        lids.forEach((e) => { e.userData.y = e.scale.y; });
        /* Minka trägt ein rotes Halsband mit Glöckchen. */
        if (main) { ball(body, 0xe8506a, 0.118, 0.193, 0, 0.034, 0.02, 0.05); mesh(ballGeo, M.gold, body, 0.15, 0.178, 0, 0.012); }
        tail.position.set(-0.13, 0.18, 0); const s = mesh(stickG, fur(0x4c4864), tail, -0.03, 0.08, 0, 0.014, 0.17, 0.014); s.rotation.z = 0.35; ball(tail, 0xf4f0f8, -0.058, 0.165, 0, 0.017);
        four(0x3c3850, -0.09, 0.09, 0.034, 0.12, 0.015);
      } else if (kind === 'schmetterling') {
        mesh(ballGeo, M.dark, body, 0, 0, 0, 0.032, 0.007, 0.007);
        wing(0xff9a4a, 0.012, 0, 0.004, 0.028, 0.032); wing(0xffe08a, -0.016, 0, 0.004, 0.02, 0.023);
      } else if (kind === 'fledermaus') {
        ball(body, 0x8a78b4, 0, 0, 0, 0.045, 0.04, 0.036); head.position.set(0.035, 0.03, 0); ball(head, 0x8a78b4, 0, 0, 0, 0.033);
        ears(0x6a5a94, 0, 0.036, 0.018, 0.013, 0.04); [-1, 1].forEach((s) => mesh(ballGeo, M.star, head, 0.028, 0.005, s * 0.013, 0.0075));
        wing(0x6a5a94, 0, 0.01, 0.028, 0.05, 0.07);
      } else {
        ball(body, 0x7a6aa8, 0, 0, 0, 0.042); head.position.set(0.035, -0.012, 0); ball(head, 0x9484c4, 0, 0, 0, 0.028);
        [-1, 1].forEach((s) => { mesh(ballGeo, M.white, head, 0.022, 0.006, s * 0.012, 0.011); mesh(ballGeo, M.dark, head, 0.031, 0.006, s * 0.012, 0.005); });
        for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1, l = mesh(stickG, fur(0x5c4e88), body, (i % 4 - 1.5) * 0.022, 0.012, s * 0.055, 0.0035, 0.07, 0.0035); l.rotation.x = s * 1.0; }
        tail.add(mesh(stickG, glow(0xb0b8d0, { transparent: true, opacity: 0.45 }), null, 0, 0.5, 0, 0.0025, 1, 0.0025));
      }
      return { g: g, body: body, head: head, tail: tail, legs: legs, wings: wings, eyes: lids, yaw: 0 };
    }

    /* Minka sitzt beim Kind, reibt den Kopf beim Streicheln, kneift im hellen Licht die Augen zu und rollt sich zum Schlafen ein. */
    function poseCat(o, a, t, walk) {
      const sit = !a.moving && a.bond !== 'fremd' && a.bond !== 'schlaeft', pet = a.heart > 0;
      o.sit = (o.sit || 0) + ((sit ? 1 : 0) - (o.sit || 0)) * 0.12;
      const s = o.sit, c = a.curl;
      o.g.position.set(a.x, 0.005 + a.h, a.y); o.g.rotation.y = o.yaw; o.g.scale.setScalar(1.25);
      o.body.rotation.z = 0.5 * s; o.body.position.set(0.03 * s, 0.01 * s - 0.085 * c, 0);
      o.legs.forEach((l, i) => { const front = l.position.x > 0; l.rotation.z = (i % 2 ? -1 : 1) * walk * 0.6 - (front ? 0.5 : -0.7) * s; l.scale.y = front ? 1 + 0.35 * s : 1 - 0.45 * s; l.visible = c < 0.5; });
      o.head.position.set(0.15 - 0.02 * c, 0.24 - 0.09 * c, 0.05 * c);
      o.head.rotation.set(pet ? 0.35 * Math.sin(t * 5) : 0, a.moving || c > 0.5 ? 0.5 * c : 0.25 * Math.sin(t * 0.8 + a.seed * 3) * (1 - s), -0.5 * s - 0.35 * c + 0.04 * Math.sin(t * 2));
      o.eyes.forEach((e) => { e.scale.y = e.userData.y * (c > 0.5 || a.squint || pet ? 0.2 : 1); });
      o.tail.rotation.x = (0.4 + 0.3 * s) * Math.sin(t * 2 + a.seed) * (1 - c); o.tail.rotation.z = 0.9 * s * 0.6 + 1.5 * c;
      const up = o.g.position.y;
      catSigns.heart.visible = pet; catSigns.heart.position.set(a.x, up + 0.42 + 0.25 * (1 - a.heart), a.y); catSigns.heart.scale.setScalar(0.16); catSigns.heart.material.opacity = Math.min(1, a.heart * 2);
      const k = (t * 0.35) % 1;
      catSigns.zzz.visible = c > 0.8; catSigns.zzz.position.set(a.x, up + 0.24 + 0.22 * k, a.y); catSigns.zzz.scale.setScalar(0.07 + 0.06 * k); catSigns.zzz.material.opacity = 1 - k * k;
    }
    function poseAnimal(o, t, dt) {
      const a = o.a, air = a.h > 0.12, walk = a.moving && !air ? Math.sin(a.phase) : 0;
      const turn = -a.dir - o.yaw; o.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
      const hop = a.moving && !air ? { eichhoernchen: 0.05, vogel: 0.03, maus: 0.008 }[a.kind] || 0.006 : 0;
      if (a.main) { poseCat(o, a, t, walk); return; }
      o.g.position.set(a.x, 0.005 + a.h + hop * Math.abs(Math.sin(a.phase * 0.6)), a.y);
      o.g.rotation.y = o.yaw;
      /* Fliegt etwas nah an der Kamera vorbei, wird es kleiner, sonst verdeckt es das Bild. */
      o.g.scale.setScalar(1.25 * (air ? clamp(Math.hypot(a.x - camera.position.x, a.y - camera.position.z) / 1.1, 0.2, 1) : 1));
      o.legs.forEach((l, i) => { l.rotation.z = (i % 2 ? -1 : 1) * walk * 0.6; l.visible = a.curl < 0.5; });
      const duck = a.kind === 'ente' || a.kind === 'gans', flat = a.kind === 'vogel' || a.kind === 'taube';
      o.body.rotation.x = duck ? walk * 0.12 : 0;
      o.wings.forEach(function (w) {
        /* Sitzt der Vogel, liegen die Flügel an. */
        w.rotation.x = flat && !air ? w.userData.s * 1.25 : -w.userData.s * (0.25 + 0.85 * Math.sin(t * (a.kind === 'schmetterling' ? 13 : 20) + a.seed));
      });
      o.head.visible = a.curl < 0.5;
      const pecks = !a.moving && (duck || flat) && Math.sin(t * 0.9 + a.seed * 4) > 0.5;
      o.head.rotation.z = pecks ? -0.5 + 0.3 * Math.sin(t * 9) : 0.06 * Math.sin(t * 2 + a.seed);
      o.head.rotation.y = a.moving ? 0 : 0.4 * Math.sin(t * 0.8 + a.seed * 3);
      if (a.kind === 'spinne') { o.tail.scale.y = Math.max(0.1, H - a.h); o.body.rotation.z = 0.1 * Math.sin(a.phase * 0.5); }
      else o.tail.rotation.x = (a.kind === 'katze' ? 0.4 : 0.15) * Math.sin(t * 2 + a.seed);
    }

    /* ---------- Level bauen ---------- */

    let level = null, doors = [], torches = [], lightsrc = [], itemObjs = [], ghostObjs = [], secretObj = null, gate = null, slabObjs = [], animalObjs = [], lastT = 0;
    let lightObjs = []; /* Teile vom Lichträtsel, jedes mit pose(t) */
    let ownMats = [], decor = [], taken = 0, mirrors = [], probeAt = 0;
    const tmpO = new T.Object3D(), tmpC = new T.Color(), tmpC2 = new T.Color();
    const own = (m) => { ownMats.push(m); return m; };

    function unload() {
      if (!level) return;
      scene.remove(level);
      level.traverse(function (o) {
        if (o.isInstancedMesh) o.dispose();
        if (o.isSprite) o.material.dispose();
        if (o.userData.ownGeo) o.geometry.dispose();
      });
      ownMats.forEach((m) => m.dispose());
      ownMats = []; mirrors = [];
      reflectors.forEach((r) => { r.visible = false; });
    }

    /* Sammelt gleiche Teile pro Kartenstück, damit die Grafikkarte wenig Arbeit hat. */
    function batcher() {
      const parts = new Map();
      return {
        add: function (kind, cx, cy, color) {
          const key = kind + '|' + ((cx / CHUNK) | 0) + '|' + ((cy / CHUNK) | 0);
          if (!parts.has(key)) parts.set(key, { kind: kind, m: [], c: [] });
          const p = parts.get(key);
          tmpO.updateMatrix(); p.m.push(tmpO.matrix.clone()); p.c.push(color);
        },
        build: function (kinds, parent) {
          parts.forEach(function (p) {
            const k = kinds[p.kind], im = new T.InstancedMesh(k.geo, k.mat, p.m.length);
            p.m.forEach((m, i) => { im.setMatrixAt(i, m); if (p.c[i]) im.setColorAt(i, p.c[i]); });
            im.castShadow = !!k.cast; im.receiveShadow = true;
            (parent || level).add(im);
          });
        }
      };
    }
    const shade = (hex, k) => new T.Color(hex).multiplyScalar(k);

    function load(parsed) {
      unload();
      style = STYLES[parsed.theme] || STYLES.keller; H = style.h;
      const library = style === STYLES.bibliothek, hall = style === STYLES.spiegelsaal, garden = style === STYLES.schlossgarten;
      const kitchen = style === STYLES.kueche, cave = style === STYLES.kristallhoehle;
      moonLight.intensity = style.moon || 0;
      if (garden && !skyDome) skyDome = makeSkyDome();
      if (skyDome) skyDome.visible = garden;
      flies.visible = garden || cave; flyHome.length = 0; flyGeo.attributes.position.array.fill(-99);
      probeAt = hall ? 2 : 0;
      scene.background.setHex(style.fog); scene.fog.color.setHex(style.fog); scene.fog.density = style.density;
      sky.color.setHex(style.sky); sky.groundColor.setHex(style.ground); sky.intensity = style.hemi;
      decor = []; taken = 0;
      level = new T.Group(); scene.add(level);
      slabObjs = []; lightObjs = []; doors = []; torches = []; lightsrc = []; itemObjs = []; ghostObjs = []; secretObj = null; gate = null;
      wallLights.forEach((l) => { l.userData.src = null; l.userData.k = 0; l.intensity = 0; });
      dustV.forEach((d) => { d.life = 0; });
      const map = G.map, MW = G.MW, MH = G.MH;
      const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? '#' : map[y][x]);
      const solid = (x, y) => { const c = at(x, y); return c === '#' || c === 'B'; };
      const bt = batcher(), boxes = new Set(), faces = [];
      const box = function (out, x, y) {
        tmpO.position.set(x + 0.5, H / 2, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, H, 1);
        out.add('wall', Math.max(0, x), Math.max(0, y), new T.Color(style.core));
      };

      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (solid(x, y)) continue;
        if (library) libraryFloor(bt, x, y, solid); else if (hall) marbleFloor(bt, x, y); else if (garden) lawn(bt, x, y, solid); else if (kitchen) kitchenFloor(bt, x, y, solid); else if (cave) caveFloor(bt, x, y, solid); else floorAndCeiling(bt, x, y);

        for (const d of DIRS) {
          const nx = x + d[0], ny = y + d[1];
          if (!solid(nx, ny)) continue;
          const key = nx + ',' + ny;
          if (!boxes.has(key)) {
            boxes.add(key);
            box(bt, nx, ny);
          }
          face(bt, x, y, d, at(nx, ny), false);
        }
        if (!G.slabAt(x, y)) arches(bt, at, solid, x, y);
      }
      /* Wandfläche in Richtung d, gesehen vom Feld x, y. slab: gehört zu einer Geheimwand. */
      function face(out, x, y, d, kind, slab) {
          const nx = x + d[0], ny = y + d[1];
          /* Sicht auf die Wand: n zeigt in den Raum, t läuft nach rechts */
          const n = [-d[0], -d[1]], ry = Math.atan2(n[0], n[1]), t = [Math.round(Math.cos(ry)), Math.round(-Math.sin(ry))];
          const f = { x: x, y: y, n: n, t: t, ry: ry, cx: x + 0.5 + d[0] * 0.5, cy: y + 0.5 + d[1] * 0.5, kind: kind, edge: nx <= 0 || ny <= 0 || nx >= MW - 1 || ny >= MH - 1 };
          if (!slab) faces.push(f);
          const place = function (u, v, w, h, depth, color, kind, spin) {
            tmpO.position.set(f.cx + t[0] * u, v, f.cy + t[1] * u);
            tmpO.rotation.set(0, ry, 0); if (spin) tmpO.rotateZ(spin); tmpO.scale.set(w, h, depth);
            out.add(kind || 'stone', x, y, color);
          };
          if (f.kind === 'B') {
            /* Schmalseite einer Regalreihe: Holz statt Bücher */
            const row = at(nx + d[0], ny + d[1]) === 'B' && at(nx + t[0], ny + t[1]) !== 'B' && at(nx - t[0], ny - t[1]) !== 'B';
            if (row) shelfEnd(place); else if (kitchen) pantry(place, nx, ny, d); else { shelf(place, nx, ny, d); if (library && !slab && hash(x, y, 90) < 0.3) bookPile(bt, f); }
            return;
          }
          const same = (k) => { const ax = x + t[0] * k, ay = y + t[1] * k; return !solid(ax, ay) && solid(ax + d[0], ay + d[1]) && at(ax + d[0], ay + d[1]) !== 'B'; };
          f.wide = same(-1) && same(1);
          f.mirror = hall && !slab && f.kind === '#' && at(x, y) !== 'D' && at(x, y) !== 'E' && !solid(x + f.n[0], y + f.n[1]) && (same(-1) || same(1)) && (t[0] ? x : y) % 2 === 0;
          if (library) panels(place, f); else if (hall) marbleWall(place, f); else if (garden) hedge(place, f); else if (kitchen) kitchenWall(place, f); else if (cave) rocks(place, f); else bricks(place, f, !slab && same(-1), !slab && same(1));
      }
      if (hall) buildMirrors(faces);
      if (garden) plantTrees(bt, at, boxes);

      /* Fackeln mit etwas Abstand, nicht in engen Durchgängen */
      faces.forEach(function (f) {
        if (f.kind !== '#' || f.mirror || hash(f.x, f.y, 50 + f.n[0] * 2 + f.n[1]) > 0.45 || torches.length >= 40) return;
        if (at(f.x, f.y) !== '.' || solid(f.x + f.n[0], f.y + f.n[1])) return;
        if (torches.some((o) => Math.hypot(o.x - f.cx, o.y - f.cy) < 3.6)) return;
        if (library || hall) addSconce(f); else if (garden) addLampPost(f); else if (cave) addCrystals(f); else if (kitchen) { if (hash(f.x, f.y, 62) < 0.6) addOven(f); else addSconce(f); } else addTorch(f);
      });
      if (library || (hall && !G.feast)) addChandeliers(solid, hall);
      if (library) decorate(faces, solid);
      if (kitchen) furnish(faces, solid);

      const kinds = {
        stone: { geo: stoneGeo, mat: M.tint }, box: { geo: boxGeo, mat: M.tint }, wall: { geo: boxGeo, mat: M.tint, cast: true },
        arch: { geo: archGeo(H), mat: M.tint, cast: true }, paper: { geo: sheetGeo, mat: M.paper },
        marble: { geo: sheetGeo, mat: M.marble }, frame: { geo: frameGeo, mat: M.gold }, leaf: { geo: leafGeo, mat: M.tint }, blade: { geo: bladeGeo, mat: M.tint }, tiles: { geo: sheetGeo, mat: M.tiles },
        jar: { geo: jarGeo, mat: M.tint }, gem0: { geo: gemGeo, mat: M.gem0 }, gem1: { geo: gemGeo, mat: M.gem1 }, gem2: { geo: gemGeo, mat: M.gem2 }
      };
      bt.build(kinds);
      /* Geheimwände: eigene Gruppe, damit sie im Boden versinken können. Leuchtende Kanten verraten sie. */
      G.slabs.forEach(function (s) {
        if (s.open >= 1) return;
        const part = batcher(), g = new T.Group(), seam = own(glow(s.gap ? 0x6fe0a0 : 0xffd070, { transparent: true, opacity: 0.3, depthWrite: false }));
        box(part, s.x, s.y);
        DIRS.forEach(function (d) {
          const x = s.x - d[0], y = s.y - d[1];
          if (solid(x, y)) return;
          face(part, x, y, d, s.look, true);
          const side = new T.Group(); side.position.set(s.x + 0.5 - d[0] * 0.5, 0, s.y + 0.5 - d[1] * 0.5); side.rotation.y = Math.atan2(-d[0], -d[1]); g.add(side);
          /* Spalt: ein dunkles Loch am Boden mit grünem Schimmer, in der Farbe des Schüchternen */
          if (s.gap) { mesh(ballGeo, seam, side, 0, 0, 0.06, 0.23, 0.37, 0.075); mesh(ballGeo, M.dark, side, 0, 0, 0.075, 0.18, 0.31, 0.085); }
          else [-0.488, 0.488].forEach((u) => mesh(boxGeo, seam, side, u, H / 2, 0.06, 0.016, H - 0.1, 0.13));
        });
        part.build(kinds, g);
        level.add(g);
        slabObjs.push({ g: g, seam: seam, s: s });
      });
      if (G.feast) addChandelier(G.feast.x, G.feast.y, true);
      if (G.light) addLightParts(G.light);
      G.fences.forEach(addFence);
      G.items.forEach(addItem);
      G.ghosts.forEach(function (gh) { const o = makeGhost(gh.type); own(o.mat); o.gh = gh; level.add(o.g, o.books); ghostObjs.push(o); });
      animalObjs = G.animals.map(function (a) { const o = makeAnimal(a.kind, a.main); o.a = a; o.yaw = -a.dir; level.add(o.g); return o; });
    }

    function floorAndCeiling(bt, x, y) {
      /* Boden: grosse Platten, mal ganz, mal geteilt */
      const cut = hash(x, y, 1), slabs = cut < 0.3 ? [[0, 0, 1, 1]] : cut < 0.6 ? [[0, -0.25, 1, 0.5], [0, 0.25, 1, 0.5]] :
        cut < 0.8 ? [[-0.25, 0, 0.5, 1], [0.25, 0, 0.5, 1]] : [[-0.25, -0.25, 0.5, 0.5], [0.25, -0.25, 0.5, 0.5], [0, 0.25, 1, 0.5]];
      tmpO.position.set(x + 0.5, -0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x23253a, 1));
      slabs.forEach(function (s, i) {
        tmpO.position.set(x + 0.5 + s[0], -0.03, y + 0.5 + s[1]);
        tmpO.rotation.set(-Math.PI / 2 + (hash(x, y, 20 + i) - 0.5) * 0.02, 0, 0);
        tmpO.scale.set(s[2] - 0.02, s[3] - 0.02, 0.03);
        bt.add('stone', x, y, shade(hash(x, y, 30 + i) < 0.15 ? 0x66708f : 0x757a94, 0.75 + hash(x, y, 40 + i) * 0.3));
      });
      /* Decke: dunkle Platten und Balken */
      tmpO.position.set(x + 0.5, H + 0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x1c1e30, 1));
      tmpO.position.set(x + 0.5, H + 0.03, y + 0.5); tmpO.rotation.set(Math.PI / 2, 0, 0); tmpO.scale.set(0.99, 0.99, 0.03);
      bt.add('stone', x, y, shade(0x4a4c68, 0.7 + hash(x, y, 2) * 0.3));
      if (x % 2 === 0) {
        tmpO.position.set(x + 0.5, H - 0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.16, 0.12, 1.001);
        bt.add('box', x, y, shade(0x5c4a3e, 0.75 + hash(x, 0, 3) * 0.3));
      }
    }

    /* ---------- Bibliothek ---------- */

    function libraryFloor(bt, x, y, solid) {
      tmpO.position.set(x + 0.5, -0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x22130c, 1));
      /* Dielen laufen entlang x, jede zweite Reihe um ein Feld versetzt */
      for (let r = 0; r < 4; r++) {
        const starts = (x + y * 4 + r) % 2 === 0;
        if (!starts && !solid(x - 1, y)) continue;
        const len = starts && !solid(x + 1, y) ? 2 : 1;
        tmpO.position.set(x + len / 2, -0.02, y + 0.125 + r * 0.25); tmpO.rotation.set(-Math.PI / 2, 0, 0); tmpO.scale.set(len - 0.012, 0.238, 0.02);
        bt.add('stone', x, y, shade(0x7d5a45, 0.72 + hash(x, y * 4 + r, 1) * 0.4));
      }
      /* Kassettendecke */
      tmpO.position.set(x + 0.5, H + 0.03, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x40302a, 0.8 + hash(x >> 1, y >> 1, 2) * 0.25));
      if (x % 2 === 0) { tmpO.position.set(x, H - 0.06, y + 0.5); tmpO.scale.set(0.13, 0.12, 1.001); bt.add('box', x, y, shade(0x583e30, 0.9)); }
      if (y % 2 === 0) { tmpO.position.set(x + 0.5, H - 0.05, y); tmpO.scale.set(1.001, 0.1, 0.11); bt.add('box', x, y, shade(0x583e30, 0.9)); }
    }

    /* Wand: unten Holztäfelung, oben Tapete */
    function panels(place, f) {
      const wood = shade(0x664636, 0.95), dark = shade(0x4a3429, 0.95);
      place(0, 0.32, 1, 0.64, 0.04, dark, 'box');
      [-0.25, 0.25].forEach((u, i) => place(u, 0.36, 0.4, 0.38, 0.05, shade(0x6f4e3c, 0.85 + hash(f.x * 5 + i, f.y * 5 + f.n[0] * 2 + f.n[1], 5) * 0.2)));
      place(0, 0.06, 1, 0.12, 0.1, wood, 'box');
      place(0, 0.66, 1, 0.05, 0.12, wood, 'box');
      place(0, (0.68 + H) / 2, 1, H - 0.68, 1, shade(0xffffff, 1), 'paper');
      place(0, H - 0.05, 1, 0.1, 0.14, wood, 'box');
    }

    function shelfEnd(place) {
      const wood = shade(0x634535, 0.9);
      place(0, H / 2, 1, H, 0.05, wood, 'box');
      [0.22, 0.72].forEach((v) => place(0, H * (v + 0.02), 0.7, H * 0.42, 0.06, shade(0x6f4e3c, 0.9)));
    }

    function bookPile(bt, f) {
      const u = (hash(f.x, f.y, 91) - 0.5) * 0.5, n = 2 + (hash(f.x, f.y, 92) * 3 | 0);
      for (let i = 0; i < n; i++) {
        tmpO.position.set(f.cx + f.n[0] * 0.2 + f.t[0] * u, 0.025 + i * 0.045, f.cy + f.n[1] * 0.2 + f.t[1] * u);
        tmpO.rotation.set(0, f.ry + (hash(f.x, f.y, 93 + i) - 0.5) * 0.9, 0); tmpO.scale.set(0.2, 0.042, 0.14);
        bt.add('box', f.x, f.y, shade(BOOKS[(hash(f.x, f.y, 97 + i) * 6) | 0], 0.9));
      }
    }

    /* Wandleuchter mit zwei Kerzen */
    function addSconce(f) {
      const g = new T.Group(); g.position.set(f.cx, 1.12, f.cy); g.rotation.y = f.ry; level.add(g);
      mesh(ballGeo, M.gold, g, 0, 0, 0.03, 0.05, 0.08, 0.02);
      mesh(boxGeo, M.gold, g, 0, -0.02, 0.09, 0.018, 0.018, 0.12); mesh(boxGeo, M.gold, g, 0, -0.02, 0.15, 0.2, 0.018, 0.018);
      const flames = [-0.09, 0.09].map(function (u) {
        mesh(cupGeo, M.gold, g, u, 0, 0.15, 0.8); mesh(candleGeo, M.wax, g, u, 0.07, 0.15);
        return flame(g, u, 0.125, 0.15, 0.7);
      });
      const h = halo(0xffb45a, 1.1, 0.75); h.position.set(0, 0.17, 0.16); g.add(h);
      wallGlow(g, 0.2, f.wide, glowSoft);
      const o = { g: g, flames: flames, halo: h, bright: 0.42, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      lightsrc.push({ x: f.cx + f.n[0] * 0.3, y: f.cy + f.n[1] * 0.3, h: 1.35, color: 0xffc088, k: 1.5, seed: o.seed, torch: o });
    }

    function addChandelier(x, y, hall) {
      const g = new T.Group(); g.position.set(x, H - 0.5, y); level.add(g);
      mesh(chainGeo, M.gold, g, 0, 0.27, 0, 1, 0.46, 1);
      const ring = mesh(hoopGeo, M.gold, g); ring.rotation.x = Math.PI / 2;
      [0, Math.PI / 3, -Math.PI / 3].forEach((a) => { const b = mesh(boxGeo, M.gold, g, 0, 0, 0, 0.6, 0.014, 0.014); b.rotation.y = a; });
      mesh(ballGeo, M.gold, g, 0, 0, 0, 0.045);
      const flames = [];
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, u = Math.cos(a) * 0.3, v = Math.sin(a) * 0.3;
        mesh(cupGeo, M.gold, g, u, 0.02, v, 0.7); mesh(candleGeo, M.wax, g, u, 0.08, v);
        flames.push(flame(g, u, 0.135, v, 0.65));
      }
      const h = halo(0xffc070, 1.7, 0.6); h.position.y = 0.16; g.add(h);
      const o = { g: g, flames: flames, halo: h, bright: 0.3, x: x, y: y, seed: 0.1 + hash(x, y, 61) * 9, lit: G.feast ? () => G.feast.light : null };
      torches.push(o);
      lightsrc.push({ x: x, y: y, h: H - 0.35, color: 0xffcc98, k: 2.4, seed: o.seed, torch: o });
      if (hall) {
        /* Kristalle statt Teppich */
        for (let i = 0; i < 12; i++) {
          const a = (i + 0.5) * Math.PI / 6, r = i % 2 ? 0.3 : 0.17;
          mesh(leafGeo, M.crystal, g, Math.cos(a) * r, i % 2 ? -0.07 : -0.13, Math.sin(a) * r, 0.018, 0.04, 0.018);
        }
        mesh(leafGeo, M.crystal, g, 0, -0.17, 0, 0.04, 0.08, 0.04);
        return;
      }
      /* Teppich darunter */
      const rug = mesh(rugGeo, M.rug, level, x, 0.012, y); rug.receiveShadow = true;
    }

    function addPicture(f, i) {
      const g = new T.Group(); g.position.set(f.cx, 1.2, f.cy); g.rotation.y = f.ry; level.add(g);
      mesh(boxGeo, M.gold, g, 0, 0, 0.02, 0.5, 0.6, 0.06);
      mesh(sheetGeo, M.pictures[i % M.pictures.length], g, 0, 0, 0.042, 0.4, 0.5, 1);
      decor.push({ g: g, x: f.cx, y: f.cy });
    }

    /* Fenster mit Mondlicht, das auf den Boden fällt */
    function addWindow(f) {
      const g = new T.Group(); g.position.set(f.cx, 0.74, f.cy); g.rotation.y = f.ry; level.add(g);
      mesh(windowRim, M.wood, g, 0, 0, 0.02); mesh(windowGeo, M.night, g, 0, 0, 0.035);
      mesh(boxGeo, M.wood, g, 0, 0.42, 0.045, 0.03, 0.86, 0.03);
      [0.25, 0.55].forEach((v) => mesh(boxGeo, M.wood, g, 0, v, 0.045, 0.52, 0.025, 0.03));
      mesh(boxGeo, M.wood, g, 0, -0.02, 0.07, 0.68, 0.04, 0.14);
      const h = halo(0x6a90e0, 1.3, 0.28); h.position.set(0, 0.45, 0.12); g.add(h);
      const patch = mesh(windowGeo, M.moon, g, 0, -0.728, 0.25, 1.15, 1.2, 1); patch.rotation.x = Math.PI / 2;
      decor.push({ g: g, x: f.cx, y: f.cy });
    }

    const far = (list, x, y, d) => !list.some((o) => Math.hypot(o.x - x, o.y - y) < d);
    function addChandeliers(solid, hall) {
      const map = G.map, MW = G.MW, MH = G.MH;
      for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
        let open = true;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (solid(x + i, y + j) || map[y + j][x + i] === 'D' || map[y + j][x + i] === 'E' || map[y + j][x + i] === '%') open = false;
        if (open && torches.length < 40 && far(torches.filter((o) => o.flames.length === 6), x + 0.5, y + 0.5, 6.5)) addChandelier(x + 0.5, y + 0.5, hall);
      }
    }

    function decorate(faces, solid) {
      const map = G.map;
      faces.forEach(function (f, i) {
        if (f.kind !== '#' || map[f.y][f.x] !== '.' || solid(f.x + f.n[0], f.y + f.n[1])) return;
        if (!far(torches.filter((o) => o.flames.length === 2), f.cx, f.cy, 0.9) || !far(decor, f.cx, f.cy, 1.5) || decor.length >= 40) return;
        const k = hash(f.x, f.y, 70 + f.n[0] * 2 + f.n[1]);
        if (f.edge && k < 0.45) addWindow(f); else if (k > 0.4) addPicture(f, (hash(f.x, f.y, 80) * 97) | 0);
      });
    }

    /* ---------- Spiegelsaal ---------- */

    function marbleFloor(bt, x, y) {
      tmpO.position.set(x + 0.5, -0.05, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0xb08a40, 0.9));
      /* Schachbrett mit feinen Goldfugen */
      tmpO.position.set(x + 0.5, -0.012, y + 0.5); tmpO.rotation.set(-Math.PI / 2, 0, (hash(x, y, 1) * 4 | 0) * Math.PI / 2); tmpO.scale.set(0.975, 0.975, 1);
      bt.add('marble', x, y, shade((x + y) % 2 ? 0x46588c : 0xaab4cc, 0.9 + hash(x, y, 2) * 0.15));
      tmpO.position.set(x + 0.5, H + 0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x3c4a78, 0.9));
      if (x % 2 === 0) { tmpO.position.set(x, H, y + 0.5); tmpO.scale.set(0.08, 0.08, 1.001); bt.add('box', x, y, shade(0xc09a48, 0.8)); }
      if (y % 2 === 0) { tmpO.position.set(x + 0.5, H + 0.005, y); tmpO.scale.set(1.001, 0.07, 0.08); bt.add('box', x, y, shade(0xc09a48, 0.8)); }
    }

    function marbleWall(place, f) {
      const gold = shade(0xd0a048, 0.95), white = shade(0xb8c4dc, 0.95);
      place(0, H / 2, 1, H, 1, shade(0x8298c4, 0.95), 'marble');
      place(0, 0.12, 1, 0.24, 0.07, shade(0x4a5c90, 1), 'box');
      place(0, 0.255, 1, 0.03, 0.1, gold, 'box');
      place(0, H - 0.06, 1, 0.12, 0.12, white, 'box');
      place(0, H - 0.135, 1, 0.03, 0.14, gold, 'box');
      [-0.465, 0.465].forEach(function (u) { place(u, (0.27 + H - 0.15) / 2, 0.07, H - 0.42, 0.08, white, 'box'); place(u, H - 0.24, 0.07, 0.06, 0.1, gold, 'box'); });
      if (f.mirror) place(0, 0, 1, 1, 1, undefined, 'frame');
    }

    /* Alle Spiegel auf derselben Wandebene teilen sich eine Spiegelung, darum ein Netz pro Ebene. */
    function buildMirrors(faces) {
      const planes = new Map();
      faces.forEach(function (f) {
        if (!f.mirror) return;
        const d = f.n[0] * f.cx + f.n[1] * f.cy, key = f.n.join() + '|' + d;
        if (!planes.has(key)) planes.set(key, { n: f.n, d: d + 0.05, ry: f.ry, spots: [], u: [] });
        const p = planes.get(key);
        p.spots.push([f.cx + f.n[0] * 0.1, f.cy + f.n[1] * 0.1]); p.u.push(f.cx * f.t[0] + f.cy * f.t[1]);
      });
      const src = mirrorGeo.attributes.position;
      planes.forEach(function (p) {
        const pos = [], uv = [];
        p.u.forEach(function (u) {
          for (let i = 0; i < src.count; i++) {
            pos.push(u + src.getX(i), MIRROR_Y + src.getY(i), 0);
            uv.push(src.getX(i) / MIRROR_R / 2 + 0.5, src.getY(i) / (MIRROR_H + MIRROR_R));
          }
        });
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
        p.pane = mesh(g, M.mirror, level, p.n[0] * p.d, 0, p.n[1] * p.d);
        p.pane.rotation.y = p.ry; p.pane.userData.ownGeo = true;
        mirrors.push(p);
      });
    }

    /* Echte Spiegel: höchstens zwei zugleich, denn jeder zeichnet den Saal noch einmal. */
    const reflectors = [], MAX_REFLECT = 2;
    const reflectShader = {
      name: 'Spiegel', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, fog: { value: new T.Color(STYLES.spiegelsaal.fog) }, density: { value: STYLES.spiegelsaal.density } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 q; varying vec2 u; varying float z; void main(){ u = uv; q = textureMatrix * vec4(position, 1.0); vec4 p = modelViewMatrix * vec4(position, 1.0); z = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 color; uniform sampler2D tDiffuse; uniform vec3 fog; uniform float density; varying vec4 q; varying vec2 u; varying float z; void main(){ float s = u.x + u.y * 1.6; float shine = smoothstep(0.75, 0.8, s) * (1.0 - smoothstep(0.95, 1.0, s)) + 0.6 * smoothstep(1.06, 1.08, s) * (1.0 - smoothstep(1.14, 1.16, s)); vec3 c = texture2DProj(tDiffuse, q).rgb * color + vec3(0.012, 0.018, 0.032) + shine * vec3(0.02, 0.026, 0.036); float f = 1.0 - exp(-density * density * z * z); gl_FragColor = vec4(mix(c, fog, f), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
    };
    function addReflector() {
      const r = new T.Reflector(mirrorGeo, { textureWidth: 1024, textureHeight: 576, color: 0xe6eeff, shader: reflectShader });
      const draw = r.onBeforeRender;
      r.onBeforeRender = function (a, b, cam) {
        if (cam !== camera) return;
        /* Im Spiegelbild: andere Spiegel einfach, und das Kind ist auch in der Ego-Sicht zu sehen. */
        const on = reflectors.filter((o) => o.visible && o !== r), third = hero.g.visible, lampPos = lamp.g.position.clone();
        on.forEach((o) => { o.visible = false; o.userData.plane.pane.visible = true; });
        hero.g.visible = shadowDisc.visible = true;
        if (!third) lamp.g.position.set(G.px + G.dirX * 0.175 - G.dirY * 0.125, 0.25, G.py + G.dirY * 0.175 + G.dirX * 0.125);
        draw.call(r, a, b, cam);
        on.forEach((o) => { o.visible = true; o.userData.plane.pane.visible = false; });
        hero.g.visible = shadowDisc.visible = third;
        lamp.g.position.copy(lampPos); lamp.g.updateMatrixWorld(true);
      };
      r.visible = false; scene.add(r); reflectors.push(r);
    }
    function pickMirrors() {
      if (!mirrors.length) return;
      const c = camera.position, real = quality === 'hoch';
      while (real && reflectors.length < MAX_REFLECT) addReflector();
      const best = !real ? [] : mirrors.filter((p) => p.n[0] * c.x + p.n[1] * c.z > p.d + 0.02).map(function (p) {
        let k = 99;
        p.spots.forEach(function (s) {
          const dx = s[0] - c.x, dy = s[1] - c.z, d = Math.hypot(dx, dy);
          if (d < k && dx * G.dirX + dy * G.dirY > d * 0.45 && clearLine(G.px, G.py, s[0], s[1])) k = d;
        });
        return { p: p, k: k };
      }).filter((o) => o.k < 12).sort((a, b) => a.k - b.k).slice(0, MAX_REFLECT);
      mirrors.forEach((p) => { p.pane.visible = true; });
      reflectors.forEach(function (r, i) {
        r.visible = !!best[i];
        if (!best[i]) return;
        const p = best[i].p;
        r.geometry = p.pane.geometry; r.position.copy(p.pane.position); r.rotation.y = p.ry;
        r.userData.plane = p; p.pane.visible = false;
      });
    }
    /* Rundbild des Saals für die einfachen Spiegel: beim Start und noch einmal, wenn alle Lichter brennen. */
    function takeProbe() {
      if (!probeAt || (probeAt === 1 && G.time < 1.2)) return;
      probeAt--;
      const hide = [hero.g, lamp.g, funki.g, funki.oh, ...funki.zzz, beam, shadowDisc, dust].concat(mirrors.map((p) => p.pane), reflectors).filter((o) => o.visible);
      hide.forEach((o) => { o.visible = false; });
      probeCam.position.set(G.px, 0.9, G.py);
      probeCam.update(renderer, scene);
      hide.forEach((o) => { o.visible = true; });
    }

    /* ---------- Schlossgarten ---------- */

    const GREENS = [0x3f7a42, 0x356e3c, 0x4c8a48, 0x2f6240], BLOOMS = [0xe878a8, 0xf0e8f4, 0xf0c050, 0xb088e0];
    const clump = function (bt, x, y, px, py, pz, sx, sy, sz, seed, color) {
      tmpO.position.set(px, py, pz); tmpO.rotation.set(hash(x, y, seed) * 3, hash(x, y, seed + 1) * 6, 0); tmpO.scale.set(sx, sy, sz);
      bt.add('leaf', x, y, color || shade(GREENS[(hash(x, y, seed + 2) * 4) | 0], 0.75 + hash(x, y, seed + 3) * 0.4));
    };

    function lawn(bt, x, y, solid) {
      if (G.map[y][x] === '.' && flyHome.length < FLIES && hash(x, y, 300) < 0.6) flyHome.push({ x: x + 0.5, y: y + 0.5, s: hash(x, y, 301) });
      tmpO.position.set(x + 0.5, -0.03, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x3f6a3c, 0.88 + hash(x, y, 1) * 0.14));
      /* Trittsteine */
      if (hash(x, y, 2) < 0.6) for (let i = 0; i < 2; i++) {
        tmpO.position.set(x + 0.28 + i * 0.42 + hash(x, y, 3 + i) * 0.08, 0.002, y + 0.25 + hash(x, y, 5 + i) * 0.5);
        tmpO.rotation.set(0, hash(x, y, 7 + i) * 3, 0); tmpO.scale.set(0.17 + hash(x, y, 9 + i) * 0.05, 0.014, 0.14);
        bt.add('leaf', x, y, shade(0x8a94a8, 0.75 + hash(x, y, 11 + i) * 0.25));
      }
      for (let i = 0; i < 12; i++) {
        tmpO.position.set(x + hash(x, y, 20 + i), 0, y + hash(x, y, 40 + i));
        tmpO.rotation.set((hash(x, y, 60 + i) - 0.5) * 0.7, i, (hash(x, y, 80 + i) - 0.5) * 0.7); tmpO.scale.set(0.011, 0.05 + hash(x, y, 100 + i) * 0.06, 0.011);
        bt.add('blade', x, y, shade(0x5c9a4c, 0.75 + hash(x, y, 120 + i) * 0.4));
      }
      if (hash(x, y, 140) < 0.35) for (let i = 0; i < 3; i++) {
        const a = x + 0.15 + hash(x, y, 141 + i) * 0.7, b = y + 0.15 + hash(x, y, 145 + i) * 0.7;
        tmpO.position.set(a, 0, b); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.007, 0.1, 0.007); bt.add('blade', x, y, shade(0x5c9a4c, 0.9));
        clump(bt, x, y, a, 0.095, b, 0.024, 0.017, 0.024, 150 + i * 4, shade(BLOOMS[(hash(x, y, 149) * 4) | 0], 1));
      }
      /* Pilze am Heckenrand */
      const side = DIRS.find((d) => solid(x + d[0], y + d[1]));
      if (side && hash(x, y, 170) < 0.16) for (let i = 0; i < 3; i++) {
        const k = 1 - i * 0.25, a = x + 0.5 + side[0] * 0.3 + side[1] * (i - 1) * 0.12, b = y + 0.5 + side[1] * 0.3 + side[0] * (i - 1) * 0.12;
        tmpO.position.set(a, 0.04 * k, b); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.03 * k, 0.08 * k, 0.03 * k); bt.add('box', x, y, shade(0xe8dcc8, 1));
        clump(bt, x, y, a, 0.09 * k, b, 0.06 * k, 0.035 * k, 0.06 * k, 180 + i * 4, shade(0xd04a3c, 1));
      }
    }

    function hedge(place, f) {
      const s = (f.n[0] * 2 + f.n[1] + 3) * 500, r = (i) => hash(f.x, f.y, s + i), roses = r(99) < 0.3 ? BLOOMS[(r(98) * 4) | 0] : 0;
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) {
        const k = j * 5 + i, size = 0.12 + r(k + 140) * 0.07;
        place(-0.4 + i * 0.2 + (r(k) - 0.5) * 0.16, 0.07 + j * 0.235 + (r(k + 180) - 0.5) * 0.14, size, size * (0.8 + r(k + 220) * 0.4), 0.045 + r(k + 260) * 0.05,
          shade(GREENS[(r(k + 300) * 4) | 0], 0.66 + j * 0.045 + r(k + 340) * 0.26), 'leaf', r(k + 380) * 6);
      }
      if (roses) for (let i = 0; i < 7; i++) {
        const u = (r(80 + i) - 0.5) * 0.85, v = 0.25 + r(88 + i) * 1.1;
        place(u, v, 0.045, 0.045, 0.115, shade(roses, 1), 'leaf'); place(u, v, 0.016, 0.016, 0.135, shade(0xffe08a, 1), 'leaf');
      }
    }

    /* Bäume wachsen aus der Hecke und stehen dahinter. Sie versperren nie den Weg. */
    function plantTrees(bt, at, boxes) {
      for (let y = -2; y <= G.MH + 1; y++) for (let x = -2; x <= G.MW + 1; x++) {
        const outside = x < 0 || y < 0 || x >= G.MW || y >= G.MH;
        if (at(x, y) !== '#' || hash(x, y, 400) > (outside ? 0.3 : 0.12)) continue;
        if (!outside && (!boxes.has(x + ',' + y) || DIRS.some((d) => 'DE%'.indexOf(at(x + d[0], y + d[1])) >= 0))) continue;
        const top = 2.1 + hash(x, y, 401) * 0.5, big = outside ? 1.25 : 1;
        tmpO.position.set(x + 0.5, top / 2, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.13, top, 0.13);
        bt.add('box', x, y, shade(0x6a4a34, 0.8));
        for (let i = 0; i < 6; i++) {
          const a = i * 1.26, w = i === 5 ? 0 : 0.27 * big, z = (0.32 + hash(x, y, 410 + i) * 0.1) * big;
          clump(bt, x, y, x + 0.5 + Math.cos(a) * w, top + (i === 5 ? 0.35 : (i % 2) * 0.16) * big, y + 0.5 + Math.sin(a) * w, z, z * 0.85, z, 420 + i * 4);
        }
      }
    }

    function addLampPost(f) {
      const g = new T.Group(); g.position.set(f.cx, 0, f.cy); g.rotation.y = f.ry; level.add(g);
      mesh(poleGeo, M.iron, g, 0, 0.55, 0.16); mesh(cupGeo, M.iron, g, 0, 1.09, 0.16, 1.3); mesh(cupGeo, M.iron, g, 0, 0.02, 0.16, 1.4);
      mesh(glassGeo, M.glass, g, 0, 1.17, 0.16); mesh(roofGeo, M.iron, g, 0, 1.27, 0.16);
      const h = halo(0xffc468, 1.2, 0.7); h.position.set(0, 1.17, 0.17); g.add(h);
      const o = { g: g, flames: [], halo: h, bright: 0.6, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      lightsrc.push({ x: f.cx + f.n[0] * 0.34, y: f.cy + f.n[1] * 0.34, h: 1.2, color: 0xffbc70, k: 4, seed: o.seed, torch: o });
    }

    /* ---------- Schlossküche ---------- */

    const jarGeo = cyl(0.5, 0.5, 1, 10), FOOD = [0xc04a3c, 0xd89a3a, 0x7a9c50, 0xa8629c, 0xd8c8a0];
    function kitchenFloor(bt, x, y, solid) {
      tmpO.position.set(x + 0.5, -0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x4a2c20, 1));
      for (let i = 0; i < 4; i++) {
        tmpO.position.set(x + 0.25 + (i % 2) * 0.5, -0.02, y + 0.25 + (i >> 1) * 0.5); tmpO.rotation.set(-Math.PI / 2, 0, 0); tmpO.scale.set(0.485, 0.485, 0.02);
        bt.add('stone', x, y, shade(((i % 2) + (i >> 1)) % 2 ? 0xa85c40 : 0xbc7450, 0.75 + hash(x * 2 + i % 2, y * 2 + (i >> 1), 1) * 0.28));
      }
      /* Helle Decke mit dunklen Balken */
      tmpO.position.set(x + 0.5, H + 0.03, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1);
      bt.add('box', x, y, shade(0x9a7e5e, 0.85));
      [0.25, 0.75].forEach((v) => { tmpO.position.set(x + 0.5, H - 0.05, y + v); tmpO.scale.set(1.001, 0.1, 0.11); bt.add('box', x, y, shade(0x5c3c28, 0.9 + hash(0, y * 2 + v, 3) * 0.2)); });
      /* Mehlsäcke und Äpfel in den Ecken */
      const a = DIRS.slice(0, 1).concat(DIRS.slice(2, 3)).find((d) => solid(x + d[0], y)), b = [DIRS[1], DIRS[3]].find((d) => solid(x, y + d[1]));
      if (!a || !b || G.map[y][x] !== '.' || hash(x, y, 310) > 0.6) return;
      const cx = x + 0.5 + a[0] * 0.33, cy = y + 0.5 + b[1] * 0.33;
      if (hash(x, y, 311) < 0.5) {
        clump(bt, x, y, cx, 0.1, cy, 0.13, 0.13, 0.12, 312, shade(0xd8c4a0, 1)); clump(bt, x, y, cx, 0.24, cy, 0.05, 0.06, 0.05, 316, shade(0xc4ac84, 1));
      } else {
        tmpO.position.set(cx, 0.06, cy); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.26, 0.12, 0.26); bt.add('box', x, y, shade(0x7a5232, 1));
        for (let i = 0; i < 5; i++) clump(bt, x, y, cx + (hash(x, y, 320 + i) - 0.5) * 0.17, 0.14, cy + (hash(x, y, 326 + i) - 0.5) * 0.17, 0.045, 0.045, 0.045, 332 + i * 4, shade(i % 3 ? 0xc8403a : 0x8cb04a, 1));
      }
    }

    function kitchenWall(place, f) {
      const wood = shade(0x74492c, 0.95);
      place(0, H / 2, 1, H, 0.02, shade(0xcaa878, 0.9 + hash(f.x, f.y, 4) * 0.06), 'box');
      place(0, 0.46, 1, 0.8, 1, shade(0xffffff, 0.92), 'tiles');
      place(0, 0.04, 1, 0.08, 0.08, wood, 'box'); place(0, 0.87, 1, 0.05, 0.1, wood, 'box'); place(0, H - 0.05, 1, 0.1, 0.12, wood, 'box');
    }

    /* Vorratsregal mit Gläsern und Broten */
    function pantry(place, nx, ny, d) {
      const wood = shade(0x7a5234, 0.9), rows = 4, step = (H - 0.06) / rows;
      place(0, H / 2, 1, H, 0.02, shade(0x3a2618, 1), 'box');
      for (let i = 0; i <= rows; i++) place(0, 0.03 + i * step, 1, 0.045, 0.22, wood, 'box');
      [-0.48, 0.48].forEach((u) => place(u, H / 2, 0.05, H, 0.22, wood, 'box'));
      for (let r = 0; r < rows; r++) for (let i = 0; i < 5; i++) {
        const s = r * 5 + i + (d[0] * 3 + d[1]) * 50 + 200, k = hash(nx, ny, s), u = -0.36 + i * 0.18, v = 0.055 + r * step;
        if (k < 0.12) continue;
        if (k > 0.8) { place(u, v + 0.06, 0.09, 0.06, 0.1, shade(0xc8864a, 0.95), 'leaf'); continue; }
        const h = 0.17 + hash(nx, ny, s + 400) * 0.1;
        place(u, v + h / 2, 0.13, h, 0.19, shade(FOOD[(hash(nx, ny, s + 800) * 5) | 0], 0.95), 'jar'); place(u, v + h + 0.015, 0.11, 0.035, 0.17, shade(0xe8dcc0, 0.9), 'jar');
      }
    }

    /* Gemauerter Herd mit Feuer. Er gibt Licht wie eine Fackel. */
    const stones = {}, toon4 = (c) => stones[c] || (stones[c] = toon(c));
    function addOven(f) {
      const g = new T.Group(), brick = toon4(0x8e5844), pale = toon4(0xa87a60); g.position.set(f.cx, 0, f.cy); g.rotation.y = f.ry; level.add(g);
      mesh(boxGeo, brick, g, 0, 0.15, 0.1, 0.86, 0.3, 0.2);
      [-0.33, 0.33].forEach((u) => mesh(boxGeo, brick, g, u, 0.5, 0.1, 0.2, 0.42, 0.2));
      mesh(boxGeo, pale, g, 0, 0.76, 0.11, 0.9, 0.12, 0.24); mesh(boxGeo, brick, g, 0, (0.8 + H) / 2, 0.07, 0.5, H - 0.8, 0.14);
      mesh(boxGeo, M.dark, g, 0, 0.5, 0.03, 0.47, 0.42, 0.02); mesh(boxGeo, M.ember, g, 0, 0.31, 0.1, 0.36, 0.02, 0.1);
      [-0.08, 0.07].forEach((u) => { const l = mesh(stickGeo, M.wood, g, u, 0.335, 0.11, 1.3); l.rotation.z = Math.PI / 2 + u; });
      const flames = [-0.11, 0, 0.11].map((u, i) => flame(g, u, 0.35, 0.1, i === 1 ? 1.35 : 1));
      mesh(ballGeo, M.copper, g, 0.27, 0.87, 0.11, 0.085, 0.07, 0.085); mesh(ballGeo, M.copper, g, 0.27, 0.94, 0.11, 0.018);
      const h = halo(0xff9a48, 0.95, 0.4); h.position.set(0, 0.45, 0.22); g.add(h);
      const o = { g: g, flames: flames, halo: h, bright: 0.4, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      lightsrc.push({ x: f.cx + f.n[0] * 0.36, y: f.cy + f.n[1] * 0.36, h: 0.8, color: 0xffb880, k: 2.4, seed: o.seed, torch: o });
    }

    /* Kupferpfannen, Knoblauch und Kräuter an der Wand, dazu Fenster am Rand */
    function furnish(faces, solid) {
      faces.forEach(function (f) {
        if (f.kind !== '#' || G.map[f.y][f.x] !== '.' || solid(f.x + f.n[0], f.y + f.n[1])) return;
        if (!far(torches, f.cx, f.cy, 0.9) || !far(decor, f.cx, f.cy, 1.3) || decor.length >= 40) return;
        const k = hash(f.x, f.y, 70 + f.n[0] * 2 + f.n[1]);
        if (f.edge && k < 0.25) { addWindow(f); return; }
        const g = new T.Group(); g.position.set(f.cx, 0, f.cy); g.rotation.y = f.ry; level.add(g);
        mesh(boxGeo, M.iron, g, 0, 1.6, 0.07, 0.8, 0.025, 0.025);
        [-0.27, 0, 0.27].forEach(function (u, i) {
          if (k < 0.65) {
            const r = 0.1 + 0.025 * ((i + 1) % 2);
            mesh(boxGeo, M.wood, g, u, 1.5, 0.07, 0.022, 0.2, 0.016); mesh(ballGeo, M.copper, g, u, 1.4 - r, 0.06, r, r, 0.035); mesh(ballGeo, fur(0xf0a060), g, u, 1.4 - r, 0.082, r * 0.72, r * 0.72, 0.02);
          } else for (let j = 0; j < 4; j++) {
            if (i === 1) mesh(ballGeo, fur(0xeee2cc), g, u + (j % 2 ? 0.025 : -0.025), 1.5 - j * 0.07, 0.07, 0.04, 0.036, 0.036);
            else { const l = mesh(leafGeo, fur(j % 2 ? 0x5c8c44 : 0x78a850), g, u + (j - 1.5) * 0.035, 1.46, 0.07, 0.03, 0.13, 0.025); l.rotation.z = (j - 1.5) * 0.2; }
          }
        });
        decor.push({ g: g, x: f.cx, y: f.cy });
      });
    }

    /* ---------- Kristallhöhle ---------- */

    const ROCKS = [0x6a6294, 0x5a5484, 0x787098, 0x504a78];
    const rock = (x, y, s, k) => shade(ROCKS[(hash(x, y, s) * 4) | 0], k * (0.8 + hash(x, y, s + 1) * 0.35));
    /* Liegende Platte: nur um die Hochachse gedreht, sonst steht sie schräg wie eine Scherbe. */
    function plate(bt, x, y, px, py, pz, w, h, seed, color) {
      tmpO.position.set(px, py, pz); tmpO.rotation.set(0, hash(x, y, seed) * 6, 0); tmpO.scale.set(w, h, w); bt.add('leaf', x, y, color);
    }
    function caveFloor(bt, x, y, solid) {
      if (G.map[y][x] === '.' && flyHome.length < FLIES && hash(x, y, 300) < 0.4) flyHome.push({ x: x + 0.5, y: y + 0.5, s: hash(x, y, 301) });
      tmpO.position.set(x + 0.5, -0.04, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1); bt.add('box', x, y, shade(0x4c466c, 0.9));
      for (let i = 0; i < 4; i++) plate(bt, x, y, x + 0.25 + (i % 2) * 0.5, -0.02, y + 0.25 + (i >> 1) * 0.5, 0.28 + hash(x, y, 20 + i) * 0.08, 0.035, 30 + i, rock(x, y, 50 + i * 2, 0.85));
      tmpO.position.set(x + 0.5, H + 0.06, y + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, 0.06, 1); bt.add('box', x, y, shade(0x342e52, 1));
      for (let i = 0; i < 3; i++) plate(bt, x, y, x + hash(x, y, 60 + i), H + 0.02, y + hash(x, y, 64 + i), 0.36, 0.12, 70 + i, rock(x, y, 84 + i * 2, 0.6));
      /* Tropfsteine, kurz genug, dass die Kamera darunter durchpasst */
      for (let i = 0; i < 3; i++) if (hash(x, y, 92 + i) < 0.6) {
        tmpO.position.set(x + 0.15 + hash(x, y, 96 + i) * 0.7, H, y + 0.15 + hash(x, y, 100 + i) * 0.7); tmpO.rotation.set(Math.PI, i, 0); tmpO.scale.set(0.05, 0.16 + hash(x, y, 104 + i) * 0.2, 0.05);
        bt.add('blade', x, y, rock(x, y, 108 + i * 2, 0.95));
      }
      /* Kleine Kristalle am Rand */
      const side = DIRS.find((d) => solid(x + d[0], y + d[1]));
      if (side && hash(x, y, 120) < 0.3) for (let i = 0; i < 3; i++) {
        tmpO.position.set(x + 0.5 + side[0] * 0.36 + side[1] * (i - 1) * 0.09, 0.05, y + 0.5 + side[1] * 0.36 + side[0] * (i - 1) * 0.09);
        tmpO.rotation.set((i - 1) * 0.3 * side[0], 0, (i - 1) * 0.3); tmpO.scale.set(0.026, i === 1 ? 0.12 : 0.075, 0.026);
        bt.add('gem' + ((hash(x, y, 121) * 3) | 0), x, y);
      }
    }

    function rocks(place, f) {
      const s = (f.n[0] * 2 + f.n[1] + 3) * 500, r = (i) => hash(f.x, f.y, s + i);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
        const k = j * 4 + i, w = 0.2 + r(k + 40) * 0.08;
        place(-0.39 + i * 0.26 + (r(k) - 0.5) * 0.1, 0.12 + j * H / 5 + (r(k + 20) - 0.5) * 0.12, w, w * 1.1, 0.07 + r(k + 60) * 0.08, rock(f.x * 5 + i, f.y * 5 + j, s + 80, 0.75 + j * 0.04), 'leaf', r(k + 100) * 6);
      }
      if (r(130) > 0.4) return;
      const u = (r(131) - 0.5) * 0.5, v = 0.5 + r(132) * 0.9, kind = 'gem' + ((r(133) * 3) | 0);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45; place(u - Math.sin(a) * 0.13, v + Math.cos(a) * 0.13, 0.04, i === 2 ? 0.22 : 0.15, 0.2, undefined, kind, a); }
    }

    /* Grosse Kristallgruppe als Lichtquelle */
    function addCrystals(f) {
      const g = new T.Group(), c = (hash(f.x, f.y, 63) * 3) | 0; g.position.set(f.cx, 0, f.cy); g.rotation.y = f.ry; level.add(g);
      [[0, 0.3, 0.16, 0.075, 0.42, 0], [-0.15, 0.2, 0.17, 0.055, 0.28, 0.35], [0.16, 0.22, 0.16, 0.06, 0.31, -0.32], [-0.06, 0.12, 0.25, 0.04, 0.17, 0.2], [0.09, 0.1, 0.26, 0.036, 0.15, -0.25]].forEach(function (p) {
        const m = mesh(gemGeo, M['gem' + c], g, p[0], p[1], p[2], p[3], p[4], p[3]); m.rotation.z = p[5];
      });
      const h = halo(GEMS[c], 1.5, 0.5); h.position.set(0, 0.4, 0.2); g.add(h);
      const o = { g: g, flames: [], halo: h, steady: true, bright: 0.45, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      /* steady: Kristalle leuchten ruhig und flackern nicht. */
      lightsrc.push({ x: f.cx + f.n[0] * 0.4, y: f.cy + f.n[1] * 0.4, h: 0.75, color: GEMS[c], k: 4, seed: 0, steady: true, torch: o });
    }

    /* ---------- Keller ---------- */

    /* Mauersteine im Verband. left, right: Die Wand geht dort gerade weiter. */
    function bricks(place, f, left, right) {
      const rows = 5, rh = H / rows, along = f.x * f.t[0] + f.y * f.t[1];
      const line = (f.n[0] * 3 + f.n[1] * 5 + 9) * 7 + (f.t[0] ? f.y : f.x) * 131;
      for (let r = 0; r < rows; r++) {
        const row = r % 2 ? (left ? [] : [[-0.5, -0.25]]).concat([[-0.25, 0.25]], right ? [[0.25, 0.75]] : [[0.25, 0.5]]) : [[-0.5, 0], [0, 0.5]];
        row.forEach(function (b, i) {
          const hx = along * 4 + i, hy = r + line, moss = r < 2 && hash(hx, hy, 6) < 0.14;
          place((b[0] + b[1]) / 2, (r + 0.5) * rh, b[1] - b[0] - 0.018, rh - 0.018, 0.035 + hash(hx, hy, 4) * 0.045,
            shade(moss ? 0x64786c : hash(hx, hy, 7) < 0.2 ? 0x7d7896 : 0x7c86a8, 0.78 + hash(hx, hy, 5) * 0.34));
        });
      }
    }

    /* Steinbogen an Türen, am Ausgang und wo ein Durchgang beginnt */
    function arches(bt, at, solid, x, y) {
      const c = at(x, y), sideX = solid(x - 1, y) && solid(x + 1, y), sideY = solid(x, y - 1) && solid(x, y + 1);
      const tunnelX = (ay) => solid(x - 1, ay) && solid(x + 1, ay), tunnelY = (ax) => solid(ax, y - 1) && solid(ax, y + 1);
      let begins = false;
      if (sideX && !solid(x, y - 1) && !solid(x, y + 1)) begins = !(tunnelX(y - 1) && tunnelX(y + 1));
      else if (sideY && !solid(x - 1, y) && !solid(x + 1, y)) begins = !(tunnelY(x - 1) && tunnelY(x + 1));
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some((d) => at(x + d[0], y + d[1]) === 'B')) begins = false;
      if (!begins && c !== 'D' && c !== 'E' && c !== 'X') return;
      /* turn: 90 Grad, wenn der Durchgang entlang x läuft */
      const alongX = sideX ? false : sideY ? true : !(solid(x, y - 1) || solid(x, y + 1));
      const turn = alongX ? Math.PI / 2 : 0;
      tmpO.position.set(x + 0.5, 0, y + 0.5); tmpO.rotation.set(0, turn, 0); tmpO.scale.set(1, 1, 1);
      bt.add('arch', x, y, new T.Color(style.arch));
      const garden = style === STYLES.schlossgarten;
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const a = Math.PI * (i + 0.5) / 9, rr = ARCH_R + 0.055, u = Math.cos(a) * rr;
        tmpO.position.set(x + 0.5 + Math.cos(turn) * u + Math.sin(turn) * s * 0.18, ARCH_Y + Math.sin(a) * rr, y + 0.5 - Math.sin(turn) * u + Math.cos(turn) * s * 0.18);
        tmpO.rotation.set(0, turn, 0); tmpO.rotateZ(a - Math.PI / 2); tmpO.scale.set(0.15, i === 4 ? 0.17 : 0.12, i === 4 ? 0.09 : 0.06);
        if (garden) {
          /* Rosenbogen */
          tmpO.scale.set(0.11, 0.08, 0.09); bt.add('leaf', x, y, shade(style.stone, 0.8 + hash(x * 9 + i, y, 8) * 0.35));
          if (i % 2 === 0) { tmpO.translateZ(s * 0.08); tmpO.scale.set(0.045, 0.045, 0.035); bt.add('leaf', x, y, shade(BLOOMS[i % 4 ? 1 : 0], 1)); }
          continue;
        }
        bt.add('box', x, y, shade(style.stone, 0.85 + hash(x * 9 + i, y, 8) * 0.25));
      }
      if (c === 'D') addDoor(x, y, turn);
      if (c === 'E') addGate(x, y, turn);
      if (c === 'X') addLightGate(x, y, turn);
    }

    /* Schatztruhe: Der Deckel klappt auf, ein Stern steigt heraus und verschwindet. Danach ist sie leer. */
    const lidGeo = cyl(0.11, 0.11, 0.34, 14); lidGeo.rotateZ(Math.PI / 2);
    function addChest(it) {
      const g = new T.Group(), d = DIRS.find((o) => !G.isSolid(Math.floor(it.x) + o[0], Math.floor(it.y) + o[1])) || [0, 1];
      g.position.set(it.x, 0, it.y); g.rotation.y = Math.atan2(d[0], d[1]); level.add(g);
      mesh(boxGeo, M.wood, g, 0, 0.08, 0, 0.34, 0.16, 0.22); mesh(boxGeo, M.trim, g, 0, 0.152, 0, 0.35, 0.02, 0.23);
      const inside = mesh(boxGeo, M.star, g, 0, 0.155, 0, 0.29, 0.03, 0.17);
      const lid = new T.Group(); lid.position.set(0, 0.165, -0.11); g.add(lid);
      mesh(lidGeo, M.wood, lid, 0, 0, 0.11, 1, 0.75, 1);
      [-0.11, 0.11].forEach(function (u) { mesh(boxGeo, M.trim, g, u, 0.08, 0, 0.03, 0.165, 0.23); mesh(lidGeo, M.trim, lid, u, 0, 0.11, 0.09, 0.8, 1.04); });
      mesh(boxGeo, M.trim, lid, 0, -0.01, 0.225, 0.06, 0.07, 0.02); mesh(ballGeo, M.dark, lid, 0, -0.015, 0.236, 0.01);
      const star = mesh(starGeo, M.star, g, 0, 0.2, 0, 0.07);
      g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      const h = halo(0xffd250, 0.9, 0.2); h.position.y = 0.22; g.add(h);
      itemObjs.push({ g: g, it: it, lid: lid, star: star, inside: inside, halo: h });
    }
    function poseChest(o, t) {
      const k = o.it.taken ? clamp((t - o.it.opened) / 0.7, 0, 1) : 0, e = k * k * (3 - 2 * k);
      const gone = o.it.taken ? clamp((t - o.it.opened - 1.6) / 0.8, 0, 1) : 0;
      o.lid.rotation.x = -1.9 * e; o.inside.visible = k > 0 && gone < 1; o.star.visible = k > 0.2 && gone < 1;
      o.star.position.y = 0.2 + 0.26 * e + 0.35 * gone * gone + 0.02 * Math.sin(t * 3); o.star.rotation.y = t * 1.6 + gone * 6;
      o.star.scale.setScalar(0.07 * (1 - gone) + 0.001);
      o.halo.material.opacity = (0.18 + 0.08 * Math.sin(t * 2.5) + 0.4 * e) * (1 - gone);
    }

    /* ---------- Fundstücke ---------- */

    const gemGeo = new T.OctahedronGeometry(1), potGeo = cyl(0.075, 0.052, 0.1, 12);
    function addFind(it) {
      const g = new T.Group(), hex = (it.find.rgb[0] << 16) | (it.find.rgb[1] << 8) | it.find.rgb[2]; g.position.set(it.x, 0, it.y); level.add(g);
      const mat = own(toon(hex, { emissive: hex, emissiveIntensity: 0.45 })), h = halo(hex, 0.7, 0.4), o = { it: it, g: g };
      if (it.type === 'M') {
        [[0, 0.16, 0, 0.055, 0.15], [0.07, 0.09, 0.03, 0.034, 0.09], [-0.055, 0.08, 0.05, 0.03, 0.08], [0.01, 0.07, -0.07, 0.03, 0.07]].forEach(function (c, i) {
          const m = mesh(gemGeo, mat, g, c[0], c[1], c[2], c[3], c[4], c[3]); m.rotation.z = -c[0] * 4; m.rotation.x = c[2] * 4;
        });
        h.position.y = 0.16; g.add(h);
        o.pose = function (t) { g.visible = !it.taken; g.rotation.y = t * 0.5 + it.seed; g.position.y = 0.05 + 0.02 * Math.sin(t * 2 + it.seed); mat.emissiveIntensity = 0.45 + 0.2 * Math.sin(t * 3 + it.seed); };
      } else if (it.type === 'L') {
        const stem = own(toon(0x4c9a48)), clay = own(toon(0xa8582c)), top = new T.Group(); top.position.y = 0.27; g.add(top);
        mesh(potGeo, clay, g, 0, 0.05, 0); mesh(potGeo, clay, g, 0, 0.1, 0, 1.12, 0.2, 1.12); mesh(shaftGeo, stem, g, 0, 0.185, 0, 0.7, 1.15, 0.7);
        [-1, 1].forEach((s) => { const l = mesh(ballGeo, stem, g, s * 0.04, 0.16, 0, 0.04, 0.008, 0.018); l.rotation.z = s * 0.5; });
        const petals = [];
        for (let i = 0; i < 7; i++) {
          const turn = new T.Group(), leaf = new T.Group(); turn.rotation.y = i * Math.PI * 2 / 7; top.add(turn); turn.add(leaf); petals.push(leaf);
          mesh(ballGeo, mat, leaf, 0, 0.05, 0, 0.012, 0.055, 0.03);
        }
        mesh(ballGeo, M.star, top, 0, 0.012, 0, 0.026, 0.02, 0.026);
        h.position.y = 0.3; g.add(h);
        o.pose = function (t) {
          const k = it.prog, e = k * k * (3 - 2 * k);
          petals.forEach((l) => { l.rotation.z = -0.02 - 1.15 * e; });
          top.scale.setScalar(0.7 + 0.6 * e); top.rotation.z = 0.08 * Math.sin(t * 1.4 + it.seed);
          mat.emissiveIntensity = 0.12 + 0.5 * e; h.material.opacity = 0.08 + 0.5 * e; h.scale.setScalar(0.5 + 0.6 * e);
        };
      } else {
        const fly = new T.Group(), pale = own(toon(hex, { emissive: 0xffffff, emissiveIntensity: 0.3 })); g.add(fly); fly.add(h); h.scale.setScalar(0.5);
        mesh(ballGeo, M.dark, fly, 0, 0, 0, 0.05, 0.011, 0.011);
        const wings = [-1, 1].map(function (s) {
          const w = new T.Group(); fly.add(w);
          mesh(ballGeo, mat, w, 0.018, 0, s * 0.05, 0.042, 0.005, 0.048); mesh(ballGeo, mat, w, -0.028, 0, s * 0.036, 0.03, 0.005, 0.034);
          mesh(ballGeo, pale, w, 0.02, 0.003, s * 0.058, 0.016, 0.005, 0.018);
          return w;
        });
        o.pose = function (t) {
          const s = t + it.seed;
          g.visible = !it.taken; g.position.set(it.x + 0.12 * Math.sin(s * 1.7), 0.6 + 0.06 * Math.sin(s * 3), it.y + 0.12 * Math.cos(s * 2.1));
          fly.rotation.y = s * 0.8; fly.rotation.z = 0.35;
          wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (0.25 + 0.75 * Math.sin(s * 11)); });
        };
      }
      g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      itemObjs.push(o);
    }

    /* Feier für einen neuen Freund: ein Lichtring am Boden und Sterne, die herausfliegen. Immer dieselben Teile. */
    const party = (function () {
      const g = new T.Group(); g.visible = false; scene.add(g);
      const mat = glow(0xffffff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
      const ring = mesh(new T.TorusGeometry(1, 0.035, 8, 40), mat, g); ring.rotation.x = Math.PI / 2;
      const sparks = [];
      for (let i = 0; i < 16; i++) sparks.push(mesh(starGeo, M.star, g));
      return { g: g, ring: ring, mat: mat, sparks: sparks };
    })();
    function poseParty(t) {
      const gh = G.ghosts.reduce((a, b) => (b.joy < (a ? a.joy : 1) ? b : a), null);
      party.g.visible = !!gh;
      if (!gh) return;
      const j = gh.joy, out = 1 - (1 - j) * (1 - j);
      party.g.position.set(gh.x, 0, gh.y);
      party.ring.position.y = 0.04 + 0.3 * out; party.ring.scale.set(0.2 + 0.75 * out, 0.2 + 0.75 * out, 1);
      party.mat.color.setHex(GHOST_COL[gh.type]); party.mat.opacity = 0.8 * (1 - j);
      party.sparks.forEach(function (m, i) {
        const a = i * 2.4, r = (0.35 + 0.4 * hash(i, 1, 5)) * out;
        m.position.set(Math.cos(a) * r, 0.35 + (0.5 + 0.6 * hash(i, 2, 5)) * Math.sin(Math.PI * Math.min(1, j * 0.85)), Math.sin(a) * r);
        m.rotation.set(0, t * 3 + i, t * 2 + i); m.scale.setScalar(0.045 * (1 - j * j) + 0.001);
      });
    }

    function addItem(it) {
      if (it.find) { addFind(it); return; }
      if (it.type === 'T') { addChest(it); return; }
      const g = new T.Group(); g.position.set(it.x, 0.24, it.y); level.add(g);
      const s = new T.Group(); g.add(s);
      if (it.type === 'K') {
        mesh(ringGeo, M.gold, s, 0, 0.07, 0); mesh(shaftGeo, M.gold, s, 0, -0.05, 0);
        mesh(boxGeo, M.gold, s, 0.028, -0.11, 0, 0.05, 0.02, 0.018); mesh(boxGeo, M.gold, s, 0.022, -0.075, 0, 0.038, 0.018, 0.018);
      } else if (it.type === 'O') { mesh(bottleGeo, M.oil, s); mesh(corkGeo, M.wood, s, 0, 0.11, 0); }
      else mesh(starGeo, M.star, s, 0, 0, 0, 0.09);
      s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.add(halo(it.type === 'O' ? 0xff9628 : 0xffd250, 0.7, 0.45));
      itemObjs.push({ g: g, s: s, it: it });
    }

    const BOOKS = [0xa83a3a, 0x3a5fa8, 0x3a8a5a, 0xb8862e, 0x74468f, 0x9a5a34];
    function shelf(place, nx, ny, d) {
      const wood = shade(0x634535, 0.9);
      const rows = Math.round(H / 0.4), step = (H - 0.06) / rows;
      for (let i = 0; i <= rows; i++) place(0, 0.03 + i * step, 1, 0.05, 0.2, wood, 'box');
      [-0.48, 0.48].forEach((u) => place(u, H / 2, 0.05, H, 0.2, wood, 'box'));
      for (let r = 0; r < rows; r++) for (let i = 0; i < 8; i++) {
        const s = r * 8 + i + (d[0] * 3 + d[1]) * 50 + 200;
        if (hash(nx, ny, s) < 0.12) continue;
        const h = 0.2 + hash(nx, ny, s + 400) * 0.11;
        place(-0.4 + i * 0.114, 0.055 + r * step + h / 2, 0.1, h, 0.07, shade(BOOKS[(hash(nx, ny, s + 800) * 6) | 0], 0.9), 'stone');
      }
    }

    function addDoor(x, y, turn) {
      const g = new T.Group(); g.position.set(x + 0.5, 0, y + 0.5); g.rotation.y = turn; level.add(g);
      const hinge = new T.Group(); hinge.position.x = -ARCH_R; g.add(hinge);
      const leaf = new T.Group(); leaf.position.x = ARCH_R; hinge.add(leaf);
      mesh(doorGeo, M.wood, leaf);
      const lock = own(toon(0xf5c542, { emissive: 0xffa51e, emissiveIntensity: 0.5 }));
      [-1, 1].forEach(function (s) {
        for (let i = -1; i <= 1; i++) mesh(boxGeo, M.dark, leaf, i * 0.2, ARCH_Y * 0.62, s * 0.036, 0.008, ARCH_Y * 1.2, 0.004);
        [0.25, 0.85].forEach((h) => mesh(boxGeo, M.iron, leaf, 0, h, s * 0.042, 0.78, 0.06, 0.016));
        mesh(boxGeo, lock, leaf, 0.28, 0.56, s * 0.046, 0.12, 0.15, 0.02);
        mesh(ballGeo, M.dark, leaf, 0.28, 0.58, s * 0.057, 0.018, 0.018, 0.005); mesh(boxGeo, M.dark, leaf, 0.28, 0.55, s * 0.057, 0.012, 0.05, 0.005);
      });
      leaf.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      const h = halo(0xffb030, 0.5, 0.3); h.position.set(0.28, 0.56, 0); leaf.add(h);
      doors.push({ x: x, y: y, turn: turn, hinge: hinge, lock: lock, halo: h, open: 0, dir: 0 });
    }

    function addGate(x, y, turn) {
      const mat = own(new T.ShaderMaterial({
        side: T.DoubleSide, transparent: true, uniforms: { time: { value: 0 }, k: { value: 1 } },
        vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float time; uniform float k; varying vec2 p; void main(){ float d = length((p - vec2(0.0, 0.65)) * vec2(1.5, 0.9)); float r = 0.5 + 0.5 * sin(p.x * 22.0 + sin(p.y * 5.0 + time) * 2.0 + time * 0.8); vec3 c = mix(vec3(1.0, 0.95, 0.72), vec3(1.0, 0.62, 0.16), clamp(d * 1.3, 0.0, 1.0)); gl_FragColor = vec4(c * (0.68 + 0.2 * r) * k, 0.96); }'
      }));
      const m = mesh(gateGeo, mat, level, x + 0.5, 0, y + 0.5); m.rotation.y = turn;
      const h = halo(0xffc860, 2.2, 0.4); h.position.set(x + 0.5, 0.75, y + 0.5); level.add(h);
      gate = { mat: mat, halo: h };
      const out = DIRS.find((d) => !G.isSolid(x + d[0], y + d[1])) || [0, 0];
      lightsrc.push({ x: x + 0.5 + out[0] * 0.55, y: y + 0.5 + out[1] * 0.55, h: 0.8, color: 0xffc870, k: 3.5, seed: 0 });
    }

    const stickGeo = cyl(0.024, 0.016, 0.26, 7), cupGeo = cyl(0.042, 0.026, 0.05, 8);
    function addTorch(f) {
      const g = new T.Group(); g.position.set(f.cx, 0.92, f.cy); g.rotation.y = f.ry; level.add(g);
      const arm = new T.Group(); arm.position.z = 0.15; arm.rotation.x = 0.32; g.add(arm);
      mesh(stickGeo, M.wood, arm); mesh(cupGeo, M.iron, arm, 0, 0.14, 0); mesh(boxGeo, M.iron, g, 0, -0.04, 0.1, 0.03, 0.03, 0.1);
      const fl = new T.Group(); fl.position.set(0, 0.16, 0.2); g.add(fl);
      const flames = [flame(fl, 0, 0, 0, 1.35)];
      const h = halo(0xff9a3c, 1.3, 0.8); h.position.set(0, 0.26, 0.2); g.add(h);
      wallGlow(g, 0.3, f.wide);
      const o = { g: g, flames: flames, halo: h, bright: 0.75, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      lightsrc.push({ x: f.cx + f.n[0] * 0.3, y: f.cy + f.n[1] * 0.3, h: 1.15, color: 0xff9a48, k: 6, seed: o.seed, torch: o });
    }

    function makeSecret(s) {
      const mat = own(toon(0xffc040, { emissive: 0xff9a10, emissiveIntensity: 0.3 }));
      const nx = Math.round(s.fx - s.x - 0.5), nz = Math.round(s.fy - s.y - 0.5);
      const g = new T.Group(); g.position.set(s.x + 0.5 + nx * 0.58, 0.82, s.y + 0.5 + nz * 0.58);
      g.rotation.y = Math.atan2(nx, nz); level.add(g);
      mesh(starGeo, M.dark, g, 0, 0, 0, 0.27, 0.27, 0.06); mesh(starGeo, mat, g, 0, 0, 0.02, 0.21, 0.21, 0.1);
      const h = halo(0xffb030, 0.9, 0.2); h.position.z = 0.1; g.add(h);
      const spot = torches.find((o) => Math.hypot(o.x - g.position.x, o.y - g.position.z) < 0.3);
      if (spot) { spot.g.visible = false; lightsrc = lightsrc.filter((l) => l.torch !== spot); }
      decor.forEach((o) => { if (Math.hypot(o.x - g.position.x, o.y - g.position.z) < 0.3) o.g.visible = false; });
      return { g: g, mat: mat, halo: h, s: s };
    }

    /* ---------- Lichträtsel ---------- */

    const postGeo = cyl(0.13, 0.19, 0.34, 8), arrowGeo = new T.ConeGeometry(0.07, 0.17, 8), barGeo = cyl(0.022, 0.022, 1, 8), mirrorRing = new T.TorusGeometry(0.22, 0.026, 8, 24);
    arrowGeo.rotateZ(-Math.PI / 2); mirrorRing.rotateY(Math.PI / 2);
    const CHIMES = [{ w: 0.08, h: 0.15, hex: 0x9be8ff }, { w: 0.12, h: 0.27, hex: 0xc79bff }, { w: 0.17, h: 0.43, hex: 0xff9bd0 }], BEAM_H = 0.6;
    function post(o) {
      const g = new T.Group(); g.position.set(o.x + 0.5, 0, o.y + 0.5); level.add(g);
      mesh(postGeo, own(toon(new T.Color(style.stone).multiplyScalar(0.8))), g, 0, 0.17, 0);
      return g;
    }
    const cast = (g) => g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    function addLightParts(L) {
      if (L.lamp) {
        const g = post(L.lamp), mat = own(toon(0xcfe0ff, { emissive: 0xa8c8ff, emissiveIntensity: 0.1 })), h = halo(0xb8d4ff, 1.1, 0.1); h.position.y = BEAM_H; g.add(h);
        mesh(ballGeo, mat, g, 0, BEAM_H, 0, 0.16, 0.16, 0.16); mesh(cupGeo, M.gold, g, 0, 0.4, 0, 2.6, 2.4, 2.6); cast(g);
        lightObjs.push({ pose: function (t) { const k = L.lamp.prog; mat.emissiveIntensity = 0.12 + 0.75 * k + (k ? 0 : 0.08 * Math.sin(t * 2.5)); h.material.opacity = 0.15 + 0.55 * k; } });
      }
      const glass = own(toon(0xbfe4ff, { emissive: 0x8fc4ff, emissiveIntensity: 0.25 }));
      L.mirrors.forEach(function (m) {
        const g = post(m), turn = new T.Group(), first = m.dir - m.turns; g.add(turn);
        mesh(mirrorRing, M.gold, turn, 0, BEAM_H, 0); mesh(ballGeo, glass, turn, 0, BEAM_H, 0, 0.018, 0.21, 0.21);
        /* Der Pfeil obendrauf zeigt, wohin der Strahl weitergeht. So sieht man ihn von allen Seiten. */
        mesh(arrowGeo, M.gold, turn, 0.24, BEAM_H + 0.3, 0, 1.5, 1, 1.5); mesh(boxGeo, M.gold, turn, -0.02, BEAM_H + 0.3, 0, 0.36, 0.05, 0.07); mesh(boxGeo, M.gold, turn, 0, BEAM_H + 0.25, 0, 0.04, 0.08, 0.04); cast(g);
        const h = halo(0xb8d4ff, 0.8, 0); h.position.y = BEAM_H; g.add(h);
        let yaw = -m.dir * Math.PI / 2;
        lightObjs.push({ pose: function (t, dt) { yaw += (-(first + m.turns) * Math.PI / 2 - yaw) * Math.min(1, dt * 8); turn.rotation.y = yaw; h.material.opacity = m.lit ? 0.6 : 0.08 + 0.05 * Math.sin(t * 2 + m.x); } });
      });
      const gem = function (o, w, hgt, hex, glowing) {
        const g = post(o), mat = own(toon(hex, { emissive: hex, emissiveIntensity: 0.2 })), m = mesh(gemGeo, mat, g, 0, 0.36 + hgt, 0, w, hgt, w), h = halo(hex, 1, 0.2); h.position.y = 0.36 + hgt; g.add(h); cast(g);
        lightObjs.push({ pose: function (t) { const k = glowing(t); m.rotation.y = t * 0.4 + o.x; mat.emissiveIntensity = 0.18 + 0.6 * k; h.material.opacity = 0.12 + 0.6 * k; h.scale.setScalar(0.5 + w * 4 * (0.7 + 0.5 * k)); } });
      };
      if (L.crystal) gem(L.crystal, 0.18, 0.34, 0xffe08a, () => (L.crystal.on ? 1 : L.crystal.prog));
      L.chimes.forEach(function (o, i) {
        const c = CHIMES[i];
        /* Nach dem Tipp funkelt der nächste richtige Kristall. */
        gem(o, c.w, c.h, c.hex, (t) => (o.on ? 1 : Math.max(o.prog * 0.8, L.hinted && L.chimes.find((q) => !q.on) === o ? 0.45 + 0.35 * Math.sin(t * 6) : 0)));
      });
      /* Strahlen: immer gleich viele Teile, ohne eigene Lichter */
      if (!L.lamp) return;
      const core = own(glow(0xe8f4ff, { transparent: true, opacity: 0.95, fog: false })), soft = own(glow(0x8fc4ff, { transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      for (let i = 0; i <= L.mirrors.length; i++) {
        const a = mesh(boxGeo, core, level), b = mesh(boxGeo, soft, level);
        lightObjs.push({ pose: function (t) {
          const r = L.beams[i]; a.visible = b.visible = !!r;
          if (!r) return;
          const w = Math.abs(r[2] - r[0]), d = Math.abs(r[3] - r[1]), thick = 0.13 + 0.02 * Math.sin(t * 5);
          a.position.set((r[0] + r[2]) / 2, BEAM_H, (r[1] + r[3]) / 2); b.position.copy(a.position);
          a.scale.set(Math.max(w, 0.03), 0.03, Math.max(d, 0.03)); b.scale.set(Math.max(w, thick), thick, Math.max(d, thick));
        } });
      }
    }
    /* Lichttor: leuchtende Stäbe, die im Boden versinken */
    function addLightGate(x, y, turn) {
      const g = new T.Group(), state = G.light && G.light.gates.find((o) => o.x === x && o.y === y); g.position.set(x + 0.5, 0, y + 0.5); g.rotation.y = turn; level.add(g);
      const mat = own(glow(0xa8dcff, { transparent: true, opacity: 0.9 }));
      for (let i = -3; i <= 3; i++) { const u = i * 0.115, h = ARCH_Y + Math.sqrt(Math.max(0, ARCH_R * ARCH_R - u * u)) - 0.02; mesh(barGeo, mat, g, u, h / 2, 0, 1, h, 1); }
      [0.4, 0.85].forEach((h) => mesh(boxGeo, mat, g, 0, h, 0, 0.78, 0.03, 0.03));
      const h = halo(0x8fd0ff, 1.5, 0.35); h.position.y = 0.7; g.add(h);
      lightObjs.push({ pose: function (t) { const k = state ? state.open : 0; g.visible = k < 1; g.position.y = -1.45 * k * k * (3 - 2 * k); mat.opacity = 0.8 + 0.15 * Math.sin(t * 3); } });
    }

    /* Niedriges Gitter: Darüber sieht man hinweg, nur der Hüpfer springt darüber. */
    function addFence(f) {
      const g = new T.Group();
      g.position.set(f.x + 0.5, 0, f.y + 0.5); g.rotation.y = f.alongY ? Math.PI / 2 : 0; level.add(g);
      for (let i = -4; i <= 4; i++) { mesh(barGeo, M.gold, g, i * 0.115, 0.2, 0, 1, 0.4, 1); mesh(ballGeo, M.gold, g, i * 0.115, 0.42, 0, 0.032); }
      [0.1, 0.32].forEach((h) => mesh(boxGeo, M.gold, g, 0, h, 0, 1, 0.03, 0.03));
    }

    /* ---------- Bewegung ---------- */

    function clearLine(x0, y0, x1, y1) {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2);
      for (let i = 1; i < n; i++) if (G.isSolid(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n))) return false;
      return true;
    }

    function tick(dt) {
      let moved = false;
      for (const d of doors) {
        if (G.map[d.y][d.x] === 'D') continue;
        /* Die Tür schwingt vom Kind weg. */
        if (!d.dir) d.dir = ((G.px - d.x - 0.5) * Math.sin(d.turn) + (G.py - d.y - 0.5) * Math.cos(d.turn)) > 0 ? 1 : -1;
        if (d.open < 1) moved = true;
        d.open = Math.min(1, d.open + dt * 0.9); /* so lange, wie sie knarrt */
      }
      if (slabObjs.some((o) => o.s.moving && o.g.visible)) moved = true;
      const gone = G.items.reduce((n, it) => n + (it.taken ? 1 : 0), 0);
      if (gone !== taken) { taken = gone; moved = true; }
      if (moved) wallLights.forEach((l) => { l.shadow.needsUpdate = true; });

      /* Die nächsten Wandlichter leuchten wirklich, die anderen glimmen nur. */
      const want = lightsrc.map((s) => ({ s: s, c: Math.hypot(s.x - G.px, s.y - G.py) + (clearLine(G.px, G.py, s.x, s.y) ? 0 : 3.5) }))
        .sort((a, b) => a.c - b.c).slice(0, wallLights.length).map((o) => o.s);
      for (const l of wallLights) {
        const u = l.userData;
        if (u.src && want.indexOf(u.src) >= 0) { u.k = Math.min(1, u.k + dt * 2.5); continue; }
        u.k = Math.max(0, u.k - dt * 3.5);
        if (u.k > 0) continue;
        u.src = want.find((s) => !wallLights.some((o) => o.userData.src === s)) || null;
        if (u.src) { l.position.set(u.src.x, u.src.h, u.src.y); l.color.setHex(u.src.color); l.shadow.needsUpdate = true; }
      }

      for (const o of ghostObjs) {
        /* Wer davonhuscht, schaut nach vorn. Sonst schauen Geister das Kind an. */
        const to = o.gh.job || (o.gh.state === 'erschrocken' && o.gh.scare <= 0) ? -o.gh.dir : -Math.atan2(G.py - o.gh.y, G.px - o.gh.x);
        o.yaw += Math.atan2(Math.sin(to - o.yaw), Math.cos(to - o.yaw)) * Math.min(1, dt * 5);
      }

      for (let i = 0; i < DUST; i++) {
        const v = dustV[i], j = i * 3;
        v.life -= dt;
        dustPos[j] += v.x * dt; dustPos[j + 1] += v.y * dt; dustPos[j + 2] += v.z * dt;
        if (v.life > 0 && Math.hypot(dustPos[j] - G.px, dustPos[j + 2] - G.py) < G.lamp.r) continue;
        const d = 0.4 + Math.random() * G.lamp.r * 0.8, a = G.ang + (Math.random() - 0.5) * 1.6 * G.lamp.half * Math.PI / 180;
        const x = G.px + Math.cos(a) * d, y = G.py + Math.sin(a) * d;
        if (!clearLine(G.px, G.py, x, y) || G.isSolid(Math.floor(x), Math.floor(y))) { v.life = 0; dustPos[j + 1] = -99; continue; }
        dustPos[j] = x; dustPos[j + 1] = 0.1 + Math.random() * 1.1; dustPos[j + 2] = y;
        v.x = (Math.random() - 0.5) * 0.1; v.y = (Math.random() - 0.4) * 0.06; v.z = (Math.random() - 0.5) * 0.1; v.life = 2 + Math.random() * 4;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }

    /* Farbe der Laterne. Warm behält die fein abgestimmten Töne. */
    let tintKey = '';
    function poseTint() {
      const c = G.tint, warm = c.id === 'warm', key = c.id + c.rgb.join();
      if (key === tintKey) return;
      tintKey = key;
      tmpC.setRGB(c.rgb[0] / 255, c.rgb[1] / 255, c.rgb[2] / 255, T.SRGBColorSpace);
      const set = (o, hex) => { if (warm) o.setHex(hex); else o.copy(tmpC); };
      set(lantern.color, 0xffc67a); set(near.color, 0xffb866); set(lamp.halo.material.color, 0xffb04a); set(lamp.glass.color, 0xffd98a);
      if (!warm) lamp.glass.color.lerp(tmpC2.setHex(0xffffff), 0.35);
      beam.material.uniforms.col.value.set(warm ? 1 : c.rgb[0] / 255, warm ? 0.78 : c.rgb[1] / 255, warm ? 0.42 : c.rgb[2] / 255);
    }

    function poseHero(t) {
      poseTint();
      const dx = G.dirX, dy = G.dirY, third = G.camBack > 0.45, L = G.lamp, I = G.lampI;
      const walk = G.moving ? Math.sin(G.walkPhase) : 0, hop = G.moving ? Math.abs(Math.cos(G.walkPhase)) * 0.015 : 0;
      for (const k in hero.hats) hero.hats[k].visible = G.hat === k;
      hero.g.visible = third; shadowDisc.visible = third;
      hero.g.position.set(G.px, hop, G.py); hero.g.rotation.y = -G.ang;
      shadowDisc.position.set(G.px, 0.008, G.py);
      hero.legs[0].rotation.z = walk * 0.7; hero.legs[1].rotation.z = -walk * 0.7;
      hero.armL.rotation.z = -walk * 0.5; hero.tail.rotation.z = -0.25 - Math.abs(walk) * 0.2;
      hero.bob.position.y = 0.645 + Math.sin(t * 3) * 0.004;

      /* Ego-Sicht: Laterne rechts unten im Bild */
      const side = third ? 0.125 : 0.2, ahead = third ? 0.175 : 0.36, lh = third ? 0.25 + hop : 0.4 + (G.moving ? Math.sin(G.walkPhase) * 0.008 : 0);
      const lx = G.px + dx * ahead - dy * side, lz = G.py + dy * ahead + dx * side;
      lamp.g.position.set(lx, lh, lz); lamp.g.rotation.y = -G.ang; lamp.g.rotation.x = walk * 0.08;
      lamp.halo.material.opacity = 0.5 * I; lamp.halo.scale.setScalar(0.4 + L.r * 0.05);
      /* Das Licht startet beim Kind, sonst steckt es an Wänden im Stein. */
      const ox = G.px - dy * 0.1, oz = G.py + dx * 0.1;
      lantern.position.set(ox, 0.5, oz); lantern.target.position.set(ox + dx * 3, 0.42, oz + dy * 3);
      lantern.angle = Math.min(1.2, L.half * 1.2 * Math.PI / 180); lantern.distance = L.r * 1.5;
      lantern.intensity = (3.6 + L.r * 0.8) * I;
      near.position.set(G.px - dx * 0.1, 0.75, G.py - dy * 0.1); near.intensity = (0.5 + L.r * 0.05) * I;
      beam.visible = third; beam.position.set(lx, lh, lz); beam.rotation.y = -G.ang;
      const len = L.r * 0.62, rad = Math.tan(L.half * Math.PI / 180) * len;
      beam.scale.set(len, rad * 0.7, rad); beam.material.uniforms.k.value = 0.1 * I;

      const mood = G.funki.mood, sits = mood === 'kopf' || mood === 'schlaeft', sleeps = mood === 'schlaeft', scared = mood === 'schreck';
      funki.g.position.set(G.funki.x, G.funki.h + (sits ? 0.004 * Math.sin(t * 2) : 0.04 * Math.sin(t * 5)), G.funki.y); funki.g.rotation.y = -G.funki.dir + (scared ? 0.35 * Math.sin(t * 45) : 0);
      funki.g.rotation.z = sleeps ? -0.22 : 0;
      funkiLight.position.copy(funki.g.position);
      /* Nah an der Kamera wird Funki kleiner, sonst verdeckt er das halbe Bild. */
      funki.g.scale.setScalar(clamp(Math.hypot(G.funki.x - G.px + dx * G.camBack, G.funki.y - G.py + dy * G.camBack) / 1.1, 0.2, 1) * (G.feast ? 1 + G.feast.light : 1));
      funki.wings.forEach((w) => { w.rotation.x = w.userData.s * (sleeps ? 0.5 : sits ? 0.2 + 0.25 * Math.sin(t * 3) : Math.sin(t * 38) * 0.7); });
      funki.eyes.forEach((e, i) => { const r = i % 2 ? 0.008 : 0.017; e.scale.set(r, r * (sleeps ? 0.15 : scared ? 1.5 : 1), r); });
      const fs = funki.g.scale.x, over = function (o, k, size) {
        o.position.set(G.funki.x - G.dirY * (0.06 + 0.1 * k) * fs, funki.g.position.y + (0.1 + 0.22 * k) * fs, G.funki.y + G.dirX * (0.06 + 0.1 * k) * fs);
        o.scale.setScalar(size * fs);
      };
      funki.zzz.forEach(function (o, i) { const k = (t * 0.35 + i / 3) % 1; o.visible = sleeps; over(o, k, 0.06 + 0.06 * k); o.material.opacity = 1 - k * k; });
      funki.oh.visible = scared; over(funki.oh, 0.4, 0.17);
    }

    function poseRoom(t) {
      for (const o of slabObjs) {
        const k = o.s.open;
        o.g.visible = k < 1; o.g.position.y = -(H + 0.1) * k * k * (3 - 2 * k);
        o.seam.opacity = o.s.moving ? 0.8 : 0.26 + 0.16 * Math.sin(t * 2.5) + Math.min(0.4, o.s.push);
      }
      for (const o of itemObjs) {
        if (o.lid) { poseChest(o, t); continue; }
        if (o.pose) { o.pose(t); continue; }
        o.g.visible = !o.it.taken;
        o.g.position.y = 0.26 + 0.04 * Math.sin(t * 3 + o.it.seed); o.s.rotation.y = t * 1.6 + o.it.seed;
      }
      for (const o of torches) {
        /* Der Leuchter beim Schlossfest ist dunkel, bis Funki ihn anzündet. */
        const on = o.lit ? o.lit() : 1;
        const k = o.steady ? 1 + 0.12 * Math.sin(t * 1.5 + o.seed) : 1 + 0.13 * Math.sin(t * 11 + o.seed) + 0.08 * Math.sin(t * 23 + o.seed * 3);
        o.flames.forEach(function (f, i) {
          const q = 1 + (k - 1) * (i % 2 ? -1 : 1);
          f.a.visible = f.b.visible = on > i / o.flames.length;
          f.a.scale.set(f.s, f.s * q, f.s); f.b.scale.set(f.s * 0.6, f.s * 0.65 * (2 - q), f.s * 0.6); f.a.rotation.z = 0.12 * Math.sin(t * 7 + o.seed + i);
        });
        o.halo.material.opacity = o.bright * k * on;
      }
      for (const l of wallLights) {
        const s = l.userData.src;
        const flicker = s && s.torch && !s.steady ? 1 + 0.1 * Math.sin(t * 11 + s.seed) + 0.06 * Math.sin(t * 23 + s.seed * 3) : 1;
        l.intensity = s ? l.userData.k * s.k * flicker * (s.torch && s.torch.lit ? s.torch.lit() : 1) : 0;
      }
      for (const d of doors) {
        d.hinge.rotation.y = d.dir * (1 - Math.pow(1 - d.open, 3)) * 1.75;
        const p = (G.keyCount > 0 ? 1.2 : 0.4) * (0.75 + 0.25 * Math.sin(t * 3)) * (1 - d.open);
        d.lock.emissiveIntensity = p; d.halo.material.opacity = p * 0.45;
      }
      if (gate) {
        gate.mat.uniforms.time.value = t; gate.mat.uniforms.k.value = (G.showExit ? 1.35 : 1) * (0.93 + 0.07 * Math.sin(t * 2.4));
        gate.halo.material.opacity = G.showExit ? 0.6 : 0.35;
      }
      if (secretObj && secretObj.s !== G.secret) { level.remove(secretObj.g); secretObj = null; }
      if (G.secret && !secretObj) secretObj = makeSecret(G.secret);
      if (secretObj) {
        secretObj.mat.emissiveIntensity = 0.25 + 0.12 * Math.sin(t * 5) + G.secret.prog * 1.2;
        secretObj.halo.material.opacity = 0.15 + G.secret.prog * 0.7;
      }
    }

    function poseGhost(o, t) {
      const g = o.gh, k = g.friend ? 1 : clamp(g.prog * 1.15, 0, 1), happy = g.friend || g.prog > 0.5, s = t + g.seed;
      /* Neuer Freund: Er hüpft hoch und dreht sich zweimal. */
      const j = g.joy, up = j < 1 ? Math.sin(Math.PI * j) : 0;
      o.g.position.set(g.x, 0.05 + g.hopH + 0.03 * Math.sin(t * 2 + g.seed) + 0.25 * up, g.y);
      o.inner.rotation.y = o.yaw + (j < 1 ? 4 * Math.PI * (1 - Math.pow(1 - j, 3)) : 0);
      o.inner.rotation.z = g.hears ? 0.22 * Math.sin(t * 13) : 0.05 * Math.sin(s * 1.7); o.inner.rotation.x = 0.06 * Math.sin(s * 2.3);
      const sq = g.type === 2 ? (g.grounded && !g.friend ? 0.93 + 0.04 * Math.sin(s * 9) : 1.05) : 1 + 0.025 * Math.sin(s * 3);
      o.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)).multiplyScalar(1 + 0.15 * up); o.halo.scale.setScalar(1.1 + 0.9 * up);
      o.books.visible = g.giggle > 0 && !!g.shelf;
      if (o.books.visible) {
        o.books.position.set(g.shelf[0] + 0.5, 0, g.shelf[1] + 0.5);
        o.books.children.forEach((b, i) => { b.rotation.z = b.rotation.x = 0.16 * Math.sin(t * 34 + i * 2); });
      }
      o.springs.forEach((p) => { p.visible = !g.hidden; p.scale.y = g.grounded ? 0.7 : 1.35; });
      tmpC.setHex(GREY); tmpC2.setHex(GHOST_COL[g.type]); o.col.copy(tmpC).lerp(tmpC2, k);
      o.mat.color.copy(o.col).multiplyScalar(0.45); o.mat.emissive.copy(o.col); o.mat.emissiveIntensity = 0.12 + 0.48 * k;
      o.body.visible = !g.hidden; o.mouth.visible = !g.hidden;
      o.halo.material.color.copy(o.col); o.halo.material.opacity = g.hidden ? (g.giggle > 0 ? 0.2 : 0) : 0.1 + 0.3 * k;
      o.mouth.scale.y = happy ? -1 : 1; o.mouth.position.y = happy ? -0.085 : -0.12;
      o.cheeks.forEach((c) => { c.visible = happy && !g.hidden; });
      const blink = g.dazzled || (t * 0.6 + g.seed) % 4 < 0.1 ? 0.12 : 1;
      o.eyes.forEach((e) => { e.scale.y = blink; e.userData.pupil.position.y = happy ? 0.004 : -0.012; });
      o.stars.forEach(function (m, i) {
        m.visible = g.friend;
        const a = t * 1.3 + i * 2.1; m.position.set(Math.cos(a) * 0.34, 0.45 + 0.12 * Math.sin(t * 2 + i * 2), Math.sin(a) * 0.34); m.rotation.y = t * 2 + i;
      });
    }

    function pose() {
      const t = G.time, dist = (o) => Math.hypot(o.gh.x - G.px, o.gh.y - G.py);
      poseHero(t);
      poseRoom(t);
      const dtl = clamp(t - lastT, 0, 0.1), f = G.feast;
      for (const o of lightObjs) o.pose(t, dtl);
      /* Schlossfest: zuerst dämmrig, dann macht Funki den ganzen Saal hell. */
      sky.intensity = style.hemi * (f ? 0.45 + 1.25 * f.light : 1); scene.fog.density = style.density * (f ? 1.1 - 0.7 * f.light : 1);
      funkiLight.intensity = 0.8 + (f ? 5 * f.light : 0); funkiLight.distance = 1.8 + (f ? 9 * f.light : 0);
      for (const o of ghostObjs) poseGhost(o, t);
      poseParty(t);
      /* Bunte Geister färben den Raum ein. */
      const lit = ghostObjs.filter((o) => o.gh.prog > 0.05).sort((a, b) => dist(a) - dist(b));
      ghostLights.forEach(function (l, i) {
        const o = lit[i];
        l.intensity = o ? 3.5 * o.gh.prog : 0;
        if (o) { l.position.set(o.gh.x, o.g.position.y + 0.45, o.gh.y); l.color.setHex(GHOST_COL[o.gh.type]); }
      });
      const k = clamp(G.camBack / 2, 0, 1);
      camera.position.set(G.px - G.dirX * G.camBack, 0.6 + 0.66 * k, G.py - G.dirY * G.camBack);
      camera.lookAt(camera.position.x + G.dirX, camera.position.y - 0.27 * k, camera.position.z + G.dirY);
      const dt = clamp(t - lastT, 0, 0.1); lastT = t;
      catSigns.heart.visible = catSigns.zzz.visible = false;
      for (const o of animalObjs) poseAnimal(o, t, dt);
      if (skyDome) skyDome.position.copy(camera.position);
      if (flies.visible) poseFlies(t);
      pickMirrors();
    }

    /* ---------- Bild ---------- */

    let composer = null, sizeW = 0, sizeH = 0;
    function setQuality(q) {
      quality = q;
      const size = q === 'hoch' ? 1024 : 512;
      if (lantern.shadow.mapSize.x !== size) {
        lantern.shadow.mapSize.set(size, size);
        if (lantern.shadow.map) { lantern.shadow.map.dispose(); lantern.shadow.map = null; }
      }
      sizeW = 0;
    }
    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, quality === 'hoch' ? 1.5 : 1);
      const w = Math.round((canvas.clientWidth || 960) * ratio), h = Math.round(w * 9 / 16);
      if (w === sizeW && h === sizeH) return;
      sizeW = w; sizeH = h;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      if (quality === 'hoch' && !composer) {
        composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }));
        composer.addPass(new T.RenderPass(scene, camera));
        composer.addPass(new T.UnrealBloomPass(new T.Vector2(w, h), 0.35, 0.5, 0.8));
        composer.addPass(new T.OutputPass());
      }
      if (composer) composer.setSize(w, h);
    }
    function render() {
      if (!level) return;
      renderer.info.reset();
      G.refresh();
      resize();
      pose();
      takeProbe();
      if (quality === 'hoch') composer.render(); else renderer.render(scene, camera);
    }

    /* Wo im Bild liegt ein Punkt der Karte? Wie in render2d.js. */
    const spot = new T.Vector3();
    function project(x, y, h) {
      camera.updateMatrixWorld();
      const away = -spot.set(x, h, y).applyMatrix4(camera.matrixWorldInverse).z;
      if (away < 0.2) return null;
      spot.applyMatrix4(camera.projectionMatrix);
      return { x: (spot.x + 1) / 2, y: (1 - spot.y) / 2, size: camera.projectionMatrix.elements[5] / 2 / away };
    }

    /* Erstes Bild zeichnen und warten, bis die Grafikkarte alles vorbereitet hat. */
    function warm() {
      render();
      const gl = renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }

    setQuality(quality);
    return {
      load: load, tick: tick, render: render, project: project, warm: warm, setQuality: setQuality,
      info: function () { return { torches: torches.length, doors: doors.length, ghosts: ghostObjs.length, animals: animalObjs.length, mirrors: mirrors.length, reflecting: reflectors.filter((r) => r.visible).length, geometries: renderer.info.memory.geometries, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; }
    };
  }

  return { create: create, THEMES: THEMES };
})();
