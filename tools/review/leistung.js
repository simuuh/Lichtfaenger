'use strict';
/* Misst Ladezeit und Bildrate aller Levels auf «Hoch» und «Mittel»: node tools/review/leistung.js
   Dauert rund eine Minute. Daneben nichts anderes laufen lassen, sonst stimmen die Werte nicht. */
require('./edge.js').run(async function ({ ev }) {
  console.table(await ev(async function () {
    const lf = window.__lf, out = [], raf = () => new Promise((r) => requestAnimationFrame(r)), busy = () => !document.getElementById('loading').hidden;
    for (const q of ['hoch', 'mittel']) {
      lf.quality(q);
      for (let i = 0; i < LevelTools.EXAMPLES.length; i++) {
        const begin = performance.now(); lf.start(i);
        while (busy()) await raf();
        await raf();
        const ready = performance.now() - begin, d = [];
        for (let n = 0; n < 20; n++) await raf();
        lf.keys.up = true;
        let last = performance.now(); const end = last + 3500;
        for (let n = 0; last < end; n++) { lf.keys.right = n % 120 < 70; await raf(); const t = performance.now(); d.push(t - last); last = t; }
        lf.keys.up = lf.keys.right = false; d.sort((a, b) => a - b);
        const info = lf.view().info();
        out.push({ stufe: q, level: LevelTools.EXAMPLES[i].id, in3d: lf.is3d(), bereitMs: Math.round(ready), bilderProSekunde: +(1000 * d.length / d.reduce((a, b) => a + b, 0)).toFixed(1),
          p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1), langsamstesMs: +d[d.length - 1].toFixed(1), zeichenaufrufe: info.calls, dreiecke: info.triangles });
      }
    }
    return out;
  }));
}).catch((e) => { console.error(e.message); process.exitCode = 1; });
