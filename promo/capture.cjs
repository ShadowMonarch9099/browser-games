// Records real gameplay for promo/cinematic.html, frame by frame.
// The game runs on a virtual clock (timers, requestAnimationFrame, Date and the audio
// clock all step 1/60 s per frame), and a small bot presses real key events, so the
// footage is smooth at any resolution and the same on every run.
//   NODE_PATH=... node promo/capture.cjs <slug> <outDir> <width> <height> <scale> @<slug> '<json overrides>'
// The clips in the video were made with 1920 1028 2 and, per game:
//   {"frames": START+200, "rec": [[0,60],[START,START+200]]}   (60 title frames, then 200 of play)
//   START: bonk-brawl 800, beat-sprint 690, courier-sprint 330, puck-scuffle 420, sky-stack 300
// script: { frames, rec:[[a,b],...], every, acts:[{at, key|down|up|move:[x,y]|mdown|mup|eval}], bot }
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path');
const [slug, outDir, W, H, DSF, scriptArg] = process.argv.slice(2);
const script = scriptArg[0] === '@' ? Object.assign({}, require('./capture-scripts.cjs')[scriptArg.slice(1)], JSON.parse(process.argv[8] || '{}')) : JSON.parse(scriptArg);
const PRE = `window.__h=window.__h||{};window.__taps=window.__taps||[];const K=(c,d)=>{if(!!window.__h[c]===!!d)return;window.__h[c]=!!d;document.dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c,key:c,bubbles:true,cancelable:true}));};window.__taps.splice(0).forEach(c=>K(c,false));const tap=(c)=>{K(c,true);window.__taps.push(c);};`;
const BASE = process.env.BASE || 'https://homebrewarcade.vercel.app/';
const SHIM = () => {
  let now = 0; const base = 1794830400000;
  let seed = 20261116; Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let rafQ = [], rafId = 0, tid = 1e6; const timers = new Map();
  const RealDate = Date;
  performance.now = () => now;
  class VDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(base + now); } static now() { return base + now; } }
  window.Date = VDate;
  window.requestAnimationFrame = (cb) => { rafQ.push([++rafId, cb]); return rafId; };
  window.cancelAnimationFrame = (id) => { rafQ = rafQ.filter((x) => x[0] !== id); };
  window.setTimeout = (cb, ms = 0, ...a) => { timers.set(++tid, { cb, due: now + Math.max(0, +ms || 0), a }); return tid; };
  window.setInterval = (cb, ms = 0, ...a) => { timers.set(++tid, { cb, due: now + Math.max(1, +ms || 0), a, every: Math.max(1, +ms || 0) }); return tid; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  try {
    const d = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    const t0 = new WeakMap();
    Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get() { if (!t0.has(this)) t0.set(this, now); return (now - t0.get(this)) / 1000; } });
  } catch (e) {}
  window.__step = (dt) => {
    const target = now + dt;
    for (let guard = 0; guard < 500; guard++) {
      let best = null, bid = 0;
      for (const [id, t] of timers) if (t.due <= target && (!best || t.due < best.due)) { best = t; bid = id; }
      if (!best) break;
      now = Math.max(now, best.due);
      if (best.every) best.due += best.every; else timers.delete(bid);
      try { typeof best.cb === 'function' && best.cb(...best.a); } catch (e) { console.error(e); }
    }
    now = target;
    const q = rafQ; rafQ = [];
    for (const [, cb] of q) { try { cb(now); } catch (e) { console.error(e); } }
  };
};
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--force-color-profile=srgb', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: +DSF });
  await page.evaluateOnNewDocument(SHIM);
  await page.goto(BASE + 'games/' + slug + '/', { waitUntil: 'load' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const warm = script.warm ?? 90;
  for (let i = 0; i < warm; i++) { await page.evaluate(() => window.__step(1000 / 60)); if (i < 40) await sleep(25); }
  const acts = script.acts || [];
  const inRec = (f) => (script.rec || []).some(([a, b]) => f >= a && f < b);
  const every = script.every || 1;
  let n = 0; const t0 = Date.now();
  for (let f = 0; f < script.frames; f++) {
    for (const a of acts) if (a.at === f) {
      if (a.key) await page.keyboard.press(a.key);
      if (a.down) await page.keyboard.down(a.down);
      if (a.up) await page.keyboard.up(a.up);
      if (a.move) await page.mouse.move(a.move[0], a.move[1]);
      if (a.mdown) await page.mouse.down();
      if (a.mup) await page.mouse.up();
      if (a.eval) console.log('eval@' + f, JSON.stringify(await page.evaluate(a.eval)));
    }
    if (script.bot) { const r = await page.evaluate('(function(n){' + PRE + script.bot + '})(' + f + ')'); if (r && r.move) await page.mouse.move(r.move[0], r.move[1]); }
    await page.evaluate(() => window.__step(1000 / 60));
    if (inRec(f) && f % every === 0) {
      await page.screenshot({ path: path.join(outDir, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: +(process.env.Q || 90), optimizeForSpeed: true });
    }
  }
  console.log(`${slug}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
