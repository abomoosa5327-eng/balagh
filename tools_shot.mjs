import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [,, url, out, wStr, hStr, script] = process.argv;
const w = +wStr || 390, h = +hStr || 844;
const port = 9500 + Math.floor(Math.random() * 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn('google-chrome', [
  '--headless=new', `--remote-debugging-port=${port}`, '--no-sandbox', '--disable-dev-shm-usage',
  '--disable-gpu', '--hide-scrollbars', 'about:blank'
], { stdio: 'ignore' });

let wsUrl;
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); wsUrl = (await r.json()).webSocketDebuggerUrl; break; }
  catch (e) { await sleep(100); }
}
if (!wsUrl) { console.error('chrome did not start'); chrome.kill(); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let idc = 0; const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
function send(method, params = {}, sessionId) {
  const id = ++idc;
  const msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  ws.send(JSON.stringify(msg));
  return new Promise((res) => pending.set(id, res));
}

const t = await send('Target.createTarget', { url: 'about:blank' });
const targetId = t.result.targetId;
const at = await send('Target.attachToTarget', { targetId, flatten: true });
const sid = at.result.sessionId;

await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }, sid);
await send('Page.enable', {}, sid);
await send('Runtime.enable', {}, sid);
await send('Page.navigate', { url }, sid);
await sleep(1600);

if (script) {
  const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true }, sid);
  const val = r.result && r.result.result ? r.result.result.value : JSON.stringify(r.result);
  console.log('EVAL:', String(val).slice(0, 600));
  if (typeof val === 'string' && val.indexOf('data:image/') === 0) {
    fs.writeFileSync(out, Buffer.from(val.split(',')[1], 'base64'));
    console.log('saved-canvas', out);
    chrome.kill(); ws.close(); process.exit(0);
  }
  await sleep(900);
}

const full = process.env.SHOT_VIEWPORT !== '1';
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full }, sid);
if (!shot.result || !shot.result.data) { console.error('no screenshot', JSON.stringify(shot).slice(0, 500)); }
else { fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64')); console.log('saved', out); }

chrome.kill();
ws.close();
process.exit(0);
