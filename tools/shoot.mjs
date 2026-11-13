// Screenshot + QA through headless Chrome's DevTools Protocol. Zero dependencies (Node 22+).
//
//   node tools/shoot.mjs <url> [outDir=shots] [plan.json]
//
// Without a plan it shoots desktop-early (0.35s), desktop (1440x900) and mobile (390x844),
// then prints a QA report: console errors, failed requests, horizontal overflow, fonts,
// broken images and WebGL support.
//
// A plan is a JSON array of shots:
//   { "name": "work", "w": 1440, "h": 900, "mobile": false, "wait": 2500, "full": false,
//     "reducedMotion": false, "qa": true,
//     "actions": [ {"wheel": 900}, {"scrollTo": "#work"}, {"move": [700, 450]},
//                  {"click": "#selector"}, {"hold": ["#selector", 1600]}, {"key": "Escape"},
//                  {"eval": "js expression"}, {"wait": 800} ] }
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [url, outDir = 'shots', planPath] = process.argv.slice(2);
if (!url) {
  console.error('usage: node tools/shoot.mjs <url> [outDir] [plan.json]');
  process.exit(1);
}

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge not found; set CHROME_PATH');

const DEFAULT_PLAN = [
  { name: 'desktop-early', w: 1440, h: 900, wait: 350, early: true },
  { name: 'desktop', w: 1440, h: 900, wait: 3000, qa: true },
  { name: 'mobile', w: 390, h: 844, mobile: true, wait: 3000, qa: true },
];
const plan = planPath ? JSON.parse(readFileSync(planPath, 'utf8')) : DEFAULT_PLAN;
mkdirSync(outDir, { recursive: true });

const port = 9300 + Math.floor(Math.random() * 600);
const profile = join(tmpdir(), `shoot-profile-${port}`);
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function browserWs() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      return (await r.json()).webSocketDebuggerUrl;
    } catch {
      await sleep(150);
    }
  }
  throw new Error('Chrome did not expose a debugging port');
}

const ws = new WebSocket(await browserWs());
await new Promise((r, j) => {
  ws.onopen = r;
  ws.onerror = j;
});
let seq = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(`${msg.error.message} ${msg.error.data || ''}`)) : resolve(msg.result);
  } else if (msg.method) {
    for (const l of listeners) l(msg);
  }
};
const send = (method, params = {}, sessionId) => {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
};

const QA_JS = `(() => {
  const vw = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll('body *')].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width && r.right > vw + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('[data-qa-allow-overflow]');
  }).slice(0, 6).map(e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : ''));
  const imgs = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => i.src.slice(-70));
  const fonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '') + ' ' + f.weight + (f.style !== 'normal' ? ' ' + f.style : ''));
  const h1 = document.querySelector('h1');
  let webgl = false; try { webgl = !!document.createElement('canvas').getContext('webgl'); } catch (e) {}
  return {
    title: document.title,
    viewport: vw, scrollWidth: document.documentElement.scrollWidth,
    horizontalOverflow: document.documentElement.scrollWidth > vw + 1, overflowingElements: wide,
    pageHeight: document.documentElement.scrollHeight,
    brokenImages: imgs, fontsLoaded: [...new Set(fonts)], webgl,
    h1: h1 ? { text: h1.innerText.slice(0, 80), fontSize: getComputedStyle(h1).fontSize, font: getComputedStyle(h1).fontFamily.slice(0, 50) } : null,
  };
})()`;

const report = { url, chrome: CHROME, shots: [] };

for (const shot of plan) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const errors = [];
  const failed = [];
  const onMsg = (msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails?.exception?.description?.split('\n')[0] || p.exceptionDetails?.text);
    if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning'))
      errors.push(`console.${p.type}: ` + p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200));
    if (msg.method === 'Log.entryAdded' && p.entry.level === 'error') errors.push(`log: ${p.entry.text} ${p.entry.url || ''}`.slice(0, 220));
    if (msg.method === 'Network.loadingFailed' && !p.canceled) failed.push(`${p.errorText} ${p.requestId}`);
    if (msg.method === 'Network.responseReceived' && p.response.status >= 400) failed.push(`${p.response.status} ${p.response.url.slice(0, 120)}`);
  };
  listeners.add(onMsg);
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Network.enable');
  await s('Log.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: shot.w, height: shot.h, deviceScaleFactor: shot.dpr || 1, mobile: !!shot.mobile });
  if (shot.mobile) {
    await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await s('Emulation.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    });
  }
  if (shot.reducedMotion) await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  let loadedResolve;
  const loaded = new Promise((r) => (loadedResolve = r));
  const onLoad = (msg) => msg.sessionId === sessionId && msg.method === 'Page.loadEventFired' && loadedResolve();
  listeners.add(onLoad);
  await s('Page.navigate', { url: shot.url || url });
  if (!shot.early) await Promise.race([loaded, sleep(30000)]);
  await sleep(shot.wait ?? 2500);

  const center = async (sel) => {
    const { result } = await s('Runtime.evaluate', {
      expression: `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; })()`,
      returnByValue: true,
    });
    if (!result.value) throw new Error(`selector not found: ${sel}`);
    await sleep(120);
    return result.value;
  };
  const mouse = (type, x, y, extra = {}) => s('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });

  for (const a of shot.actions || []) {
    try {
      if (a.wait) await sleep(a.wait);
      if (a.wheel) {
        const steps = Math.max(1, Math.round(Math.abs(a.wheel) / 120));
        for (let i = 0; i < steps; i++) {
          await s('Input.dispatchMouseEvent', { type: 'mouseWheel', x: shot.w / 2, y: shot.h / 2, deltaX: 0, deltaY: Math.sign(a.wheel) * 120 });
          await sleep(16);
        }
      }
      if (a.scrollTo !== undefined) {
        const expr = typeof a.scrollTo === 'number'
          ? `window.__lenis ? window.__lenis.scrollTo(${a.scrollTo}, {immediate:true, force:true}) : window.scrollTo(0, ${a.scrollTo})`
          : `(() => { const e = document.querySelector(${JSON.stringify(a.scrollTo)}); const y = e.getBoundingClientRect().top + scrollY; window.__lenis ? window.__lenis.scrollTo(y, {immediate:true, force:true}) : window.scrollTo(0, y); })()`;
        await s('Runtime.evaluate', { expression: expr });
        await sleep(a.settle ?? 900);
      }
      if (a.move) {
        await mouse('mouseMoved', a.move[0], a.move[1], { button: 'none' });
        await sleep(60);
      }
      if (a.hover) {
        const [x, y] = await center(a.hover);
        for (let i = 4; i >= 0; i--) {
          await mouse('mouseMoved', x - i * 14, y - i * 6, { button: 'none' });
          await sleep(40);
        }
      }
      if (a.click) {
        const [x, y] = await center(a.click);
        await mouse('mouseMoved', x, y, { button: 'none' });
        await mouse('mousePressed', x, y);
        await mouse('mouseReleased', x, y);
      }
      if (a.tap) {
        const [x, y] = await center(a.tap);
        await s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      if (a.hold) {
        const [sel, ms] = a.hold;
        const [x, y] = await center(sel);
        await mouse('mouseMoved', x, y, { button: 'none' });
        await mouse('mousePressed', x, y);
        await sleep(ms);
        await mouse('mouseReleased', x, y);
      }
      if (a.key) {
        await s('Input.dispatchKeyEvent', { type: 'keyDown', key: a.key, code: a.key, windowsVirtualKeyCode: a.key === 'Escape' ? 27 : 0 });
        await s('Input.dispatchKeyEvent', { type: 'keyUp', key: a.key, code: a.key, windowsVirtualKeyCode: a.key === 'Escape' ? 27 : 0 });
      }
      if (a.eval) {
        const r = await s('Runtime.evaluate', { expression: a.eval, awaitPromise: true, returnByValue: true });
        if (a.log) console.log(`[${shot.name}] eval →`, JSON.stringify(r.result.value));
      }
      if (a.after) await sleep(a.after);
    } catch (e) {
      errors.push(`action ${JSON.stringify(a)} failed: ${e.message}`);
    }
  }

  let clip;
  if (shot.full) {
    const m = await s('Page.getLayoutMetrics');
    clip = { x: 0, y: 0, width: shot.w, height: Math.min(m.cssContentSize.height, 16000), scale: 1 };
  }
  const shotRes = await s('Page.captureScreenshot', { format: shot.jpeg ? 'jpeg' : 'png', quality: shot.jpeg ? 82 : undefined, captureBeyondViewport: !!shot.full, clip });
  const file = join(outDir, `${shot.name}.${shot.jpeg ? 'jpg' : 'png'}`);
  writeFileSync(file, Buffer.from(shotRes.data, 'base64'));

  const entry = { name: shot.name, file, errors: [...new Set(errors)], failedRequests: [...new Set(failed)] };
  if (shot.qa) {
    const { result } = await s('Runtime.evaluate', { expression: QA_JS, returnByValue: true });
    entry.qa = result.value;
  }
  report.shots.push(entry);
  listeners.delete(onMsg);
  listeners.delete(onLoad);
  await send('Target.closeTarget', { targetId });
}

writeFileSync(join(outDir, 'qa.json'), JSON.stringify(report, null, 2));
for (const sh of report.shots) {
  console.log(`\n■ ${sh.name} → ${sh.file}`);
  if (sh.errors.length) console.log('  errors:', sh.errors);
  if (sh.failedRequests.length) console.log('  failed:', sh.failedRequests);
  if (sh.qa) console.log('  qa:', JSON.stringify(sh.qa));
}
ws.close();
chrome.kill();
await sleep(400);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {}
process.exit(0);
