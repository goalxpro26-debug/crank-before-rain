// Crank Before Rain - shared headless harness for verify.js and
// sweep_levels.js. Serves dist/html5/<bundle>/ on localhost,
// drives headless Chrome (Playwright), state via document.title
// (CBR|screen=|level=|n=|pos=|held=|mask=|steps=|budget=|trades=|
// waits=|start_held=|mission=|param=|missionok=|score=|stars=|
// unlocked=|endless=|wave=|fails=|paused=|muted=|auto=|dbg=). GUI point (x, y) y-up in 1136x640 is clicked at
// page (x, 640 - y); held clicks ~900ms, key taps 150ms, waits
// are state-driven.
const { chromium } = require(
  '/home/hatch/workspace/tools/pw-shot/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');

const OUT = __dirname;
const PROJ = path.join(OUT, '..');
const W = 1136, H = 640;

const XY = {
  titlePlay: [700, 300], titleLevels: [545, 200],
  titleEndless: [855, 200], titleHowto: [700, 120],
  titleMute: [1030, 600], howtoClose: [568, 80],
  levelsBack: [568, 70],
  hudMute: [918, 616], hudPause: [982, 616], hudMenu: [1062, 616],
  trade: [936, 222], wait: [848, 152],
  undo: [1024, 152], reset: [936, 92],
  winNext: [568, 210], winReplay: [568, 130], winMenu: [568, 60],
  losePrimary: [568, 240], loseMenu: [568, 150],
  runoverNewRun: [568, 240], runoverMenu: [568, 150],
  pauseResume: [568, 410], pauseRestart: [568, 330],
  pauseMenu: [568, 250],
};
const levelXY = (n) => [218 + ((n - 1) % 4) * 240,
                        460 - Math.floor((n - 1) / 4) * 150];
// Node geometry from main/levels.lua (parsed below).
const nodeXY = (def, i) => [def.nodes[i - 1].x, def.nodes[i - 1].y];
const edgeBetween = (def, a, b) => def.edges.find((e) =>
  (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
const traderAt = (def, node) =>
  def.traders.find((t) => t.node === node) || null;

function parseLevels() {
  const defs = {};
  const lua = fs.readFileSync(
    path.join(PROJ, 'main', 'levels.lua'), 'utf8');
  const starts = [...lua.matchAll(/number\s*=\s*(\d+), name/g)];
  starts.forEach((m, idx) => {
    const n = parseInt(m[1]);
    const block = lua.slice(m.index,
      idx + 1 < starts.length ? starts[idx + 1].index : lua.length);
    const grab = (re) => {
      const g = block.match(re);
      return g ? g[1] : null;
    };
    const nodes = [...block.matchAll(
      /\{name="([^"]+)",x=(\d+),y=(\d+)\}/g)]
      .map((mm) => ({ name: mm[1], x: parseInt(mm[2]),
                      y: parseInt(mm[3]) }));
    const edgeStr = grab(/edges\s*=\s*\{([^}]*(?:\}[^}]*)*)\},\s*traders/) || '';
    const edges = [...edgeStr.matchAll(/\{(\d+),(\d+),(\d+),(\d+)\}/g)]
      .map((mm) => mm.slice(1).map((v) => parseInt(v)));
    const traders = [...block.matchAll(
      /\{node=(\d+),want=(\d+),give=(\d+),idx=(\d+)\}/g)]
      .map((mm) => ({ node: parseInt(mm[1]),
                      want: parseInt(mm[2]),
                      give: parseInt(mm[3]),
                      idx: parseInt(mm[4]) }));
    defs[n] = {
      number: n,
      name: grab(/name\s*=\s*"([^"]+)"/),
      n: parseInt(grab(/, n\s*=\s*(\d+)/) || '0'),
      nodes, edges, traders,
      startHeld: parseInt(grab(/start_held\s*=\s*(\d+)/) || '0'),
      mission: grab(/mission\s*=\s*"([^"]+)"/),
      param: parseInt(grab(/param\s*=\s*(\d+)/) || '0'),
      budget: parseInt(grab(/budget\s*=\s*(\d+)/) || '0'),
      botMinutes: parseInt(grab(/bot_minutes\s*=\s*(\d+)/) || '0'),
      botTrades: parseInt(grab(/bot_trades\s*=\s*(\d+)/) || '0'),
      botScore: parseInt(grab(/bot_score\s*=\s*(\d+)/) || '0'),
      botPath: (grab(/bot_path\s*=\s*\{([^}]*)\}/) || '')
        .split(',').filter((v) => v !== '')
        .map((v) => parseInt(v)),
    };
  });
  return defs;
}

function findBundleDir() {
  const base = path.join(PROJ, 'dist', 'html5');
  const candidates = [path.join(base, 'Crank Before Rain'), base];
  try {
    fs.readdirSync(base).sort()
      .forEach((d) => candidates.push(path.join(base, d)));
  } catch (e) { /* not built */ }
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'index.html'))) return c;
  }
  return null;
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json',
  '.txt': 'text/plain' };
function serveBundle(dir, port) {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]);
    if (rel === '/') rel = '/index.html';
    const full = path.join(dir, rel);
    if (!full.startsWith(dir) || !fs.existsSync(full) ||
        fs.statSync(full).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type':
      MIME[path.extname(full)] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(page, name, strict) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await page.screenshot(
        { path: path.join(OUT, name), timeout: 120000 });
    } catch (e) {
      console.log('SHOT RETRY ' + name + ': ' +
        e.message.split('\n')[0]);
      await sleep(3000);
    }
  }
  if (strict) throw new Error('screenshot failed: ' + name);
  console.log('SHOT FAILED (non-fatal): ' + name);
  return null;
}

async function state(page) {
  const title = await page.title();
  const m = {};
  title.split('|').forEach((part) => {
    const kv = part.split('=');
    if (kv.length === 2) m[kv[0]] = kv[1];
  });
  m._title = title;
  return m;
}
async function waitState(page, pred, timeoutMs, quiet) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await state(page);
    if (pred(s)) return s;
    await sleep(120);
  }
  const s = await state(page);
  if (!quiet) console.log('WAIT TIMEOUT last state: ' + s._title);
  return s;
}
async function clickHold(page, xy, pred, timeoutMs) {
  await page.mouse.move(xy[0], H - xy[1]);
  await page.mouse.down();
  const t0 = Date.now();
  let s = await state(page);
  while (Date.now() - t0 < (timeoutMs || 10000)) {
    s = await state(page);
    if (pred(s) && Date.now() - t0 >= 900) break;
    if (pred(s)) { await sleep(900 - (Date.now() - t0)); break; }
    await sleep(150);
  }
  await page.mouse.up();
  await sleep(400);
  return await state(page);
}
async function clickExpect(page, xy, pred, timeoutMs) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const s = await clickHold(page, xy, pred, timeoutMs || 15000);
    if (pred(s)) return s;
  }
  return await state(page);
}
async function clickOnce(page, xy, pred, timeoutMs, guard) {
  let s = await clickHold(page, xy, pred, timeoutMs || 15000);
  if (!pred(s) && guard && guard(s)) {
    s = await clickHold(page, xy, pred, timeoutMs || 15000);
  }
  return s;
}
async function tapKey(page, key) {
  await page.keyboard.down(key);
  await sleep(150);
  await page.keyboard.up(key);
  await sleep(300);
}
async function refocus(page, click) {
  await page.evaluate(() => {
    const c = document.getElementById('canvas') ||
      document.querySelector('canvas');
    if (c) { c.setAttribute('tabindex', '0'); c.focus(); }
  }).catch(() => {});
  if (click === false) return;
  // Held click on a pick-free area: GUI (760,560) has no button
  // on any screen (map nodes end x<=767/y<=559 at the pool,
  // right panel starts x 760 but tops at y 564; 760,560 sits
  // in the gap - verified against node boxes).
  await page.mouse.move(760, 80);
  await page.mouse.down();
  await sleep(600);
  await page.mouse.up();
  await sleep(300);
}
async function tapKeyExpect(page, key, pred, timeoutMs) {
  await refocus(page);
  await sleep(300);
  for (let attempt = 0; attempt < 10; attempt++) {
    await tapKey(page, key);
    const s = await waitState(page, pred, timeoutMs || 10000, true);
    if (pred(s)) return s;
  }
  return await state(page);
}
const num = (s, k) => parseInt(s[k] || '0');
const permOf = (s) => (s.perm || '').split(',')
  .filter((v) => v !== '').map((v) => parseInt(v));
const startOf = (s) => (s.start || '').split(',')
  .filter((v) => v !== '').map((v) => parseInt(v));
const isWin = (s) => s.screen === 'win';
const isLose = (s) => s.screen === 'lose';
const isRunover = (s) => s.screen === 'runover' ||
  s.dbg === 'runover';

async function setBot(page, on) {
  for (let attempt = 0; attempt < 16; attempt++) {
    const cur = await state(page);
    if (cur.auto === (on ? '1' : '0')) return cur;
    await refocus(page, attempt % 2 === 0);
    await page.keyboard.down('a');
    await sleep(300);
    await page.keyboard.up('a');
    await sleep(300);
    const s = await waitState(page,
      (x) => x.auto === (on ? '1' : '0'), 8000, true);
    if (s.auto === (on ? '1' : '0')) return s;
  }
  return await state(page);
}
async function botOff(page) {
  let s = await state(page);
  if (s.auto !== '1') return s;
  for (let attempt = 0; attempt < 4 && s.auto === '1'; attempt++) {
    await refocus(page, attempt % 2 === 0);
    await tapKey(page, 'x');
    s = await waitState(page, (x) => x.auto === '0', 6000, true);
  }
  if (s.auto === '1') s = await setBot(page, false);
  return s;
}
// Lose by waiting: every WAIT costs a minute and the storm
// only gets worse, so the run ends in budget/stuck lose.
async function playWaitLose(page) {
  let s = await state(page);
  for (let i = 0; i < 40 && s.screen === 'play'; i++) {
    const before = num(s, 'steps');
    s = await clickOnce(page, XY.wait,
      (x) => num(x, 'steps') > before || x.screen !== 'play',
      20000,
      (x) => x.screen === 'play' && num(x, 'steps') === before);
  }
  return await state(page);
}

function pngDistinctColors(buf) {
  if (!buf || buf.slice(0, 8).toString('hex') !==
      '89504e470d0a1a0a') return -1;
  let off = 8, width = 0, height = 0, bitDepth = 0, colorType = 6;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.slice(off + 4, off + 8).toString('ascii');
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    return -1;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const colors = new Set();
  const prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const row = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const v = raw[rowStart + 1 + i];
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a),
          pb = Math.abs(p - b), pc = Math.abs(p - c);
        pred = (pa <= pb && pa <= pc) ? a
          : (pb <= pc ? b : c);
      }
      row[i] = (v + pred) & 0xff;
    }
    row.copy(prev);
    if (y % 4 !== 0) continue;
    for (let x = 0; x < width; x += 4) {
      const i = x * bpp;
      colors.add((row[i] >> 4) + ',' + (row[i + 1] >> 4) + ',' +
        (row[i + 2] >> 4));
    }
  }
  return colors.size;
}

async function launch(port) {
  const bundle = findBundleDir();
  if (!bundle) {
    console.error('No bundle under dist/html5 (build first)');
    process.exit(2);
  }
  const server = await serveBundle(bundle, port);
  fs.writeFileSync(path.join(OUT, 'redirect.html'),
    '<!doctype html>\n<html><body><div>redirecting to the ' +
    'game...</div>\n<script>location.href = ' +
    '\'http://localhost:' + port + '/index.html\';</script>\n' +
    '</body></html>\n');
  console.log('serving', bundle, 'on http://localhost:' + port);
  const browser = await chromium.launch({
    executablePath: '/opt/meta-chromium/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hatch-webgl-allowed-domains-file=' +
        path.join(OUT, 'webgl-policy-all.txt'),
      '--hatch-webgl-allowed-domains-sha256=' +
        '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-features=LocalNetworkAccessChecks,' +
        'BlockInsecurePrivateNetworkRequests,' +
        'local-network-access-check',
      '--proxy-server=http://127.0.0.1:3129',
      '--proxy-bypass-list=localhost,127.0.0.1',
      '--single-process',
      '--js-flags=--max-old-space-size=1024',
      '--ignore-certificate-errors'],
  });
  const context = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  const logs = [];
  page.on('pageerror', (e) => {
    if (e.message.includes('browsingTopics')) {
      logs.push('IGNORED: ' + e.message); return;
    }
    errors.push('PAGEERROR: ' + e.message);
  });
  page.on('console', (m) => {
    const t = m.text();
    logs.push(m.type() + ': ' + t.slice(0, 300));
    if (t.includes('HeaderLift service response error')) return;
    if (t.includes('Cross-Origin-Opener-Policy header has ' +
        'been ignored')) return;
    if (t.includes('browsingTopics')) return;
    if (t.includes('Failed to load resource')) return;
    if (m.type() === 'error') {
      errors.push('CONSOLE: ' + t.slice(0, 300));
    }
  });
  page.on('requestfailed', (r) => {
    const u = r.url();
    let host = '';
    try { host = new URL(u).hostname; } catch (e) { host = u; }
    if (host !== 'localhost' && host !== '127.0.0.1') {
      logs.push('IGNORED-REQFAIL(ad): ' + u.slice(0, 160));
      return;
    }
    if (/favicon\.ico/.test(u)) {
      logs.push('IGNORED-REQFAIL(favicon)'); return;
    }
    errors.push('REQFAIL: ' + u.slice(0, 160) + ' ' +
      ((r.failure() || {}).errorText || ''));
  });
  await page.goto('file://' + path.join(OUT, 'redirect.html'),
    { waitUntil: 'load', timeout: 120000 });
  await sleep(9000); // wasm engine boot
  return { browser, server, page, errors, logs };
}

module.exports = {
  OUT, PROJ, W, H, XY, levelXY, nodeXY, edgeBetween,
  traderAt, parseLevels, sleep, shot, state,
  waitState, clickHold, clickExpect, clickOnce, tapKey,
  refocus, tapKeyExpect, num, permOf, startOf, isWin, isLose,
  isRunover, setBot, botOff, playWaitLose, pngDistinctColors,
  launch,
};
