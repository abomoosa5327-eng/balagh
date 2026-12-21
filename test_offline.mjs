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


await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},sid);
await send('Page.navigate',{url:process.argv[2]},sid);
await sleep(4000);
const r1=await send('Runtime.evaluate',{expression:'(async()=>{const r=await navigator.serviceWorker.ready; const ks=await caches.keys(); const c=await caches.open(ks[0]); const reqs=await c.keys(); return ks[0]+" cached:"+reqs.length;})()',awaitPromise:true,returnByValue:true},sid);
console.log('SW '+(r1.result&&r1.result.result?r1.result.result.value:'?'));
await send('Network.enable',{},sid);
await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0},sid);
await send('Page.reload',{},sid);
await sleep(3000);
const r2=await send('Runtime.evaluate',{expression:'document.title+" | cards:"+document.querySelectorAll(".book-card").length+" | online:"+navigator.onLine',returnByValue:true},sid);
console.log('OFFLINE '+(r2.result&&r2.result.result?r2.result.result.value:'?'));
chrome.kill(); ws.close(); process.exit(0);
