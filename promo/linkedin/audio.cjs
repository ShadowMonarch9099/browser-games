// Soundtrack for linkedin.html: 128 BPM, every hit on the same beat grid as the picture.
//   node audio.cjs out.wav     Reuses the synth voices and mixdown of ../cinematic-audio.cjs with a new score.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../cinematic-audio.cjs'), 'utf8');
const b0 = 60 / 128;
const voices = src.slice(0, src.indexOf('// ---- SCENE 01')).replace('DUR = 58.5', `DUR = ${73 * b0}`).replace('const BEAT = .5;', `const BEAT = ${b0};`);
const mix = src.slice(src.indexOf('// ---- mix:')).replace('.375 * SR', `${b0 * .75} * SR`).replace('.251 * SR', `${b0 / 2} * SR`);
const score = `
const at = (b) => b * BEAT;
// F  G  Am  C : a bar each
const CH = [[41, [57, 60, 65, 69]], [43, [59, 62, 67, 71]], [45, [57, 60, 64, 72]], [48, [60, 64, 67, 72]]];
const HOOK = [[0, 76], [.75, 79], [1.5, 81], [2.5, 79], [3, 76], [4, 74], [4.75, 76], [5.5, 79], [6.5, 84], [7, 83]];
const gap = (b) => (b >= 7 && b < 8) || (b >= 11.5 && b < 12) || (b >= 43.5 && b < 44) || (b >= 59 && b < 60);
for (let b = 0; b < 68; b++) {
  const [root, tones] = CH[Math.floor(b / 4) % 4], q = b % 4, no = b >= 52 && b < 60, wall = b >= 44 && b < 48, full = b >= 12 && !no && !wall;
  if (q === 0) { tones.forEach((n, i) => padNote(at(b), BEAT * 4.05, n, .05, (i - 1.5) * .3)); padNote(at(b), BEAT * 4.05, root, .045); }
  if (!gap(b) && b >= 8 && b < 12) bass(at(b), BEAT * .9, root - 12, .16);
  else if (!gap(b)) {
    kick(at(b), .95); if (b % 2 && b >= 12) { snare(at(b), .26); clap(at(b), .15); } else if (b % 2) clap(at(b), .1);
    hat(at(b + .5), .085, .07); if (full) { hat(at(b + .25), .04); hat(at(b + .75), .045); }
    if (b < 8) { if (q % 2 === 0) bass(at(b), BEAT * 1.5, root - 12, .15); } else if (!no) { bass(at(b), BEAT * .4, root - 12, .16); bass(at(b + .5), BEAT * .42, root - 12, .25); if (full) bass(at(b + .75), BEAT * .2, root, .16); }
    else bass(at(b), BEAT * .8, root - 12, .24);
  }
  if (!no) for (let k = 0; k < 4; k++) pluck(at(b + k / 4), BEAT * .4, tones[[0, 2, 1, 3][(b + k) % 4]] + 12, full ? .05 : .035, k % 2 ? .5 : -.5);
}
for (const s of [0, 12, 20, 28, 36, 60]) for (const [o, n] of HOOK) if (s || o < 7) lead(at(s + o), BEAT * .62, n, s === 0 ? .075 : .09);
for (const o of [0, 1, 2, 3, 4, 5, 6, 7]) blip(at(44 + o), 72 + [0, 4, 7, 12, 7, 12, 16, 19][o], .09, .1, o % 2 ? .4 : -.4);
// picture hits
impact(0, .5); for (const b of [2]) whoosh(at(b) - .1, .25, .15);
impact(at(4), .5); for (let i = 0; i < 20; i++) tick(at(4.55) + i * .026, .05); riser(at(6), BEAT * 2, .22);
impact(at(8), .95); coin(at(8) + .02, .24); [...'HOMEBREW'].forEach((_, i) => tick(at(8.6 + i * .07), .07)); [...'ARCADE'].forEach((_, i) => blip(at(9.05 + i * .07), 76 + i * 2, .06, .05)); riser(at(10), BEAT * 2, .2);
const CUTS = [12, 16, 20, 24, 28, 32, 34, 36, 38, 40, 42]; CUTS.forEach((b, i) => { whoosh(at(b) - .16, .34, .2, i % 2 ? .7 : -.7, i % 2 ? -.7 : .7); impact(at(b), i < 5 ? .5 : .34); });
whoosh(at(44), BEAT * 2, .22, 0, 0); for (let i = 0; i < 31; i++) blip(at(44.3 + i * .055), 69 + (i * 7) % 24, .035, .05, (i % 5 - 2) * .3);
impact(at(45.8), .5); impact(at(48), .6); whoosh(at(48) - .14, .3, .2, -.6, .6);
for (const b of [52, 54, 56]) { impact(at(b), .6); whoosh(at(b + .85), .2, .34, -.8, .8); downer(at(b + 1.05), .4, .12); }
impact(at(58), .8); riser(at(58.6), BEAT * 1.4, .26); impact(at(60), 1); coin(at(60) + .02, .28);
blip(at(62), 84, .1); blip(at(62.2), 88, .1); blip(at(62.4), 91, .12); coin(at(67.7), .14);
impact(at(68), .5); [41, 57, 60, 64, 69, 72, 79].forEach((n, i) => padNote(at(68), BEAT * 5, n, .07, (i - 3) * .22));
`;
new Function('require', 'process', voices + score + mix)(require, process);
