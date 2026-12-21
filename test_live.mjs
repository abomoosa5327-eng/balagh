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


const results = [];
function log(k, v) { results.push(k + '=' + v); }

async function openPage(url, w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true }, sid);
  await send('Page.navigate', { url }, sid);
  await sleep(2200);
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
  if (r.result && r.result.exceptionDetails) return 'ERR:' + JSON.stringify(r.result.exceptionDetails.text || '');
  return r.result && r.result.result ? r.result.result.value : null;
}

const pageUrl = process.argv[2];
const vw = +process.argv[3] || 390;
const vh = +process.argv[4] || 844;
const origin = new URL(pageUrl).origin;
const langQ = (new URL(pageUrl).search) || '';
await send('Browser.grantPermissions', { origin: new URL(pageUrl).origin, permissions: ['clipboardReadWrite','clipboardSanitizedWrite'] });
await openPage(pageUrl, vw, vh);

log('url', await ev('location.href'));
log('title', await ev('document.title'));
log('jsErrors', await ev('(window.__err||[]).length||0'));
log('sections', await ev('document.querySelectorAll(".book-card").length'));
log('chips', await ev('[...document.querySelectorAll(".book-card .chip")].map(c=>c.textContent.trim()).join(" | ")'));
log('manifest', await ev('!!document.querySelector("link[rel=manifest]")'));
log('sw', await ev('(async()=>{ if(!navigator.serviceWorker) return "nosw"; const r=await navigator.serviceWorker.getRegistration(); return r? "registered":"none"; })()'));

// section page
await openPage(origin + '/islam-intro/' + langQ, vw, vh);
log('secItems', await ev('document.querySelectorAll(".part-item").length'));
log('secCopyBtns', await ev('document.querySelectorAll("[data-copy-part]").length'));
log('secCopyChip', await ev('(document.querySelector("[data-copy-chip]")||{}).textContent'));
await ev('document.querySelector("#copyLangSel").value="es"; document.querySelector("#copyLangSel").dispatchEvent(new Event("change"))');
log('copyChipAfterEs', await ev('(document.querySelector("[data-copy-chip]")||{}).textContent'));

// topic page
await openPage(origin + '/islam-intro/what-is-islam/' + langQ, vw, vh);
log('parts', await ev('document.querySelectorAll(".seg").length'));
log('langs', await ev('[...document.querySelectorAll("#partLangSel option")].map(o=>o.value).join(",")'));
log('visibleLang', await ev('(document.querySelector(".ploc:not([hidden])")||{}).getAttribute?document.querySelector(".ploc:not([hidden])").getAttribute("data-lang"):"?"'));
await ev('const s=document.querySelector("#partLangSel"); s.value="es"; s.dispatchEvent(new Event("change"))');
await sleep(500);
log('afterSwitchLang', await ev('(document.querySelector(".ploc:not([hidden])")||{}).getAttribute?document.querySelector(".ploc:not([hidden])").getAttribute("data-lang"):"?"'));
log('esTextStarts', await ev('(document.querySelector(".ploc:not([hidden]) p")||{}).textContent.slice(0,60)'));
await ev('document.querySelector("[data-act=copy]").click()');
await sleep(400);
log('copyToast', await ev('(document.querySelector(".toast")||{}).textContent||"none"'));
await ev('document.querySelector("[data-act=copy-title]").click()');
await sleep(400);
log('copyTitleToast', await ev('(document.querySelector(".toast")||{}).textContent||"none"'));
await ev('document.querySelector("[data-copy-part=\\"1\\"]").click()');
await sleep(400);
log('partCopyToast', await ev('(document.querySelector(".toast")||{}).textContent||"none"'));
await ev('document.querySelector("[data-act=design]").click()');
await sleep(700);
log('designSheet', await ev('document.querySelector("#designSheet").classList.contains("on")'));
log('canvas', await ev('const c=document.querySelector("#cardCanvas"); c? c.width+"x"+c.height : "none"'));
log('cardTitleField', await ev('(document.querySelector("#fTitle")||{}).value?.slice(0,40)'));
log('shareBtn', await ev('!!document.querySelector("[data-act=share]")'));
log('themeBtn', await ev('!!document.querySelector("#btnSettings")'));

// admin
await openPage(origin + '/admin/', vw, vh);
log('adminLogin', await ev('!document.querySelector("#login").hidden'));
log('adminMainHidden', await ev('document.querySelector("#main").hidden'));

console.log('RESULT ' + results.join('\nRESULT '));
chrome.kill(); ws.close(); process.exit(0);
