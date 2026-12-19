'use strict';
/* Spielt im Headless-Browser: alle Beispiele starten, dann Menü → Editor → Testen → Gewinnen.
   Browser selbst wählen: Umgebungsvariable BROWSER auf den Pfad setzen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const browser = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find((p) => p && fs.existsSync(p));

/* Läuft in der Seite, nicht in Node. */
async function scenario() {
  const out = { errors: window.__errs, examples: [] };
  const $ = (id) => document.getElementById(id);
  const lf = window.__lf;
  try {
    for (let i = 0; i < LevelTools.EXAMPLES.length; i++) {
      lf.start(i);
      for (let n = 0; n < 30; n++) lf.step(1 / 60);
      const px = $('screen').getContext('2d').getImageData(0, 0, 320, 180).data;
      const colors = new Set();
      for (let p = 0; p < px.length; p += 4) colors.add((px[p] << 16) | (px[p + 1] << 8) | px[p + 2]);
      out.examples.push({ playing: lf.state().playing, colors: colors.size });
    }
    $('menuBtn').click();
    out.menu = !$('menu').hidden;
    $('toEditor').click();
    out.editor = !$('editor').hidden;
    const text = SentenceLang.EXAMPLES[1].text;
    $('senttext').value = text;
    $('edTest').click();
    await new Promise((r) => setTimeout(r, 50));
    out.game = !$('game').hidden && lf.state().playing;

    /* Kürzester Weg vom Start zum Ausgang, dann wirklich hinlaufen. */
    const lv = SentenceLang.compile(text).parsed;
    const id = (c) => c[0] + ',' + c[1];
    const from = { [id(lv.start)]: null };
    const queue = [lv.start];
    while (queue.length) {
      const c = queue.shift();
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = [c[0] + d[0], c[1] + d[1]];
        if (id(n) in from || '#B'.includes(lv.rows[n[1]][n[0]])) continue;
        from[id(n)] = c; queue.push(n);
      }
    }
    const way = [];
    for (let c = lv.exit; c; c = from[id(c)]) way.unshift(c);
    lf.keys.up = true;
    let steps = 0;
    for (const c of way) {
      while (lf.state().playing && steps < 6000) {
        const s = lf.state(), dx = c[0] + 0.5 - s.px, dy = c[1] + 0.5 - s.py;
        if (Math.hypot(dx, dy) < 0.15) break;
        lf.set({ ang: Math.atan2(dy, dx) });
        lf.step(1 / 60); steps++;
      }
    }
    lf.keys.up = false;
    out.steps = steps;
    out.won = !$('win').hidden;
    out.winTitle = $('winTitle').textContent;
    $('winEdit').click();
    out.backInEditor = !$('editor').hidden;
  } catch (e) { out.errors.push(String(e.stack || e)); }
  const pre = document.createElement('pre');
  pre.id = 'lf-result';
  pre.textContent = encodeURIComponent(JSON.stringify(out));
  document.body.appendChild(pre);
}

test('Menü → Editor → Testen → Gewinnen', { skip: browser ? false : 'Kein Chrome oder Edge gefunden' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-test-'));
  try {
    for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.js')) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const catcher = '<script>window.__errs=[];addEventListener("error",e=>__errs.push(e.message));</script>';
    const page = path.join(dir, 'index.html');
    fs.writeFileSync(page, catcherFirst(html, catcher) + '<script>(' + scenario + ')();</script>');
    const r = spawnSync(browser, ['--headless=new', '--edge-skip-compat-layer-relaunch', '--disable-gpu', '--no-first-run', '--disable-extensions',
      '--user-data-dir=' + path.join(dir, 'profil'), '--virtual-time-budget=5000', '--dump-dom',
      require('node:url').pathToFileURL(page).href], { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 26 });
    const m = /<pre id="lf-result">([^<]*)<\/pre>/.exec(r.stdout || '');
    assert.ok(m, 'Keine Antwort aus dem Browser. ' + (r.error || '') + (r.stderr || '').slice(-800));
    const out = JSON.parse(decodeURIComponent(m[1]));
    assert.deepEqual(out.errors, []);
    assert.equal(out.examples.length, 3);
    for (const e of out.examples) { assert.equal(e.playing, true); assert.ok(e.colors > 50, 'Bild fast leer: ' + e.colors); }
    for (const k of ['menu', 'editor', 'game', 'won', 'backInEditor']) assert.equal(out[k], true, k + ' ' + JSON.stringify(out));
    assert.equal(out.winTitle, 'Geschafft!');
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { /* Browser gibt Dateien manchmal spät frei */ }
  }
});

function catcherFirst(html, s) {
  return /<!doctype[^>]*>/i.test(html) ? html.replace(/<!doctype[^>]*>/i, (d) => d + s) : s + html;
}
