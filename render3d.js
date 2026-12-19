'use strict';

/* 3D-Grafik mit Three.js (vendor/three.js). Liest nur den Zustand aus logic.js.
   create(canvas, G, quality) liefert { load, tick, render, setQuality, info }.
   Karte (x, y) liegt in 3D auf (x, z), y zeigt nach oben, ein Feld ist 1 gross. */
var Render3D = (function () {
  /* Themen mit fertigem 3D-Look. Alle anderen zeigt game.js in 2D. */
  const THEMES = ['keller'];
  const H = 1.6;                      /* Raumhöhe */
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
    const toon = (color, more) => new T.MeshToonMaterial(Object.assign({ color: color, gradientMap: steps }, more));
    const glow = (color, more) => new T.MeshBasicMaterial(Object.assign({ color: color }, more));

    const M = {
      tint: toon(0xffffff), mortar: toon(0x2b2d42), wood: toon(0x7a4a28), iron: toon(0x34384e), arch: toon(0x8088a6),
      gold: toon(0xf5c542, { emissive: 0xd08a10, emissiveIntensity: 0.7 }),
      oil: toon(0xe08a1e, { emissive: 0xc05a00, emissiveIntensity: 0.6 }),
      star: toon(0xffe27a, { emissive: 0xffb020, emissiveIntensity: 0.7 }),
      flameOut: glow(0xff8a24, { transparent: true, opacity: 0.85 }), flameIn: glow(0xffe9a0),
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
    const archGeo = (function () {
      const s = new T.Shape();
      s.moveTo(-0.5, 0); s.lineTo(-ARCH_R, 0); s.lineTo(-ARCH_R, ARCH_Y); s.absarc(0, ARCH_Y, ARCH_R, Math.PI, 0, true);
      s.lineTo(ARCH_R, 0); s.lineTo(0.5, 0); s.lineTo(0.5, H); s.lineTo(-0.5, H); s.lineTo(-0.5, 0);
      const g = new T.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false, curveSegments: 10 });
      g.translate(0, 0, -0.17);
      return g;
    })();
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

    /* ---------- Lichter (feste Anzahl, damit nichts ruckelt) ---------- */

    scene.add(new T.HemisphereLight(0x8a94cc, 0x2e2a40, 0.8));
    const lantern = new T.SpotLight(0xffc67a, 6, 8, 0.6, 0.55, 1);
    lantern.castShadow = true;
    lantern.shadow.bias = -0.002; lantern.shadow.normalBias = 0.02;
    lantern.shadow.camera.near = 0.08;
    scene.add(lantern, lantern.target);
    const near = new T.PointLight(0xffb866, 0.8, 2.6, 1.4);
    const funkiLight = new T.PointLight(0xe8ff9a, 0.35, 1.8, 1.5);
    scene.add(near, funkiLight);
    const wallLights = [0, 1, 2].map(function () { const l = new T.PointLight(0xff8f3a, 0, 4.2, 1.5); l.userData = { src: null, k: 0 }; scene.add(l); return l; });
    const ghostLights = [0, 1].map(function () { const l = new T.PointLight(0xffffff, 0, 3.6, 1.4); scene.add(l); return l; });

    /* Sichtbarer Lichtkegel der Laterne. t kann am Rand knapp über 1 liegen, und pow einer negativen
       Zahl ist ungültig: Der Leuchteffekt machte daraus ein schwarzes Bild. Darum max(). */
    const beamGeo = new T.ConeGeometry(1, 1, 28, 1, true);
    beamGeo.translate(0, -0.5, 0); beamGeo.rotateZ(Math.PI / 2);
    const beam = new T.Mesh(beamGeo, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { k: { value: 0.1 } },
      vertexShader: 'varying float t; varying vec3 n; varying vec3 v; void main(){ t = position.x; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float k; varying float t; varying vec3 n; varying vec3 v; void main(){ float e = abs(dot(normalize(n), normalize(v))); float a = k * pow(max(1.0 - t, 0.0), 1.6) * e * e * smoothstep(0.0, 0.06, t); gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * a, 1.0); }'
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
      scene.add(g);
      return { g: g, legs: legs, armL: armL, bob: bob, tail: tail };
    })();

    const lamp = (function () {
      const g = new T.Group();
      mesh(cyl(0.034, 0.04, 0.085, 6), glow(0xffd98a), g, 0, 0, 0);
      mesh(cyl(0.046, 0.05, 0.014, 6), M.iron, g, 0, -0.048, 0);
      mesh(cyl(0.016, 0.05, 0.034, 6), M.iron, g, 0, 0.058, 0);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; mesh(boxGeo, M.iron, g, Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04, 0.006, 0.09, 0.006); }
      mesh(new T.TorusGeometry(0.024, 0.005, 6, 12), M.iron, g, 0, 0.09, 0);
      const h = halo(0xffb04a, 0.55, 0.6); g.add(h);
      scene.add(g);
      return { g: g, halo: h };
    })();

    const funki = (function () {
      const g = new T.Group(), body = toon(0xf5c542, { emissive: 0xf5a020, emissiveIntensity: 0.5 });
      mesh(ballGeo, body, g, 0.03, 0, 0, 0.05);
      mesh(ballGeo, toon(0xfff6b0, { emissive: 0xd8f060, emissiveIntensity: 0.5 }), g, -0.05, -0.015, 0, 0.044);
      [-1, 1].forEach(function (s) {
        mesh(ballGeo, M.white, g, 0.066, 0.016, s * 0.021, 0.017); mesh(ballGeo, M.dark, g, 0.081, 0.016, s * 0.021, 0.008);
        const f = mesh(cyl(0.003, 0.003, 0.05, 4), M.dark, g, 0.05, 0.062, s * 0.018); f.rotation.x = s * 0.4;
      });
      const wingM = glow(0xcfe6ff, { transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false });
      const wings = [-1, 1].map(function (s) { const w = new T.Group(); w.position.set(0, 0.04, 0); g.add(w); mesh(ballGeo, wingM, w, 0, 0.012, s * 0.05, 0.028, 0.004, 0.05); w.userData.s = s; return w; });
      g.add(halo(0xeaff8a, 0.45, 0.28));
      scene.add(g);
      return { g: g, wings: wings };
    })();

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
      return { g: g, inner: inner, mat: mat, body: body, face: face, eyes: eyes, mouth: mouth, cheeks: cheeks, springs: springs, halo: h, stars: stars, yaw: 0, col: new T.Color() };
    }

    /* ---------- Level bauen ---------- */

    let level = null, doors = [], torches = [], lightsrc = [], itemObjs = [], ghostObjs = [], secretObj = null, gate = null;
    let ownMats = [];
    const tmpO = new T.Object3D(), tmpC = new T.Color(), tmpC2 = new T.Color();
    const own = (m) => { ownMats.push(m); return m; };

    function unload() {
      if (!level) return;
      scene.remove(level);
      level.traverse(function (o) {
        if (o.isInstancedMesh) o.dispose();
        if (o.isSprite) o.material.dispose();
      });
      ownMats.forEach((m) => m.dispose());
      ownMats = [];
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
        build: function (kinds) {
          parts.forEach(function (p) {
            const k = kinds[p.kind], im = new T.InstancedMesh(k.geo, k.mat, p.m.length);
            p.m.forEach((m, i) => { im.setMatrixAt(i, m); if (p.c[i]) im.setColorAt(i, p.c[i]); });
            im.castShadow = !!k.cast; im.receiveShadow = true;
            level.add(im);
          });
        }
      };
    }
    const shade = (hex, k) => new T.Color(hex).multiplyScalar(k);

    function load() {
      unload();
      level = new T.Group(); scene.add(level);
      doors = []; torches = []; lightsrc = []; itemObjs = []; ghostObjs = []; secretObj = null; gate = null;
      wallLights.forEach((l) => { l.userData.src = null; l.userData.k = 0; l.intensity = 0; });
      dustV.forEach((d) => { d.life = 0; });
      const map = G.map, MW = G.MW, MH = G.MH;
      const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? '#' : map[y][x]);
      const solid = (x, y) => { const c = at(x, y); return c === '#' || c === 'B'; };
      const bt = batcher(), boxes = new Set(), faces = [];

      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (solid(x, y)) continue;
        floorAndCeiling(bt, x, y);

        for (const d of DIRS) {
          const nx = x + d[0], ny = y + d[1];
          if (!solid(nx, ny)) continue;
          const key = nx + ',' + ny;
          if (!boxes.has(key)) {
            boxes.add(key);
            tmpO.position.set(nx + 0.5, H / 2, ny + 0.5); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(1, H, 1);
            bt.add('wall', Math.max(0, nx), Math.max(0, ny), null);
          }
          /* Sicht auf die Wand: n zeigt in den Raum, t läuft nach rechts */
          const n = [-d[0], -d[1]], ry = Math.atan2(n[0], n[1]), t = [Math.round(Math.cos(ry)), Math.round(-Math.sin(ry))];
          const f = { x: x, y: y, n: n, t: t, ry: ry, cx: x + 0.5 + d[0] * 0.5, cy: y + 0.5 + d[1] * 0.5, kind: at(nx, ny) };
          faces.push(f);
          const place = function (u, v, w, h, depth, color, kind) {
            tmpO.position.set(f.cx + t[0] * u, v, f.cy + t[1] * u);
            tmpO.rotation.set(0, ry, 0); tmpO.scale.set(w, h, depth);
            bt.add(kind || 'stone', x, y, color);
          };
          if (f.kind === 'B') { shelf(place, nx, ny, d); continue; }
          const same = (k) => { const ax = x + t[0] * k, ay = y + t[1] * k; return !solid(ax, ay) && solid(ax + d[0], ay + d[1]) && at(ax + d[0], ay + d[1]) !== 'B'; };
          bricks(place, f, same(-1), same(1));
        }
        arches(bt, at, solid, x, y);
      }

      /* Fackeln mit etwas Abstand, nicht in engen Durchgängen */
      faces.forEach(function (f) {
        if (f.kind !== '#' || hash(f.x, f.y, 50 + f.n[0] * 2 + f.n[1]) > 0.45 || torches.length >= 40) return;
        if (at(f.x, f.y) !== '.' || solid(f.x + f.n[0], f.y + f.n[1])) return;
        if (torches.some((o) => Math.hypot(o.x - f.cx, o.y - f.cy) < 3.6)) return;
        addTorch(f);
      });

      bt.build({
        stone: { geo: stoneGeo, mat: M.tint }, box: { geo: boxGeo, mat: M.tint }, wall: { geo: boxGeo, mat: M.mortar, cast: true },
        arch: { geo: archGeo, mat: M.arch, cast: true }
      });
      G.items.forEach(addItem);
      G.ghosts.forEach(function (gh) { const o = makeGhost(gh.type); own(o.mat); o.gh = gh; level.add(o.g); ghostObjs.push(o); });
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
      if (!begins && c !== 'D' && c !== 'E') return;
      /* turn: 90 Grad, wenn der Durchgang entlang x läuft */
      const alongX = sideX ? false : sideY ? true : !(solid(x, y - 1) || solid(x, y + 1));
      const turn = alongX ? Math.PI / 2 : 0;
      tmpO.position.set(x + 0.5, 0, y + 0.5); tmpO.rotation.set(0, turn, 0); tmpO.scale.set(1, 1, 1);
      bt.add('arch', x, y, null);
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const a = Math.PI * (i + 0.5) / 9, rr = ARCH_R + 0.055, u = Math.cos(a) * rr;
        tmpO.position.set(x + 0.5 + Math.cos(turn) * u + Math.sin(turn) * s * 0.18, ARCH_Y + Math.sin(a) * rr, y + 0.5 - Math.sin(turn) * u + Math.cos(turn) * s * 0.18);
        tmpO.rotation.set(0, turn, 0); tmpO.rotateZ(a - Math.PI / 2); tmpO.scale.set(0.15, i === 4 ? 0.17 : 0.12, i === 4 ? 0.09 : 0.06);
        bt.add('box', x, y, shade(0x99a0bd, 0.85 + hash(x * 9 + i, y, 8) * 0.25));
      }
      if (c === 'D') addDoor(x, y, turn);
      if (c === 'E') addGate(x, y, turn);
    }

    function addItem(it) {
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
      const wood = shade(0x7a4a28, 0.9);
      for (let i = 0; i <= 4; i++) place(0, 0.03 + i * 0.385, 1, 0.05, 0.2, wood, 'box');
      [-0.48, 0.48].forEach((u) => place(u, H / 2, 0.05, H, 0.2, wood, 'box'));
      for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
        const s = r * 8 + i + (d[0] * 3 + d[1]) * 50 + 200;
        if (hash(nx, ny, s) < 0.12) continue;
        const h = 0.2 + hash(nx, ny, s + 400) * 0.11;
        place(-0.4 + i * 0.114, 0.055 + r * 0.385 + h / 2, 0.1, h, 0.07, shade(BOOKS[(hash(nx, ny, s + 800) * 6) | 0], 0.9), 'stone');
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
      lightsrc.push({ x: x + 0.5 + out[0] * 0.55, y: y + 0.5 + out[1] * 0.55, h: 0.8, color: 0xffc870, k: 1.3, seed: 0 });
    }

    const stickGeo = cyl(0.024, 0.016, 0.26, 7), flameGeo = new T.ConeGeometry(0.05, 0.2, 8), cupGeo = cyl(0.042, 0.026, 0.05, 8);
    flameGeo.translate(0, 0.08, 0);
    function addTorch(f) {
      const g = new T.Group(); g.position.set(f.cx, 0.92, f.cy); g.rotation.y = f.ry; level.add(g);
      const arm = new T.Group(); arm.position.z = 0.15; arm.rotation.x = 0.32; g.add(arm);
      mesh(stickGeo, M.wood, arm); mesh(cupGeo, M.iron, arm, 0, 0.14, 0); mesh(boxGeo, M.iron, g, 0, -0.04, 0.1, 0.03, 0.03, 0.1);
      const fl = new T.Group(); fl.position.set(0, 0.16, 0.2); g.add(fl);
      const a = mesh(flameGeo, M.flameOut, fl), b = mesh(flameGeo, M.flameIn, fl, 0, 0, 0, 0.55);
      const h = halo(0xff8a30, 1.0, 0.55); h.position.set(0, 0.24, 0.2); g.add(h);
      const o = { g: g, a: a, b: b, halo: h, x: f.cx, y: f.cy, seed: 0.1 + hash(f.x, f.y, 60) * 9 };
      torches.push(o);
      lightsrc.push({ x: f.cx + f.n[0] * 0.3, y: f.cy + f.n[1] * 0.3, h: 1.15, color: 0xff8f3a, k: 1.5, seed: o.seed, torch: o });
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
      return { g: g, mat: mat, halo: h, s: s };
    }

    /* ---------- Bewegung ---------- */

    function clearLine(x0, y0, x1, y1) {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2);
      for (let i = 1; i < n; i++) if (G.isSolid(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(y0 + (y1 - y0) * i / n))) return false;
      return true;
    }

    function tick(dt) {
      for (const d of doors) {
        if (G.map[d.y][d.x] === 'D') continue;
        /* Die Tür schwingt vom Kind weg. */
        if (!d.dir) d.dir = ((G.px - d.x - 0.5) * Math.sin(d.turn) + (G.py - d.y - 0.5) * Math.cos(d.turn)) > 0 ? 1 : -1;
        d.open = Math.min(1, d.open + dt * 1.3);
      }

      /* Die nächsten Wandlichter leuchten wirklich, die anderen glimmen nur. */
      const want = lightsrc.map((s) => ({ s: s, c: Math.hypot(s.x - G.px, s.y - G.py) + (clearLine(G.px, G.py, s.x, s.y) ? 0 : 3.5) }))
        .sort((a, b) => a.c - b.c).slice(0, wallLights.length).map((o) => o.s);
      for (const l of wallLights) {
        const u = l.userData;
        if (u.src && want.indexOf(u.src) >= 0) { u.k = Math.min(1, u.k + dt * 2.5); continue; }
        u.k = Math.max(0, u.k - dt * 3.5);
        if (u.k > 0) continue;
        u.src = want.find((s) => !wallLights.some((o) => o.userData.src === s)) || null;
        if (u.src) { l.position.set(u.src.x, u.src.h, u.src.y); l.color.setHex(u.src.color); }
      }

      for (const o of ghostObjs) {
        const to = -Math.atan2(G.py - o.gh.y, G.px - o.gh.x);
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

    function poseHero(t) {
      const dx = G.dirX, dy = G.dirY, third = G.camBack > 0.45, L = G.lamp, I = G.lampI;
      const walk = G.moving ? Math.sin(G.walkPhase) : 0, hop = G.moving ? Math.abs(Math.cos(G.walkPhase)) * 0.015 : 0;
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
      lantern.intensity = (L.emergency ? 2.4 : 3.6 + L.r * 0.8) * I;
      near.position.set(G.px - dx * 0.1, 0.75, G.py - dy * 0.1); near.intensity = (L.emergency ? 0.35 : 0.5 + L.r * 0.05) * I;
      beam.visible = third; beam.position.set(lx, lh, lz); beam.rotation.y = -G.ang;
      const len = L.r * 0.62, rad = Math.tan(L.half * Math.PI / 180) * len;
      beam.scale.set(len, rad * 0.7, rad); beam.material.uniforms.k.value = (L.emergency ? 0.05 : 0.1) * I;

      funki.g.position.set(G.funki.x, 0.72 + 0.04 * Math.sin(t * 5), G.funki.y); funki.g.rotation.y = -G.ang;
      funkiLight.position.copy(funki.g.position);
      /* Zu nah an der Kamera würde Funki das halbe Bild verdecken. */
      funki.g.visible = Math.hypot(G.funki.x - G.px + dx * G.camBack, G.funki.y - G.py + dy * G.camBack) > 1.1;
      funki.wings.forEach((w) => { w.rotation.x = w.userData.s * Math.sin(t * 38) * 0.7; });
    }

    function poseRoom(t) {
      for (const o of itemObjs) {
        o.g.visible = !o.it.taken;
        o.g.position.y = 0.26 + 0.04 * Math.sin(t * 3 + o.it.seed); o.s.rotation.y = t * 1.6 + o.it.seed;
      }
      for (const o of torches) {
        const k = 1 + 0.13 * Math.sin(t * 11 + o.seed) + 0.08 * Math.sin(t * 23 + o.seed * 3);
        o.a.scale.set(1, k, 1); o.b.scale.set(0.55, 0.6 * (2 - k), 0.55); o.a.rotation.z = 0.12 * Math.sin(t * 7 + o.seed); o.halo.material.opacity = 0.42 * k;
      }
      for (const l of wallLights) {
        const s = l.userData.src;
        const flicker = s && s.torch ? 1 + 0.1 * Math.sin(t * 11 + s.seed) + 0.06 * Math.sin(t * 23 + s.seed * 3) : 1;
        l.intensity = s ? l.userData.k * s.k * flicker : 0;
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
      o.g.position.set(g.x, 0.05 + g.hopH + 0.03 * Math.sin(t * 2 + g.seed), g.y);
      o.inner.rotation.y = o.yaw;
      o.inner.rotation.z = 0.05 * Math.sin(s * 1.7); o.inner.rotation.x = 0.06 * Math.sin(s * 2.3);
      const sq = g.type === 2 ? (g.grounded && !g.friend ? 0.93 + 0.04 * Math.sin(s * 9) : 1.05) : 1 + 0.025 * Math.sin(s * 3);
      o.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      o.springs.forEach((p) => { p.scale.y = g.grounded ? 0.7 : 1.35; });
      tmpC.setHex(GREY); tmpC2.setHex(GHOST_COL[g.type]); o.col.copy(tmpC).lerp(tmpC2, k);
      o.mat.color.copy(o.col).multiplyScalar(0.45); o.mat.emissive.copy(o.col); o.mat.emissiveIntensity = 0.12 + 0.48 * k;
      o.body.visible = !g.hidden; o.mouth.visible = !g.hidden;
      o.halo.material.color.copy(o.col); o.halo.material.opacity = g.hidden ? 0 : 0.1 + 0.3 * k;
      o.mouth.scale.y = happy ? -1 : 1; o.mouth.position.y = happy ? -0.085 : -0.12;
      o.cheeks.forEach((c) => { c.visible = happy && !g.hidden; });
      const blink = (t * 0.6 + g.seed) % 4 < 0.1 ? 0.12 : 1;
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
      for (const o of ghostObjs) poseGhost(o, t);
      /* Bunte Geister färben den Raum ein. */
      const lit = ghostObjs.filter((o) => o.gh.prog > 0.05).sort((a, b) => dist(a) - dist(b));
      ghostLights.forEach(function (l, i) {
        const o = lit[i];
        l.intensity = o ? 1.5 * o.gh.prog : 0;
        if (o) { l.position.set(o.gh.x, o.g.position.y + 0.45, o.gh.y); l.color.setHex(GHOST_COL[o.gh.type]); }
      });
      const k = clamp(G.camBack / 2, 0, 1);
      camera.position.set(G.px - G.dirX * G.camBack, 0.6 + 0.66 * k, G.py - G.dirY * G.camBack);
      camera.lookAt(camera.position.x + G.dirX, camera.position.y - 0.27 * k, camera.position.z + G.dirY);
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
      if (quality === 'hoch') composer.render(); else renderer.render(scene, camera);
    }

    setQuality(quality);
    return {
      load: load, tick: tick, render: render, setQuality: setQuality,
      info: function () { return { torches: torches.length, doors: doors.length, ghosts: ghostObjs.length, geometries: renderer.info.memory.geometries, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; }
    };
  }

  return { create: create, THEMES: THEMES };
})();
