// Records real gameplay for the LinkedIn promo, frame by frame on a virtual clock.
// Bots play through each game's own code or keys, so runs are smooth and repeatable.
//   BASE=http://localhost:8791/ NODE_PATH=... node capture.cjs scout <outDir> slug,slug   (one small frame per second)
//   BASE=... NODE_PATH=... node capture.cjs record <outDir> slug,slug                    (full-size clips)
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../capture.cjs'), 'utf8');
const SHIM = eval('(' + src.slice(src.indexOf('const SHIM = ') + 13, src.indexOf('(async () => {')).trim().replace(/;$/, '') + ')');
const OLD = require('../capture-scripts.cjs');
const PRE = `window.__h=window.__h||{};window.__taps=window.__taps||[];const K=(c,d)=>{if(!!window.__h[c]===!!d)return;window.__h[c]=!!d;document.dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c,key:c,bubbles:true,cancelable:true}));};window.__taps.splice(0).forEach(c=>K(c,false));const tap=(c)=>{K(c,true);window.__taps.push(c);};`;
const old = (s) => ({ acts: OLD[s].acts, bot: OLD[s].bot });
const G = {
  'bonk-brawl': { ...old('bonk-brawl'), wide: true, start: 620 },
  'beat-sprint': { ...old('beat-sprint'), start: 480 },
  'courier-sprint': { ...old('courier-sprint'), start: 640 },
  'puck-scuffle': { ...old('puck-scuffle'), start: 490 },
  'sky-stack': { ...old('sky-stack'), start: 500 },
  'kitbash-rally': { wide: true, start: 540, acts: [{ at: 40, key: 'Enter' }, { at: 90, key: 'Enter' }, { at: 140, key: 'Enter' }, { at: 190, key: 'Enter' }],
    bot: `if(!KR.__p){KR.__p=1;const f=KR.stepRace;KR.stepRace=(r,dt,i)=>{const me=r.karts.filter(k=>k.human>=0);const h=me.map(k=>k.human);me.forEach(k=>k.human=-1);const o=f(r,dt,i);me.forEach((k,j)=>k.human=h[j]);return o;};}` },
  'jungle-getaway': { start: 110, acts: [{ at: 40, key: 'Enter' }, { at: 90, key: 'Enter' }],
    bot: `const g=JG.game;if(!g||!g.sim||g.state!=='play')return;const i=JG.Rules.autopilot(g.sim,1);if(i.left)tap('ArrowLeft');if(i.right)tap('ArrowRight');if(i.jump)tap('ArrowUp');if(i.slide)tap('ArrowDown');` },
  'color-gate-runner': { query: '?demo', start: 620, acts: [{ at: 40, key: 'Enter' }] },
  'flick-parlour': { start: 160, len: 240, acts: [{ at: 40, key: 'Enter' }, { at: 90, key: 'Enter' }], bot: `const g=FP.Game;if(!g.__p){g.__p=1;g.human=()=>false;}` },
  'tide-pool-pop': { start: 430, acts: [{ at: 40, key: 'Enter' }, { at: 90, key: 'Enter' }],
    bot: `const g=TP.Game;if(g.state!=='play'||n<200||n%75)return;const m=TP.Rules.bot(g.s);if(m)g.trySwap(...m);` },
  'caboose-loop': { start: 1050, acts: [{ at: 40, eval: `CL.Game.start('rivals')` }], bot: `const g=CL.Game;if(g.state==='play'&&g.s.trains[0])g.s.trains[0].kind='bot';` },
};
// While fast-forwarding, on-screen canvases skip their drawing (off-screen caches still fill).
const LAZY = () => { for (const P of [CanvasRenderingContext2D.prototype]) for (const k of ['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText']) { const f = P[k]; P[k] = function (...a) { if (window.__skip && this.canvas.isConnected) return; return f.apply(this, a); }; } };
module.exports = G;
if (require.main === module) (async () => {
  const [mode, outDir, list] = process.argv.slice(2), scout = mode === 'scout', LEN = 150;
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--force-color-profile=srgb', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const one = async (slug) => {
    const s = G[slug], t0 = Date.now(), dir = path.join(outDir, slug); fs.mkdirSync(dir, { recursive: true });
    const page = await (await browser.createBrowserContext()).newPage();
    page.on('pageerror', (e) => console.error(slug, 'pageerror', e.message));
    await page.setViewport({ width: s.wide ? 1600 : 720, height: 900, deviceScaleFactor: scout ? .4 : 1.5 });
    await page.evaluateOnNewDocument(SHIM);
    await page.evaluateOnNewDocument(LAZY);
    await page.goto(process.env.BASE + 'games/' + slug + '/' + (s.query || ''), { waitUntil: 'load' });
    for (let i = 0; i < 90; i++) { await page.evaluate(() => __step(1000 / 60)); if (i < 40) await new Promise((r) => setTimeout(r, 25)); }
    const end = scout ? 1200 : s.start + (s.len || LEN); let n = 0;
    const snap = async () => page.screenshot({ path: path.join(dir, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92, optimizeForSpeed: true });
    await page.evaluate(`window.__run=(a,b)=>{for(let n=a;n<b;n++){(function(n){${PRE}${s.bot || ''}})(n);__step(1000/60);}}`);
    // run in batches inside the page, stopping only for key presses and pictures
    for (let f = 0; f < end;) {
      for (const a of s.acts) if (a.at === f) { if (a.key) await page.keyboard.press(a.key); if (a.eval) await page.evaluate(a.eval); }
      const pic = scout ? Math.floor(f / 100) * 100 + 100 : f < s.start - 65 ? s.start - 65 : f < s.start ? s.start : f + 1;
      const to = Math.min(end, pic, f + 25, ...s.acts.filter((a) => a.at > f).map((a) => a.at));
      await page.evaluate((x, y, k) => { window.__skip = k; __run(x, y); }, f, to, !scout && to < s.start - 40);
      f = to;
      if (scout ? f % 100 === 0 : f > s.start) await snap();
    }
    console.log(`${slug}: ${n} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s`); await page.close();
  };
  const q = list ? list.split(',') : Object.keys(G);
  await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const g = q.shift(); try { await one(g); } catch (e) { console.error(g, 'FAILED', e.message); } } }));
  await browser.close();
})();
