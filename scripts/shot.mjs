#!/usr/bin/env node
/**
 * Dev-only screenshot + console check: drives a headless Chrome over CDP so each milestone can be
 * verified visually without adding a test dependency.
 *   node scripts/shot.mjs --url http://127.0.0.1:8787/ --out /tmp/shot.png [--dark] [--mobile]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : true;
}

const url = arg('url', 'http://127.0.0.1:8787/');
const out = arg('out', '/tmp/shot.png');
const width = Number(arg('width', arg('mobile') ? 390 : 1280));
const height = Number(arg('height', arg('mobile') ? 844 : 900));
const dark = Boolean(arg('dark'));
const mobile = Boolean(arg('mobile'));
const waitFor = arg('wait', '#root');
const settleMs = Number(arg('settle', 700));
const port = Number(arg('port', 9333));

const profile = mkdtempSync(path.join(os.tmpdir(), 'yar-chrome-'));
const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForTargets(attempts = 40) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      // devtools endpoint not up yet
    }
    await sleep(250);
  }
  throw new Error('chrome devtools never became reachable');
}

const page = await waitForTargets();
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let nextId = 1;
const pending = new Map();
const problems = [];

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(`${message.error.message} (${methodOf(message.id)})`));
    else resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') {
    problems.push(message.params.exceptionDetails?.exception?.description ?? 'exception');
  }
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    problems.push(`${message.params.entry.source}: ${message.params.entry.text}`);
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    problems.push(message.params.args.map((item) => item.value ?? item.description ?? '').join(' '));
  }
});

const methods = new Map();
function send(method, params = {}) {
  const id = nextId++;
  methods.set(id, method);
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
function methodOf(id) {
  return methods.get(id) ?? 'unknown';
}

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  // Scale 1 keeps the PNG small enough to inspect; pass --scale 2 for a retina capture.
  deviceScaleFactor: Number(arg('scale', mobile ? 2 : 1)),
  mobile,
});
if (dark) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
}

await send('Page.navigate', { url });

// --eval runs JS after the page settles, so a real interaction can be captured, not just a render.
const evalScript = typeof arg('eval') === 'string' ? arg('eval') : null;

const deadline = Date.now() + 15_000;
let ready = false;
while (Date.now() < deadline && !ready) {
  const result = await send('Runtime.evaluate', {
    expression: `Boolean(document.querySelector(${JSON.stringify(waitFor)})?.children.length)`,
    returnByValue: true,
  });
  ready = result.result?.value === true;
  if (!ready) await sleep(200);
}
await sleep(settleMs);

if (evalScript) {
  const evaluated = await send('Runtime.evaluate', { expression: evalScript, awaitPromise: true, returnByValue: true });
  if (evaluated.exceptionDetails) problems.push(`eval: ${evaluated.exceptionDetails.exception?.description ?? 'error'}`);
  await sleep(settleMs);
}

// --dump "<js expression>" prints what the page actually rendered, for checks a screenshot can't make.
const dumpScript = typeof arg('dump') === 'string' ? arg('dump') : null;
let dumped = null;
if (dumpScript) {
  const result = await send('Runtime.evaluate', { expression: dumpScript, awaitPromise: true, returnByValue: true });
  dumped = result.result?.value ?? result.exceptionDetails?.exception?.description ?? null;
}

const clipArg = arg('clip'); // "x,y,w,h"; defaults to the whole viewport
const clip = typeof clipArg === 'string' ? clipArg.split(',').map(Number) : [0, 0, width, height];
// An explicit clip is required: a bare captureScreenshot returns a stale blank frame here.
// --zoom <0..1] shrinks the output so the whole layout stays legible in one preview image.
const shot = await send('Page.captureScreenshot', {
  format: 'png',
  clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: Number(arg('zoom', 1)) },
  captureBeyondViewport: false,
});
mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
writeFileSync(out, Buffer.from(shot.data, 'base64'));

const PROBE = `(() => {
  const selectors = ['body', 'aside', 'header', 'main', 'h1', 'nav a'];
  const rect = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
  };
  return JSON.stringify({
    family: getComputedStyle(document.body).fontFamily,
    dir: document.documentElement.dir,
    theme: document.documentElement.dataset.theme,
    title: document.title,
    fontsReady: document.fonts.status,
    vazirmatn: document.fonts.check('16px "Vazirmatn Variable"'),
    metrics: { viewport: [innerWidth, innerHeight], scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] },
    boxes: Object.fromEntries(selectors.map((selector) => [selector, rect(selector)])),
    probe: selectors.map((selector) => {
      const el = document.querySelector(selector);
      if (!el) return [selector, 'missing'];
      const cs = getComputedStyle(el);
      return [selector, {
        display: cs.display,
        opacity: cs.opacity,
        color: cs.color,
        bg: cs.backgroundColor,
        fontLoaded: cs.fontFamily.slice(0, 24),
        text: (el.textContent || '').trim().slice(0, 18),
      }];
    }),
  });
})()`;

const fonts = await send('Runtime.evaluate', { expression: PROBE, returnByValue: true });

const failed = [];
await new Promise((resolve) => {
  const onResponse = (event) => {
    if (event.params.response.status >= 400) failed.push(`${event.params.response.status} ${event.params.response.url}`);
  };
  const onFail = (event) => failed.push(`failed ${event.params.request.url}`);
  socket.addEventListener('message', (raw) => {
    const message = JSON.parse(raw.data);
    if (message.method === 'Network.responseReceived') onResponse(message);
    if (message.method === 'Network.loadingFailed') onFail(message);
  });
  setTimeout(resolve, 300);
});

console.log(JSON.stringify({ out, size: `${width}x${height}`, dark, mobile, page: JSON.parse(fonts.result.value), dumped, problems, failedRequests: failed }, null, 2));

socket.close();
chrome.kill('SIGKILL');
process.exit(0);
