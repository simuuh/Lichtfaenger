'use strict';
/* Erzeugt die PNG-Icons aus icons/icon.svg: node tools/icons.js
   Nach Änderungen am SVG laufen lassen. Braucht Chrome oder Edge. */
const fs = require('node:fs');
const path = require('node:path');
const { play } = require('../tests/browser.js');

const dir = path.join(__dirname, '..', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
/* Das Handy rundet die Ecken selbst, darum füllt das grosse Icon das ganze Quadrat. */
const jobs = [
  { file: 'icon-32.png', size: 32, svg },
  { file: 'icon-180.png', size: 180, svg: svg.replace('rx="14"', 'rx="0"') }
];

/* Läuft in der Seite, nicht in Node. */
async function draw(list) {
  const out = {};
  for (const j of list) {
    const img = new Image(j.size, j.size);
    img.src = 'data:image/svg+xml,' + encodeURIComponent(j.svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = j.size;
    c.getContext('2d').drawImage(img, 0, 0, j.size, j.size);
    out[j.file] = c.toDataURL('image/png');
  }
  return out;
}

play('() => (' + draw + ')(' + JSON.stringify(jobs) + ')', []).then(function (r) {
  if (r.errors.length) throw new Error(r.errors.join('\n'));
  Object.keys(r.result).forEach(function (file) {
    const data = Buffer.from(r.result[file].split(',')[1], 'base64');
    fs.writeFileSync(path.join(dir, file), data);
    console.log(file, data.length + ' Bytes');
  });
}).catch(function (e) { console.error(e.message); process.exitCode = 1; });
