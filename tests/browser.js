'use strict';
/* Hilfe für Browsertests: öffnet das Spiel headless, führt scenario in der Seite aus, liefert dessen Ergebnis.
   Browser selbst wählen: Umgebungsvariable BROWSER auf den Pfad setzen. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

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

async function play(scenario, flags) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-test-'));
  try {
    for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.js')) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    fs.cpSync(path.join(ROOT, 'bilder'), path.join(dir, 'bilder'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'vendor'), path.join(dir, 'vendor'), { recursive: true });
    const before = '<script>window.__errs=[];addEventListener("error",e=>__errs.push(e.message));console.error=(...a)=>__errs.push(a.join(" "));</script>';
    const after = '<script>(async()=>{let r=null;try{r=await (' + scenario + ')();}catch(e){__errs.push(String(e.stack||e));}' +
      'const p=document.createElement("pre");p.id="lf-result";p.textContent=encodeURIComponent(JSON.stringify({errors:__errs,result:r}));document.body.appendChild(p);})();</script>';
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<!doctype[^>]*>/i, (d) => d + before);
    const page = path.join(dir, 'index.html');
    fs.writeFileSync(page, html + after);
    const child = spawn(browser, ['--headless=new', '--edge-skip-compat-layer-relaunch', '--no-first-run', '--disable-extensions',
      '--user-data-dir=' + path.join(dir, 'profil'), '--virtual-time-budget=5000', '--dump-dom', ...flags, pathToFileURL(page).href]);
    let out = '', err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
    const timer = setTimeout(() => child.kill(), 120000);
    await new Promise((res, rej) => { child.on('close', res); child.on('error', rej); });
    clearTimeout(timer);
    const m = /<pre id="lf-result">([^<]*)<\/pre>/.exec(out);
    if (!m) throw new Error('Keine Antwort aus dem Browser. ' + err.slice(-800));
    return JSON.parse(decodeURIComponent(m[1]));
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { /* Browser gibt Dateien manchmal spät frei */ }
  }
}

module.exports = { play, skip: browser ? false : 'Kein Chrome oder Edge gefunden' };
