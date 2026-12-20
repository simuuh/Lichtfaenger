'use strict';
/* Steuert einen einzigen unsichtbaren Edge oder Chrome auf der echten Grafikkarte, mit eigenem, leerem Profil.
   Gibt es nur Software-Grafik, bricht er ab: Die macht den PC unbrauchbar und die Messwerte falsch.
   run(async ({ ev, cmd, shot, size, open, frames }) => { … }) */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process'), { pathToFileURL } = require('node:url');
const ROOT = path.join(__dirname, '..', '..');
const BROWSER = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && fs.existsSync(p));

async function run(work, out) {
  if (!BROWSER) throw new Error('Kein Edge oder Chrome gefunden. BROWSER auf den Pfad setzen.');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lf-review-'));
  const child = spawn(BROWSER, ['--headless=new', '--edge-skip-compat-layer-relaunch', '--no-first-run', '--disable-extensions', '--mute-audio', '--disable-software-rasterizer',
    '--remote-debugging-port=0', '--window-size=1280,900', '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = new Promise((r) => child.on('exit', r)), timer = setTimeout(() => { console.error('Zeitlimit erreicht.'); process.exitCode = 1; child.kill(); }, 240000);
  let ws;
  try {
    const url = await new Promise(function (res, rej) {
      let text = '';
      child.stderr.on('data', (d) => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) res(m[0]); });
      child.on('error', rej); child.on('exit', () => rej(new Error('Browser beendet. ' + text.slice(-300))));
    });
    const tabs = await (await fetch('http://127.0.0.1:' + new URL(url).port + '/json')).json();
    ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    const open = new Map(), errors = [];
    let id = 0, loaded = null;
    ws.onclose = () => { for (const p of open.values()) p[1](new Error('Verbindung zum Browser beendet.')); };
    ws.onmessage = function (m) {
      const d = JSON.parse(m.data);
      if (d.id) { const p = open.get(d.id); open.delete(d.id); if (d.error) p[1](new Error(d.error.message)); else p[0](d.result); }
      else if (d.method === 'Page.loadEventFired' && loaded) loaded();
      else if (d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value || a.description).join(' '));
    };
    const cmd = (method, params) => new Promise((r, j) => { open.set(++id, [r, j]); ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); });
    /* Führt fn in der Seite aus. arg muss sich als JSON schreiben lassen. */
    const ev = async function (fn, arg) {
      const r = await cmd('Runtime.evaluate', { expression: '(' + fn + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')', awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
      return r.result.value;
    };
    const load = async () => { const p = new Promise((r) => { loaded = r; }); await cmd('Page.navigate', { url: pathToFileURL(path.join(ROOT, 'index.html')).href }); await p; };
    const size = (w, h, mobile) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
    const shot = async (name) => { const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(r.data, 'base64')); };
    const frames = (n) => ev(async (k) => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); }, n);
    await cmd('Page.enable'); await cmd('Runtime.enable');
    const gpu = await ev(function () {
      const g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info');
      return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unbekannt';
    });
    console.log('Grafik: ' + gpu);
    if (/swiftshader|basic render|llvmpipe|software|unbekannt/i.test(gpu)) throw new Error('Keine echte Grafikkarte. Abgebrochen.');
    await size(1280, 900); await load();
    await work({ ev: ev, cmd: cmd, shot: shot, size: size, open: load, frames: frames });
    console.log('Fehler in der Seite: ' + (errors.length ? '\n' + errors.join('\n') : 'keine'));
    if (errors.length) process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    if (ws) ws.close();
    child.kill(); await gone;
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { /* Browser gibt Dateien manchmal spät frei */ }
  }
}
module.exports = { run };
