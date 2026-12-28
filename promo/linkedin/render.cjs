// Renders linkedin.html (1080x1350, 60 fps).  ASSETS holds clips/ (capture.cjs), thumbs/ and games.json (from the live site).
//   ASSETS=... NODE_PATH=... node render.cjs --sheet out.png <beat> <beat> ...
//   ASSETS=... NODE_PATH=... node render.cjs --all video.mp4 [workers]      (needs ffmpeg on PATH)
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const puppeteer = require('puppeteer-core');
const A = process.env.ASSETS, FPS = 60, B = 60 / 128, MIME = { '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };
const run = (args) => { const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); const done = new Promise((r, j) => p.on('close', (c) => (c ? j(new Error('ffmpeg ' + c)) : r()))); return { write: (b) => new Promise((r) => (p.stdin.write(b) ? r() : p.stdin.once('drain', r))), end: () => { p.stdin.end(); return done; } }; };
(async () => {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/clips.json') return r.end(JSON.stringify(Object.fromEntries(fs.readdirSync(path.join(A, 'clips')).map((s) => [s, fs.readdirSync(path.join(A, 'clips', s)).length]))));
    fs.readFile(u.startsWith('/assets/') ? path.join(A, u.slice(8)) : path.join(__dirname, u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(u)] || 'text/plain' }); r.end(e ? '' : b); });
  }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--disable-renderer-backgrounding'] });
  const open = async () => { const p = await (await browser.createBrowserContext()).newPage(); p.on('pageerror', (e) => console.error('page error', e.message)); await p.setViewport({ width: 1080, height: 1350 });
    await p.goto(`http://127.0.0.1:${srv.address().port}/linkedin.html`, { waitUntil: 'load' }); await p.evaluate(() => window.ready); if (!(await p.evaluate(() => window.fontsOk))) throw new Error('fonts did not load'); return p; };
  const shot = async (p, t) => Buffer.from(await p.evaluate(async (t) => { await renderAt(t); const b = await new Promise((r) => document.getElementById('c').toBlob(r, 'image/jpeg', .97)); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); }, t), 'base64');
  const [mode, out, ...rest] = process.argv.slice(2);
  if (mode === '--sheet') { const p = await open(), cols = Math.min(rest.length, 6), ff = run(['-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${process.env.SW || 330}:-1,tile=${cols}x${Math.ceil(rest.length / cols)}:padding=6:color=gray`, '-frames:v', '1', out]); for (const b of rest) await ff.write(await shot(p, b * B)); await ff.end(); }
  else { const n = +(rest[0] || 5), p0 = await open(), total = Math.round(await p0.evaluate(() => DURATION) * FPS), step = Math.ceil(total / n), t0 = Date.now(), segs = [];
    await Promise.all(Array.from({ length: n }, async (_, i) => { const p = i ? await open() : p0, f = out.replace(/\.mp4$/, `.seg${i}.mp4`); segs[i] = f;
      const ff = run(['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-threads', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', f]);
      for (let k = i * step; k < Math.min(total, (i + 1) * step); k++) await ff.write(await shot(p, k / FPS)); await ff.end(); }));
    fs.writeFileSync(out + '.txt', segs.map((f) => `file '${path.resolve(f).replace(/\\/g, '/')}'`).join('\n')); await run(['-f', 'concat', '-safe', '0', '-i', out + '.txt', '-c', 'copy', '-movflags', '+faststart', out]).end();
    segs.concat(out + '.txt').forEach((f) => fs.unlinkSync(f)); console.log(`${total} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
