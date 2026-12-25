// Crank Before Rain (Game 38, Adventure) - GamePix build
// headless verification. Usage: node verify/verify_gpx.js
// Loads dist/html5/Crank Before Rain/index.html over file:// and
// calls EngineLoader.load('canvas', 'CrankBeforeRain') manually
// (Chrome blocks loopback http). GamePix SDK checks: SDK
// load/API, soundOff/soundOn declaration + toggle both ways,
// loaded()/gameStart() flags, pre-roll + level-complete +
// endless NEXT interstitials with sawPause, no GD residue,
// save/load across reload with IndexedDB key check. Gameplay
// mirrors verify/verify.js (GD) via verify/harness.js.
const { chromium } = require(
  '/home/hatch/workspace/tools/pw-shot/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const { XY, levelXY, nodeXY, num, isWin, isLose, isRunover } = h;
const DEFS = h.parseLevels();
const PROOF = JSON.parse(fs.readFileSync(
  path.join(h.PROJ, 'tools', 'levels_proof.json'), 'utf8'));
const OUT = path.join(__dirname, 'gpx');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name +
    (detail ? '  [' + detail + ']' : ''));
}

async function shot(page, name, strict) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await page.screenshot(
        { path: path.join(OUT, name), timeout: 120000 });
    } catch (e) {
      console.log('SHOT RETRY ' + name + ': ' +
        e.message.split('\n')[0]);
      await h.sleep(3000);
    }
  }
  if (strict) throw new Error('screenshot failed: ' + name);
  console.log('SHOT FAILED (non-fatal): ' + name);
  return null;
}
async function gpxFlag(page, name) {
  try { return await page.evaluate((n) => (window[n] ? 1 : 0), name); }
  catch (e) { return 0; }
}
async function observeAd(page, timeoutMs, label) {
  const t0 = Date.now(); let sawPause = false; let unpaused = false;
  while (Date.now() - t0 < timeoutMs) {
    const p = await gpxFlag(page, '__gpx_paused');
    if (p === 1) sawPause = true;
    if (sawPause && p === 0) { unpaused = true; break; }
    if (!sawPause && Date.now() - t0 > 8000) { unpaused = true; break; }
    await h.sleep(200);
  }
  if (!unpaused) unpaused = (await gpxFlag(page, '__gpx_paused')) === 0;
  check(label, sawPause && unpaused,
    'sawPause=' + sawPause + ' unpaused=' + unpaused);
  return { sawPause, unpaused };
}
// Local CONNECT forwarder 127.0.0.1:3129 -> egress proxy from env
// (Rice at Closing fix; Chrome cannot auth to the egress proxy).
function startProxyForwarder() {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(process.env.https_proxy || process.env.HTTPS_PROXY || ''); }
    catch (e) { return resolve(null); }
    if (!u.hostname) return resolve(null);
    const net = require('net');
    const auth = 'Basic ' + Buffer.from(
      decodeURIComponent(u.username) + ':' +
      decodeURIComponent(u.password)).toString('base64');
    const srv = net.createServer((client) => {
      client.once('data', (buf) => {
        const head = buf.toString('latin1');
        const m = head.match(/^CONNECT ([^ ]+) HTTP/);
        const up = net.connect(parseInt(u.port || '3128'), u.hostname, () => {
          if (m) {
            up.write('CONNECT ' + m[1] + ' HTTP/1.1\r\nHost: ' + m[1] +
              '\r\nProxy-Authorization: ' + auth + '\r\n\r\n');
            let resp = Buffer.alloc(0);
            const onData = (d) => {
              resp = Buffer.concat([resp, d]);
              const idx = resp.indexOf('\r\n\r\n');
              if (idx < 0) return;
              up.removeListener('data', onData);
              if (/ 200 /.test(resp.slice(0, idx).toString())) {
                client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
                const rest = resp.slice(idx + 4);
                if (rest.length) client.write(rest);
                up.pipe(client); client.pipe(up);
              } else { client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); up.destroy(); }
            };
            up.on('data', onData);
          } else {
            const lines = head.split('\r\n');
            lines.splice(1, 0, 'Proxy-Authorization: ' + auth);
            up.write(Buffer.from(lines.join('\r\n'), 'latin1'));
            up.pipe(client); client.pipe(up);
          }
        });
        up.on('error', () => client.destroy());
      });
      client.on('error', () => {});
    });
    srv.on('error', () => resolve(null));
    srv.listen(3129, '127.0.0.1', () => resolve(srv));
  });
}


// JS mirror: apply bot actions (100 = trade, else move to node)
// to a fresh state; returns states after each action.
function simulate(def, actions) {
  let pos = 1, held = def.startHeld, mask = 0, trades = 0;
  const out = [];
  actions.forEach((act, i) => {
    if (act === 100) {
      const tr = h.traderAt(def, pos);
      held = tr.give;
      mask |= 1 << (tr.idx - 1);
      trades++;
    } else {
      pos = act;
    }
    out.push({ pos, held, mask, trades, steps: i + 1 });
  });
  return out;
}

(async () => {
  console.log('levels parsed:', Object.keys(DEFS).length,
    DEFS[1] ? 'L1 ' + JSON.stringify(DEFS[1]) : '(no L1)');
  const bundle = path.join(h.PROJ, 'dist', 'html5', 'Crank Before Rain');
  const url = process.argv[2] ||
    'file://' + encodeURI(path.join(bundle, 'index.html'));
  console.log('loading', url);
  await startProxyForwarder();
  const browser = await chromium.launch({
    executablePath: '/opt/meta-chromium/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--use-gl=angle', '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--hatch-webgl-allowed-domains-file=' +
        path.join(__dirname, 'webgl-policy-all.txt'),
      '--hatch-webgl-allowed-domains-sha256=' +
        '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-features=LocalNetworkAccessChecks,' +
        'BlockInsecurePrivateNetworkRequests,local-network-access-check',
      '--proxy-server=http://127.0.0.1:3129',
      '--proxy-bypass-list=localhost,127.0.0.1',
      '--single-process',
      '--js-flags=--max-old-space-size=1024',
      '--ignore-certificate-errors'],
  });
  const page = await browser.newPage({
    viewport: { width: h.W, height: h.H }, deviceScaleFactor: 1 });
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
    if (t.includes('PubMatic')) return;
    if (t.includes('frame-ancestors')) return;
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
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  if (url.startsWith('file://')) {
    await h.sleep(2000);
    await page.evaluate(() => {
      if (location.protocol !== 'file:') return;
      const w = document.getElementById('running-from-file-warning');
      if (w) w.style.display = 'none';
      if (window.EngineLoader) {
        EngineLoader.load('canvas', 'CrankBeforeRain');
      }
    }).catch(() => {});
  }
  await h.sleep(9000); // wasm engine boot


  const titleShot = await shot(page, '01-title.png', true);
  let s = await h.waitState(page, (x) => x.screen === 'title',
    60000, true);
  check('page loads, title state reported', s.screen === 'title',
    s._title);
  const distinct = h.pngDistinctColors(titleShot);
  check('canvas non-blank (title distinct colors)', distinct > 50,
    'distinct=' + distinct);
  check('level defs parsed (12 levels, L1/L12 bot score+minutes)',
    Object.keys(DEFS).length === 12 && DEFS[1] && DEFS[12] &&
    DEFS[1].nodes.length === 7 && DEFS[12].nodes.length === 9 &&
    DEFS[1].botScore > 0 && DEFS[12].botScore > 0,
    'defs=' + Object.keys(DEFS).length +
    ' L1 bot=' + DEFS[1].botScore + '/' + DEFS[1].botMinutes +
    ' L12 bot=' + DEFS[12].botScore + '/' +
    DEFS[12].botMinutes);

  // GamePix SDK v3 checks (local simulation: no Player present).
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(
      () => typeof window.GamePix === 'object')
        .catch(() => false)) break;
    await h.sleep(1000);
  }
  const gpxApi = await page.evaluate(() => ({
    obj: typeof window.GamePix,
    lifecycle: (window.GamePix && window.GamePix.lifecycle)
      ? typeof window.GamePix.lifecycle.loaded : 'missing',
    ads: (window.GamePix && window.GamePix.ads)
      ? typeof window.GamePix.ads.interstitial : 'missing',
    events: (window.GamePix && window.GamePix.events)
      ? typeof window.GamePix.events.on : 'missing',
    soundOff: window.GamePix
      ? typeof window.GamePix.soundOff : 'missing',
    soundOn: window.GamePix
      ? typeof window.GamePix.soundOn : 'missing',
    onSoundOff: (window.GamePix && window.GamePix.on)
      ? typeof window.GamePix.on.soundOff : 'missing',
    onSoundOn: (window.GamePix && window.GamePix.on)
      ? typeof window.GamePix.on.soundOn : 'missing',
  })).catch(() => ({ obj: 'error' }));
  check('GamePix SDK loads (window.GamePix object)',
    gpxApi.obj === 'object', JSON.stringify(gpxApi));
  check('GamePix lifecycle/ads/events API present',
    gpxApi.lifecycle === 'function' && gpxApi.ads === 'function' &&
    gpxApi.events === 'function', JSON.stringify(gpxApi));
  check('soundOff/soundOn handlers declared ' +
    '(GamePix.soundOff + GamePix.on.*)',
    gpxApi.soundOff === 'function' &&
    gpxApi.soundOn === 'function' &&
    gpxApi.onSoundOff === 'function' &&
    gpxApi.onSoundOn === 'function', JSON.stringify(gpxApi));
  check('GamePix loaded() reported from Lua at title',
    (await gpxFlag(page, '__gpx_loaded_called')) === 1,
    'flag=' + (await gpxFlag(page, '__gpx_loaded_called')));
  const gdResidue = await page.evaluate(() => ({
    gdOptions: typeof window.GD_OPTIONS,
    gdsdk: typeof window.gdsdk,
  })).catch(() => ({ gdOptions: 'error', gdsdk: 'error' }));
  check('no GameDistribution residue in page ' +
    '(GD_OPTIONS/gdsdk absent)',
    gdResidue.gdOptions === 'undefined' &&
    gdResidue.gdsdk === 'undefined', JSON.stringify(gdResidue));

  // HOW TO opens + closes.
  s = await h.clickExpect(page, XY.titleHowto,
    (x) => x.screen === 'howto', 20000);
  await h.sleep(800);
  await shot(page, '02-howto.png');
  check('HOW TO opens overlay', s.screen === 'howto', s._title);
  s = await h.clickExpect(page, XY.howtoClose,
    (x) => x.screen === 'title');
  check('HOW TO close returns to title', s.screen === 'title',
    s._title);

  // LEVELS: locked level 12 refused on a fresh profile, BACK.
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  check('LEVELS opens level select (fresh profile, unlocked=1)',
    s.screen === 'levels' && num(s, 'unlocked') === 1, s._title);
  s = await h.clickOnce(page, levelXY(12),
    (x) => x.dbg === 'refuse-locked', 20000,
    (x) => x.screen === 'levels' && x.dbg !== 'refuse-locked');
  check('locked level 12 click refused, still on levels screen',
    s.dbg === 'refuse-locked' && s.screen === 'levels', s._title);
  s = await h.clickExpect(page, XY.levelsBack,
    (x) => x.screen === 'title');
  check('BACK returns to title', s.screen === 'title', s._title);

  // PLAY -> level 1.
  const L1 = DEFS[1];
  const prerollAd = observeAd(page, 30000,
    'pre-roll interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.titlePlay,
    (x) => x.screen === 'play' && num(x, 'level') === 1 &&
      x.endless === '0', 30000);
  await prerollAd;
  check('GamePix gameStart() reported from Lua at first level',
    (await gpxFlag(page, '__gpx_started')) === 1,
    'flag=' + (await gpxFlag(page, '__gpx_started')));
  check('PLAY starts level 1 (workshop, start tool, 0 minutes)',
    s.screen === 'play' && num(s, 'level') === 1 &&
    num(s, 'pos') === 1 && num(s, 'held') === L1.startHeld &&
    num(s, 'steps') === 0 && num(s, 'budget') === L1.budget &&
    num(s, 'n') === L1.n, s._title);
  await h.sleep(800);
  await shot(page, '03-play.png');

  // UNDO with empty history refused.
  s = await h.clickOnce(page, XY.undo,
    (x) => x.dbg === 'refuse-undo', 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 0 &&
      x.dbg !== 'refuse-undo');
  check('UNDO with empty history refused (refuse-undo, 0 min)',
    s.dbg === 'refuse-undo' && num(s, 'steps') === 0, s._title);

  // TRADE at the workshop (no trader) refused.
  s = await h.clickOnce(page, XY.trade,
    (x) => x.dbg === 'refuse-notrader', 20000,
    (x) => x.screen === 'play' && x.dbg !== 'refuse-notrader');
  check('TRADE with no trader refused (refuse-notrader)',
    s.dbg === 'refuse-notrader' && num(s, 'steps') === 0,
    s._title);

  // Far house refused: no street from the workshop.
  const farNode = L1.nodes.findIndex((nd, i) =>
    i + 1 !== 1 && !h.edgeBetween(L1, 1, i + 1)) + 1;
  s = await h.clickOnce(page, nodeXY(L1, farNode),
    (x) => x.dbg === 'refuse-far', 20000,
    (x) => x.screen === 'play' && x.dbg !== 'refuse-far');
  await shot(page, '04-refuse.png');
  check('far house ' + farNode + ' refused (refuse-far, 0 min)',
    s.dbg === 'refuse-far' && num(s, 'pos') === 1 &&
    num(s, 'steps') === 0, s._title);

  // Manual mechanic: first two bot actions by hand (walk +
  // trade), mirror-checked exactly.
  const sim = simulate(L1, L1.botPath.slice(0, 2));
  for (let i = 0; i < 2; i++) {
    const act = L1.botPath[i];
    const xy = act === 100 ? XY.trade : nodeXY(L1, act);
    s = await h.clickOnce(page, xy,
      (x) => num(x, 'steps') === i + 1, 20000,
      (x) => x.screen === 'play' && num(x, 'steps') === i);
    check('manual bot action ' + (i + 1) + ' (' +
      (act === 100 ? 'trade' : 'walk to ' + act) +
      ') matches JS mirror',
      num(s, 'pos') === sim[i].pos &&
      num(s, 'held') === sim[i].held &&
      num(s, 'mask') === sim[i].mask &&
      num(s, 'trades') === sim[i].trades, s._title);
  }
  await shot(page, '11-thumb-source.png');

  // UNDO twice returns to the workshop with the start tool.
  s = await h.clickOnce(page, XY.undo,
    (x) => num(x, 'steps') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 2);
  s = await h.clickOnce(page, XY.undo,
    (x) => num(x, 'steps') === 0, 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 1);
  check('UNDO x2 returns to start (pos/held/mask restored)',
    num(s, 'pos') === 1 && num(s, 'held') === L1.startHeld &&
    num(s, 'mask') === 0 && s.screen === 'play', s._title);

  // RESET after a walk restores the start.
  const act0 = L1.botPath[0];
  s = await h.clickOnce(page,
    act0 === 100 ? XY.trade : nodeXY(L1, act0),
    (x) => num(x, 'steps') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 0);
  check('walk registers again before RESET',
    num(s, 'steps') === 1, s._title);
  s = await h.tapKeyExpect(page, 'z',
    (x) => num(x, 'steps') === 0 && x.dbg === 'undo', 10000);
  check('Z key undoes the walk (keyboard mechanic)',
    num(s, 'steps') === 0 && num(s, 'pos') === 1, s._title);
  s = await h.clickOnce(page,
    act0 === 100 ? XY.trade : nodeXY(L1, act0),
    (x) => num(x, 'steps') === 1, 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 0);
  s = await h.clickOnce(page, XY.reset,
    (x) => num(x, 'steps') === 0 && x.dbg === 'reset', 20000,
    (x) => x.screen === 'play' && num(x, 'steps') === 1);
  check('RESET restores start (pos 1, start tool, 0 min)',
    num(s, 'pos') === 1 && num(s, 'held') === L1.startHeld &&
    num(s, 'steps') === 0, s._title);

  // Pause via P: walk click refused while paused, RESUME.
  s = await h.tapKeyExpect(page, 'p', (x) => x.paused === '1');
  check('P pauses in play', s.paused === '1', s._title);
  s = await h.clickOnce(page,
    act0 === 100 ? XY.trade : nodeXY(L1, act0),
    (x) => x.dbg === 'refuse-paused', 20000,
    (x) => x.paused === '1' && x.dbg !== 'refuse-paused');
  check('walk click while paused refused (refuse-paused, 0 min)',
    s.dbg === 'refuse-paused' && num(s, 'steps') === 0 &&
    s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME button unpauses', s.paused === '0' &&
    s.screen === 'play', s._title);

  // Mute via M toggles and restores.
  const muteBefore = (await h.state(page)).muted;
  s = await h.tapKeyExpect(page, 'm',
    (x) => x.muted !== muteBefore, 10000);
  check('M key toggles mute', s.muted !== muteBefore,
    'muted ' + muteBefore + ' -> ' + s.muted);
  s = await h.tapKeyExpect(page, 'm',
    (x) => x.muted === muteBefore, 10000);
  check('M key toggles mute back', s.muted === muteBefore,
    s._title);

  // HUD pause button + RESUME.
  s = await h.clickOnce(page, XY.hudPause,
    (x) => x.paused === '1', 20000,
    (x) => x.screen === 'play' && x.paused === '0');
  check('HUD pause button pauses', s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME after HUD pause unpauses', s.paused === '0',
    s._title);

  // Autoplay wins L1 at exact bot score/minutes, 3 stars.
  s = await h.setBot(page, true);
  check('A toggles autoplay bot on', s.auto === '1', s._title);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    180000, true);
  check('autoplay wins L1 exact bot score/minutes, stars=3, ' +
    'mission=1',
    isWin(s) && num(s, 'score') === L1.botScore &&
    num(s, 'steps') === L1.botMinutes &&
    num(s, 'stars') === 3 && s.missionok === '1' &&
    num(s, 'held') === 7 && num(s, 'pos') === L1.n, s._title);
  await shot(page, '06-win.png');

  // NEXT LEVEL -> level 2 (interstitial); HUD MENU -> title.
  const nextAd = observeAd(page, 30000,
    'level-complete interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && num(x, 'level') === 2, 30000);
  await nextAd;
  check('NEXT LEVEL starts level 2',
    s.screen === 'play' && num(s, 'level') === 2, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU returns to title', s.screen === 'title',
    s._title);
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  check('LEVELS shows unlocked>=2 after L1 win',
    s.screen === 'levels' && num(s, 'unlocked') >= 2, s._title);
  s = await h.clickExpect(page, XY.levelsBack,
    (x) => x.screen === 'title');
  check('BACK from levels to title', s.screen === 'title',
    s._title);

  // U unlocks all; level 12 autoplay exact bot score/minutes.
  const L12 = DEFS[12];
  s = await h.tapKeyExpect(page, 'u',
    (x) => num(x, 'unlocked') === 12);
  check('U on title unlocks all (unlocked=12)',
    num(s, 'unlocked') === 12 && s.screen === 'title', s._title);
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  s = await h.clickExpect(page, levelXY(12),
    (x) => x.screen === 'play' && num(x, 'level') === 12,
    30000);
  check('level 12 entered from grid (start tool, budget from lua)',
    s.screen === 'play' && num(s, 'level') === 12 &&
    num(s, 'held') === L12.startHeld &&
    num(s, 'budget') === L12.budget, s._title);
  s = await h.setBot(page, true);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    240000, true);
  check('autoplay wins L12 exact bot score/minutes, stars=3, ' +
    'mission=1',
    isWin(s) && num(s, 'score') === L12.botScore &&
    num(s, 'steps') === L12.botMinutes &&
    num(s, 'stars') === 3 && s.missionok === '1', s._title);
  await shot(page, '08-l12.png');
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.winMenu,
    (x) => x.screen === 'title');
  check('MENU via win panel returns to title',
    s.screen === 'title', s._title);

  // Lose path: wait while the storm worsens.
  s = await h.clickExpect(page, XY.titleLevels,
    (x) => x.screen === 'levels', 20000);
  s = await h.clickExpect(page, levelXY(1),
    (x) => x.screen === 'play' && num(x, 'level') === 1, 30000);
  s = await h.botOff(page);
  s = await h.playWaitLose(page);
  s = await h.waitState(page, (x) => isLose(x) || isWin(x),
    60000, true);
  await shot(page, '05-lose.png');
  check('waiting out the storm reaches lose screen',
    isLose(s) && num(s, 'waits') > 0, s._title);
  s = await h.clickExpect(page, XY.losePrimary,
    (x) => x.screen === 'play' && num(x, 'steps') === 0, 30000);
  check('TRY AGAIN returns to play at start, 0 minutes',
    s.screen === 'play' && num(s, 'level') === 1 &&
    num(s, 'pos') === 1 && num(s, 'steps') === 0, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU from retry back to title', s.screen === 'title',
    s._title);

  // Endless wave 1: pause/mute, autoplay exact proof score.
  const W1 = PROOF.endless[0];
  s = await h.clickExpect(page, XY.titleEndless,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 1, 30000);
  check('ENDLESS starts wave 1 (fails=0, tool/budget = proof)',
    s.screen === 'play' && s.endless === '1' &&
    num(s, 'wave') === 1 && num(s, 'fails') === 0 &&
    num(s, 'start_held') === W1.start_held &&
    num(s, 'budget') === W1.budget, s._title);
  await h.sleep(800);
  await shot(page, '09-endless.png');
  s = await h.tapKeyExpect(page, 'p', (x) => x.paused === '1');
  check('P pauses in endless', s.paused === '1', s._title);
  s = await h.clickExpect(page, XY.pauseResume,
    (x) => x.paused === '0');
  check('RESUME unpauses in endless', s.paused === '0', s._title);
  const muteE = (await h.state(page)).muted;
  s = await h.tapKeyExpect(page, 'm', (x) => x.muted !== muteE,
    10000);
  check('M toggles mute in endless', s.muted !== muteE,
    'muted ' + muteE + ' -> ' + s.muted);
  s = await h.tapKeyExpect(page, 'm', (x) => x.muted === muteE,
    10000);
  check('M toggles mute back in endless', s.muted === muteE,
    s._title);
  s = await h.setBot(page, true);
  s = await h.waitState(page, (x) => isWin(x) || isLose(x),
    240000, true);
  check('autoplay wins endless wave 1 exact proof score/minutes',
    isWin(s) && num(s, 'score') === W1.bot_score &&
    num(s, 'steps') === W1.bot_minutes &&
    s.missionok === '1',
    s._title + ' proof=' + W1.bot_score + '/' + W1.bot_minutes);
  const waveAd = observeAd(page, 30000,
    'endless NEXT interstitial pauses then resumes');
  s = await h.clickExpect(page, XY.winNext,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 2, 30000);
  await waveAd;
  check('NEXT starts endless wave 2',
    s.screen === 'play' && num(s, 'wave') === 2, s._title);
  s = await h.botOff(page);

  // Lose 3 waves by waiting out the storm.
  for (let fail = 1; fail <= 3; fail++) {
    s = await h.playWaitLose(page);
    s = await h.waitState(page,
      (x) => isLose(x) || isRunover(x) || isWin(x), 90000, true);
    if (fail < 3) {
      check('endless waiting wave ' + fail +
        ' reaches lose (fails=' + fail + ')',
        isLose(s) && num(s, 'fails') === fail, s._title);
      s = await h.clickExpect(page, XY.losePrimary,
        (x) => x.screen === 'play' && x.endless === '1' &&
          num(x, 'steps') === 0, 30000);
      check('retry after endless fail ' + fail +
        ' restarts same wave fresh',
        s.screen === 'play' && s.endless === '1' &&
        num(s, 'steps') === 0 && num(s, 'fails') === fail,
        s._title);
      s = await h.botOff(page);
    } else {
      await shot(page, '10-runover.png');
      check('third endless fail reaches run-over (fails=3)',
        isRunover(s) && num(s, 'fails') === 3, s._title);
    }
  }
  s = await h.clickExpect(page, XY.runoverNewRun,
    (x) => x.screen === 'play' && x.endless === '1' &&
      num(x, 'wave') === 1, 30000);
  check('NEW RUN restarts endless (wave=1, fails=0)',
    s.screen === 'play' && num(s, 'wave') === 1 &&
    num(s, 'fails') === 0, s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('HUD MENU from new run back to title', s.screen === 'title',
    s._title);

  // Enter on title starts play.
  s = await h.tapKeyExpect(page, 'Enter',
    (x) => x.screen === 'play', 20000);
  check('Enter on title starts play', s.screen === 'play', s._title);
  s = await h.botOff(page);
  s = await h.clickExpect(page, XY.hudMenu,
    (x) => x.screen === 'title');
  check('final HUD MENU back to title', s.screen === 'title',
    s._title);

  // Player sound toggle: invoke declared handlers both ways.
  {
    const ownMuted = (await h.state(page)).muted;
    await page.evaluate(() => {
      if (window.GamePix && window.GamePix.soundOff) {
        window.GamePix.soundOff();
      }
    });
    s = await h.waitState(page, (x) => x.pmuted === '1', 15000, true);
    check('soundOff handler mutes (pmuted=1, own mute unchanged)',
      s.pmuted === '1' && s.muted === ownMuted, s._title);
    await page.evaluate(() => {
      if (window.GamePix && window.GamePix.on) {
        window.GamePix.on.soundOn();
      }
    });
    s = await h.waitState(page, (x) => x.pmuted === '0', 15000, true);
    check('soundOn handler unmutes (pmuted=0, own mute unchanged)',
      s.pmuted === '0' && s.muted === ownMuted, s._title);
    check('no "soundOff function not declared" warning in logs',
      !logs.some((l) => /soundOff function not declared/i.test(l)),
      logs.filter((l) => /soundOff/i.test(l)).slice(0, 2)
        .join(' | '));
  }

  // Save/load across reload: force muted=1, IDBFS wait, reload.
  {
    if ((await h.state(page)).muted !== '1') {
      await h.tapKeyExpect(page, 'm', (x) => x.muted === '1', 30000);
    }
    const mutedSaved = (await h.state(page)).muted;
    const unlockedSaved = (await h.state(page)).unlocked;
    await h.sleep(5000);
    const idbKeys = await page.evaluate(async () => {
      try {
        const dbs = await indexedDB.databases();
        let out = dbs.map((d) => d.name + ':' + d.version).join(',');
        for (const d of dbs) {
          out += await new Promise((res) => {
            const rq = indexedDB.open(d.name);
            rq.onsuccess = () => {
              const db = rq.result;
              const stores = [...db.objectStoreNames];
              let str = ' stores=' + stores.join('/');
              let pending = stores.length;
              if (!pending) return res(str);
              for (const st of stores) {
                const kr = db.transaction(st, 'readonly')
                  .objectStore(st).getAllKeys();
                kr.onsuccess = () => {
                  str += ' ' + st + ' keys=' +
                    JSON.stringify(kr.result).slice(0, 400);
                  if (--pending === 0) res(str);
                };
                kr.onerror = () => { if (--pending === 0) res(str); };
              }
            };
            rq.onerror = () => res(' open-err');
          });
        }
        return out;
      } catch (e) { return 'err ' + e.message; }
    }).catch((e) => 'err ' + e.message);
    console.log('indexedDB before reload:', idbKeys);
    check('save file present in IndexedDB persistent mount ' +
      '(crank-before-rain)',
      /crank-before-rain/.test(idbKeys), idbKeys.slice(0, 300));
    await page.reload({ waitUntil: 'load' });
    await h.sleep(2000);
    await page.evaluate(() => {
      if (location.protocol !== 'file:') return;
      const w = document.getElementById('running-from-file-warning');
      if (w) w.style.display = 'none';
      EngineLoader.load('canvas', 'CrankBeforeRain');
    });
    await h.sleep(9000);
    s = await h.waitState(page, (x) => x.screen === 'title',
      60000, true);
    check('save/load: muted + unlocked persist across reload',
      s.screen === 'title' && s.muted === mutedSaved &&
      mutedSaved === '1' &&
      num(s, 'unlocked') >= parseInt(unlockedSaved || '1'),
      'screen=' + s.screen + ' muted ' + mutedSaved + ' -> ' +
      s.muted + ' unlocked ' + unlockedSaved + ' -> ' + s.unlocked);
    check('GamePix loaded() reported again after reload',
      (await gpxFlag(page, '__gpx_loaded_called')) === 1,
      'flag=' + (await gpxFlag(page, '__gpx_loaded_called')));
    let soundDeclared = false;
    for (let i = 0; i < 30 && !soundDeclared; i++) {
      soundDeclared = await page.evaluate(() => !!(window.GamePix &&
        typeof window.GamePix.soundOff === 'function' &&
        window.GamePix.on &&
        typeof window.GamePix.on.soundOn === 'function'))
        .catch(() => false);
      if (!soundDeclared) await h.sleep(1000);
    }
    check('soundOff/soundOn still declared after reload ' +
      '(waited up to 30s)', soundDeclared, '');
  }

  const realErrors = errors.filter((e) =>
    !/favicon/i.test(e) &&
    !/gamepix/i.test(e) &&
    !/frame-ancestors|Framing .* violates/i.test(e) &&
    !/ERR_TIMED_OUT/.test(e) &&
    !/^CONSOLE: Failed to load resource/.test(e) &&
    !/imasdk|IMA/i.test(e) &&
    !/\[object Object\]|object%20Object/i.test(e) &&
    !/pubmatic|googlesyndication|doubleclick|googleads|adsense/i
      .test(e) &&
    !/Failed to fetch/.test(e) &&
    !/headerlift/i.test(e) &&
    !/loudecho|X-Frame-Options/i.test(e));
  check('no page/console errors (excluding favicon 404 + ' +
    'GamePix SDK noise)',
    realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  const passed = results.filter((r) => r.ok).length;
  console.log('\nVERIFY ' + passed + '/' + results.length +
    ' PASS');
  fs.writeFileSync(path.join(OUT, 'results.json'),
    JSON.stringify({ passed, total: results.length, results,
      errors, logs: logs.slice(-40) }, null, 2));
  await browser.close();
  process.exit(passed === results.length ? 0 : 1);
})().catch(async (e) => {
  console.error('VERIFY CRASH', e);
  fs.writeFileSync(path.join(OUT, 'results.json'),
    JSON.stringify({
      passed: results.filter((r) => r.ok).length,
      total: results.length, results,
      crash: String(e && e.stack || e),
    }, null, 2));
  process.exit(1);
});
