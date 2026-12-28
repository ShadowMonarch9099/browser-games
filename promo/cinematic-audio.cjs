// Synthesises the soundtrack for promo/cinematic.html and writes a WAV.
// Usage: node promo/cinematic-audio.cjs out.wav     (timings follow the S table in cinematic.html)
// Synthwave at 120 BPM: one beat is 0.5 s, one bar 2 s, so every scene change sits on the grid.
const fs = require('node:fs');

const SR = 48000, DUR = 58.5, N = Math.round(SR * DUR);
const mk = () => [new Float32Array(N), new Float32Array(N)];
const DRY = mk(), PAD = mk(), SEND = mk();        // PAD is ducked by the kick; SEND feeds the echo/reverb
const BEAT = .5;
let seed = 4321;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const TAU = Math.PI * 2;

function add(bus, at, len, gain, fn, pan = 0, send = 0) {
  const i0 = Math.round(at * SR), n = Math.round(len * SR);
  const gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j < 0) continue; if (j >= N) break;
    const v = fn(i / SR, i / n);
    bus[0][j] += v * gl; bus[1][j] += v * gr;
    if (send) { SEND[0][j] += v * gl * send; SEND[1][j] += v * gr * send; }
  }
}
const saw = (f, ph = 0) => (t) => 2 * (((t * f + ph) % 1)) - 1;
const pulse = (f, duty = .5) => (t) => (((t * f) % 1) < duty ? 1 : -1);
const tri = (f) => (t) => 4 * Math.abs(((t * f) % 1) - .5) - 1;
const env = (p, a = .01, curve = 2) => Math.min(1, p / a) * Math.pow(1 - p, curve);
const lp = (k0, k1 = k0) => { let y = 0; return (v, p = 0) => (y += (k0 + (k1 - k0) * p) * (v - y)); };

// ---- voices ----
const KICKS = [];
const kick = (at, g = .95) => { KICKS.push(at); add(DRY, at, .3, g, (t, p) => Math.sin(TAU * (46 * t + 9 * (1 - Math.exp(-t * 30)))) * Math.pow(1 - p, 2.2) + (t < .004 ? noise() * .5 : 0)); };
const snare = (at, g = .3) => add(DRY, at, .2, g, (t, p) => (noise() * .85 + Math.sin(TAU * 185 * t) * .5 * Math.exp(-t * 30)) * Math.pow(1 - p, 2.6), 0, .35);
const clap = (at, g = .22) => { for (const d of [0, .012, .026]) add(DRY, at + d, .14, g, (t, p) => noise() * Math.pow(1 - p, 3), 0, .5); };
const hat = (at, g = .07, len = .045) => { const f = lp(.9); let prev = 0; add(DRY, at, len, g, (t, p) => { const n = noise(), h = n - prev; prev = n; return f(h, p) * Math.pow(1 - p, 3); }, .15); };
const bass = (at, len, n, g = .26) => { const a = saw(midi(n)), b = saw(midi(n) * 1.006, .3), f = lp(.02, .14); add(DRY, at, len, g, (t, p) => f((a(t) + b(t)) * .5, Math.exp(-p * 4)) * 3 * env(p, .02, .7)); };
const padNote = (at, len, n, g, pan = 0) => {
  const os = [saw(midi(n) * .996), saw(midi(n) * 1.004, .37), saw(midi(n) * 2.002, .61)], f = lp(.045);
  add(PAD, at, len, g, (t, p) => f((os[0](t) + os[1](t) + os[2](t) * .35) / 2.35) * 2.2 * Math.min(1, p / .12) * Math.min(1, (1 - p) / .18), pan, .5);
};
const pluck = (at, len, n, g, pan = 0, send = .45) => { const w = pulse(midi(n), .3), w2 = saw(midi(n) * 1.003), f = lp(.5, .06); add(DRY, at, len, g, (t, p) => f(w(t) * .6 + w2(t) * .4, p) * env(p, .01, 1.6), pan, send); };
const lead = (at, len, n, g) => { const a = saw(midi(n)), b = saw(midi(n) * 1.008, .5), f = lp(.22); add(DRY, at, len, g, (t, p) => f(a(t) * (1 + .004 * Math.sin(TAU * 5.5 * t)) + b(t)) * .6 * Math.min(1, p / .04) * Math.pow(1 - p, .8), 0, .6); };
const blip = (at, n, g = .12, len = .08, pan = 0) => { const w = pulse(midi(n), .25); add(DRY, at, len, g, (t, p) => w(t) * env(p, .02, 1.5), pan, .5); };
const tick = (at, g = .1) => add(DRY, at, .03, g, (t, p) => Math.sin(TAU * 2100 * t) * Math.pow(1 - p, 3), 0, .3);
const impact = (at, g = .8) => {
  add(DRY, at, 1.4, g, (t, p) => Math.sin(TAU * (34 * t + 7 * (1 - Math.exp(-t * 9)))) * Math.pow(1 - p, 3));
  const f = lp(.5, .03); add(DRY, at, .9, g * .6, (t, p) => f(noise(), p) * Math.pow(1 - p, 3), 0, .7);
};
const whoosh = (at, len = .5, g = .2, pan0 = -.5, pan1 = .5) => {
  const i0 = Math.round(at * SR), n = Math.round(len * SR); let y = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    if (i0 + i < 0) continue;
    const p = i / n, k = .03 + .5 * Math.sin(p * Math.PI) ** 2, pan = pan0 + (pan1 - pan0) * p;
    y += k * (noise() - y);
    const v = y * Math.sin(p * Math.PI) * 2.4 * g;
    DRY[0][i0 + i] += v * (1 - pan) * .7; DRY[1][i0 + i] += v * (1 + pan) * .7; SEND[0][i0 + i] += v * .3; SEND[1][i0 + i] += v * .3;
  }
};
const riser = (at, len, g = .2) => {
  let y = 0; add(DRY, at, len, g, (t, p) => { y += (.02 + .5 * p * p) * (noise() - y); return y * p * p * 2.2; }, 0, .4);
  add(DRY, at, len, g * .35, (t, p) => Math.sin(TAU * (220 * t + 330 * t * t / len)) * p * p, 0, .5);
};
const downer = (at, len, g = .2) => add(DRY, at, len, g, (t, p) => Math.sin(TAU * (700 * t - 300 * t * t / len)) * Math.pow(1 - p, 1.5) * .6, 0, .6);
const coin = (at, g = .2) => { blip(at, 83, g, .09); const w = pulse(midi(88), .5); add(DRY, at + .08, .7, g, (t, p) => w(t) * Math.pow(1 - p, 2.2), 0, .7); };

// ---- SCENE 01: darkness, the first pixel, the field wakes up (0 - 5) ----
{ const f = lp(.004); add(PAD, .2, 5.2, .5, (t, p) => f(noise()) * 6 * Math.min(1, p / .5) * Math.min(1, (1 - p) / .1)); }      // room tone
add(PAD, .3, 5, .16, (t, p) => Math.sin(TAU * 55 * t) * Math.min(1, p / .4) * Math.min(1, (1 - p) / .1));                           // sub drone
blip(.6, 81, .16, .12); add(DRY, .6, .9, .1, (t, p) => Math.sin(TAU * 1760 * t) * Math.pow(1 - p, 4), 0, .9);                       // first pixel
const PENTA = [69, 72, 74, 76, 79, 81, 84, 86, 88];
for (let i = 0; i < 26; i++) { const t = .95 + 1.5 * Math.pow(i / 26, .8) + (noise() * .02); blip(t, PENTA[(i * 5 + (i >> 2)) % PENTA.length], .035 + .02 * (i % 3), .06, noise() * .7); }
[57, 64, 69].forEach((n, i) => padNote(1.6, 3.5, n, .05, [-.4, .4, 0][i]));
[1.75, 1.86, 1.97, 2.4, 2.51, 2.62, 3.0, 3.11].forEach((t) => tick(t, .08));                                                        // words land
riser(3.4, 1.6, .26);

// ---- SCENE 02: the name, then the site (5 - 12) ----
whoosh(4.75, .6, .25, 0, 0);
for (let i = 0; i < 14; i++) blip(5.05 + i * .045, 72 + i, .05, .04, noise() * .5);                                                 // pixels gather
impact(5.72, .9); coin(5.74, .2);
[...'HOMEBREW'].forEach((_, i) => tick(5.97 + i * .035, .07)); [...'ARCADE'].forEach((_, i) => blip(6.22 + i * .04, 76 + i * 2, .07, .05));
[45, 57, 60, 64, 69].forEach((n, i) => padNote(5.72, 2.4, n, .06, (i - 2) * .25));
whoosh(7.55, .9, .22, .6, -.6);                                                                                                    // logo flies to the top bar
blip(8.5, 88, .1, .06);
whoosh(8.7, 1.6, .16, -.3, .3);                                                                                                    // camera pulls back
blip(9.62, 79, .1); blip(9.7, 84, .1);                                                                                             // caption

// ---- music grid from 8.0: Am F C G, a bar (2 s) each ----
const CH = [[45, [57, 60, 64, 69]], [41, [53, 57, 60, 65]], [48, [55, 60, 64, 67]], [43, [55, 59, 62, 67]]];
const chordAt = (t) => CH[Math.floor((t - 8) / 2) % 4];
const sect = (t) => (t < 12 ? 'intro' : t < 23 ? 'explore' : t < 38 ? 'games' : t < 49 ? 'phil' : t < 55.4 ? 'end' : 'out');
for (let t = 8; t < 56; t += 2) {
  const [root, tones] = chordAt(t), s = sect(t);
  if (t >= 55.4) break;
  const pg = s === 'phil' ? .075 : s === 'games' ? .05 : .055;
  tones.forEach((n, i) => padNote(t, 2.05, n, pg, (i - 1.5) * .3));
  padNote(t, 2.05, root, pg * .8);
}
for (let b = 0; 8 + b * BEAT < 55.4; b++) {
  const t = 8 + b * BEAT, [root, tones] = chordAt(t), s = sect(t), bar = Math.floor(b / 4), inBar = b % 4;
  // arpeggio, sixteenth notes
  const ag = s === 'intro' ? .03 + .02 * ((t - 8) / 4) : s === 'explore' ? .055 : s === 'games' ? .06 : s === 'phil' ? (t < 44 ? 0 : .04) : .06;
  if (ag > 0) for (let k = 0; k < 4; k++) {
    const idx = (b * 4 + k), n = tones[[0, 2, 1, 3, 2, 1, 3, 2][idx % 8]] + 12 + (idx % 16 === 15 ? 12 : 0);
    pluck(t + k * BEAT / 4, BEAT / 4 * 1.6, n, ag, k % 2 ? .45 : -.45);
  }
  if (s === 'phil' && t < 44 && inBar % 2 === 0) pluck(t, .9, tones[(b / 2) % 4 | 0] + 12, .06, 0, .8);
  // drums
  const drop = (t >= 22.5 && t < 23) || (t >= 37.5 && t < 38) || (t >= 48 && t < 49);        // a breath before each scene hit
  if ((s === 'explore' || s === 'games' || s === 'end') && !drop) {
    kick(t, s === 'explore' && t < 14 ? .8 : .95);
    if (inBar % 2 === 1) { snare(t, s === 'explore' ? .22 : .3); if (s !== 'explore') clap(t, .12); }
    hat(t + BEAT / 2, .085, .07);
    if (s !== 'explore' || t >= 16) { hat(t + BEAT / 4, .04); hat(t + BEAT * 3 / 4, .04); }
  }
  if (s === 'phil' && t >= 44 && inBar === 0) kick(t, .7);
  // bass: off-beat eighths, the synthwave gallop
  if (s === 'explore' || s === 'games' || s === 'end') {
    if (!drop) { bass(t, BEAT * .45, root - 12, .2); bass(t + BEAT / 2, BEAT * .42, root - 12 + (inBar === 3 ? 12 : 0), .24); }
  } else if (s === 'phil' && inBar === 0) bass(t, 1.8, root - 12, .16);
}
// lead melody: games scene and the ending
const MEL = [[0, 76, 1], [1, 79, .5], [1.5, 81, 1.5], [3, 79, .5], [3.5, 76, .5], [4, 77, 1], [5, 81, .5], [5.5, 84, 1.5], [7, 81, 1],
  [8, 79, 1], [9, 84, .5], [9.5, 88, 1.5], [11, 86, .5], [11.5, 84, .5], [12, 83, 1], [13, 79, .5], [13.5, 86, 1.5], [15, 83, 1]];
for (const start of [24, 32, 49]) for (const [b, n, l] of MEL) { const t = start + b * BEAT; if ((start === 32 && t >= 37.4) || (start === 49 && t >= 55)) continue; lead(t, l * BEAT * .95, n, start === 24 ? .055 : .065); }

// ---- SCENE 03: pointer on the shelf (12 - 23) ----
impact(12, .5);
[13.45, 15.0, 16.1, 17.2, 18.1, 18.85, 19.5, 21.55].forEach((t, i) => blip(t, [84, 86, 88, 91, 88, 86, 84, 91][i], .07, .05, (i % 2 ? .3 : -.3)));        // hovers
tick(19.86, .2); blip(19.88, 72, .12, .05);                                                                                         // tab click
for (let i = 0; i < 7; i++) blip(19.97 + i * .07, 76 + [0, 2, 4, 7, 9, 12, 14][i], .05, .05, (i - 3) * .2);                          // shelf refills
tick(22.42, .22); blip(22.44, 67, .14, .06);                                                                                        // press play
riser(21.6, 1.4, .24);

// ---- SCENE 04: five games, three seconds each (23 - 38) ----
for (let i = 0; i < 5; i++) {
  const t = 23 + i * 3;
  impact(t, i ? .5 : .85); whoosh(t - .3, .55, .2, i % 2 ? .7 : -.7, i % 2 ? -.7 : .7);
  [...Array(6)].forEach((_, k) => tick(t + .14 + k * .024, .05));                                                                    // title letters
  snare(t + .7, .26); blip(t + .7, 96, .08, .05);                                                                                    // cut to gameplay
}
downer(37.4, .6, .16); whoosh(37.6, .6, .22, 0, 0);

// ---- SCENE 05: the philosophy (38 - 49) ----
impact(38, .6);
for (const [t, g] of [[39, .75], [41.5, .75], [44, 1]]) { impact(t, g); add(DRY, t, .5, .1, (tt, p) => noise() * Math.pow(1 - p, 6), 0, .8); }
[45, 57, 64, 72, 76].forEach((n, i) => padNote(44, 5, n, .05, (i - 2) * .3));
for (let i = 0; i < 16; i++) snare(48 + i * .0625, .05 + i * .012);
riser(46.6, 2.4, .26);

// ---- SCENE 06: the final reveal (49 - 58.5) ----
impact(49, .85);
[50.2, 50.29, 50.38, 50.52, 50.61].forEach((t) => tick(t, .07)); [52.5, 52.59, 52.68, 52.82, 52.91].forEach((t) => tick(t, .07));
whoosh(54.5, .8, .24, .6, -.4); riser(54.3, 1.1, .2);
for (let i = 0; i < 14; i++) blip(54.75 + i * .045, 72 + i, .05, .04, noise() * .5);
impact(55.42, 1); coin(55.44, .26);                                                                                                 // the signature: coin in the slot
[45, 57, 60, 64, 69, 72, 76].forEach((n, i) => padNote(55.42, 3, n, .06, (i - 3) * .22));
[...'HOMEBREW'].forEach((_, i) => tick(55.57 + i * .035, .06)); [...'ARCADE'].forEach((_, i) => blip(55.82 + i * .04, 76 + i * 2, .06, .05));
blip(56.42, 84, .1); blip(56.5, 88, .1); blip(56.58, 91, .12, .3);                                                                   // the address

// ---- mix: duck the pads under the kick, echo + small reverb, soft clip, fade, normalise ----
const duck = new Float32Array(N).fill(1);
for (const k of KICKS) { const i0 = Math.round(k * SR); for (let i = 0; i < SR * .28 && i0 + i < N; i++) duck[i0 + i] = Math.min(duck[i0 + i], .35 + .65 * Math.pow(i / (SR * .28), 1.5)); }
const OUT = mk();
const D = [Math.round(.375 * SR), Math.round(.251 * SR)];                // dotted-eighth echo, crossed
const C = [1557, 1617, 1491, 1422, 1277, 1356].map((x) => Math.round(x * SR / 44100));
const echo = mk(), combs = C.map(() => new Float32Array(N));
let peak = 0;
for (let ch = 0; ch < 2; ch++) {
  let y = 0;
  for (let i = 0; i < N; i++) {
    const fb = i >= D[ch] ? echo[1 - ch][i - D[ch]] * .42 : 0;
    echo[ch][i] = SEND[ch][i] + fb;
  }
}
for (let ch = 0; ch < 2; ch++) {
  let l1 = 0;
  for (let i = 0; i < N; i++) {
    let rev = 0;
    for (let c = ch; c < C.length; c += 2) { const d = C[c] * 3; const buf = combs[c]; buf[i] = echo[ch][i] * .25 + (i >= d ? buf[i - d] * .78 : 0); rev += buf[i]; }
    const wet = echo[ch][i] * .35 + rev * .16;
    l1 += .6 * ((DRY[ch][i] + PAD[ch][i] * duck[i] + wet) - l1);
    const fade = Math.min(1, i / (SR * .05)) * Math.min(1, (N - i) / (SR * .7));
    OUT[ch][i] = Math.tanh(l1 * .5) * fade;
    peak = Math.max(peak, Math.abs(OUT[ch][i]));
  }
}
const g = .84 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(OUT[0][i] * g * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(OUT[1][i] * g * 32767), 46 + i * 4); }
const out = process.argv[2] || 'homebrew-arcade.wav';
fs.writeFileSync(out, buf);
console.log(`wrote ${out} (${DUR}s, peak before normalise ${peak.toFixed(2)})`);
// loudness per second, for a quick sanity check without listening
if (process.argv[3] === '--meter') { let line = ''; for (let sec = 0; sec < DUR; sec++) { let e = 0, n = 0; for (let i = sec * SR; i < Math.min(N, (sec + 1) * SR); i++) { e += (OUT[0][i] * g) ** 2; n++; } line += Math.round(20 * Math.log10(Math.sqrt(e / n) + 1e-6)) + ' '; } console.log(line); }
