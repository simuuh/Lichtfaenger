'use strict';
/* Nimmt die Level-Bilder der Lobby in 3D auf «Hoch» auf: node tools/bilder.js
   Nach neuen Levels oder Änderungen an der Grafik laufen lassen. Braucht Chrome oder Edge und eine Grafikkarte.
   Standort und Blick stehen als photo in EXAMPLES (levels.js). */
const fs = require('node:fs');
const path = require('node:path');
const { play } = require('../tests/browser.js');

/* Läuft in der Seite, nicht in Node. */
async function shoot() {
  const lf = window.__lf, out = {};
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 50));
  lf.quality('hoch');
  LevelTools.EXAMPLES.forEach(function (e, i) {
    lf.start(i);
    const G = lf.game, p = e.photo, stand = { px: p[0], py: p[1], ang: p[2], third: false, light: 0 };
    for (let n = 0; n < 40; n++) { lf.set(stand); lf.step(0.05); }
    /* Ein Freund schaut ins Bild, auf dem letzten freien Feld vor der Kamera. */
    const g = G.ghosts[i % G.ghosts.length];
    let d = 1.2; while (d < 2.1 && !G.isSolid(Math.floor(p[0] + Math.cos(p[2]) * (d + 0.4)), Math.floor(p[1] + Math.sin(p[2]) * (d + 0.4)))) d += 0.1;
    const side = -0.35;
    g.x = p[0] + Math.cos(p[2]) * d - Math.sin(p[2]) * side; g.y = p[1] + Math.sin(p[2]) * d + Math.cos(p[2]) * side;
    G.ghosts.forEach((o) => { o.joy = 1; });
    g.hidden = false; g.friend = true; g.prog = 1; g.joy = 1; g.hopH = 0;
    for (let n = 0; n < 30; n++) lf.view().tick(0.05);
    lf.view().render();
    const c = document.createElement('canvas'); c.width = 480; c.height = 270;
    c.getContext('2d').drawImage(document.getElementById('screen3d'), 0, 0, 480, 270);
    out[e.id] = lf.is3d() ? c.toDataURL('image/jpeg', 0.86) : null;
  });
  return out;
}

play(shoot, ['--ignore-gpu-blocklist']).then(function (r) {
  if (r.errors.length) throw new Error(r.errors.join('\n'));
  const dir = path.join(__dirname, '..', 'bilder');
  fs.mkdirSync(dir, { recursive: true });
  Object.keys(r.result).forEach(function (id) {
    if (!r.result[id]) throw new Error('Kein 3D in diesem Browser.');
    const data = Buffer.from(r.result[id].split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, id + '.jpg'), data);
    console.log(id + '.jpg', Math.round(data.length / 1024) + ' KB');
  });
}).catch(function (e) { console.error(e.message); process.exitCode = 1; });
