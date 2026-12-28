// Per-game capture scripts. Bots press real key events from inside the page.
module.exports = {
  'beat-sprint': { frames: 1500, acts: [{ at: 40, key: 'Enter' }, { at: 130, key: 'Enter' }],
    bot: `const G=BS.Game,r=G.run;if(!r||G.phase==='fail')return;const t=BS.Audio.songTime()-G.s.offset/1000;const c=['KeyA','KeyS','KeyD'];for(let i=r.first;i<r.notes.length;i++){const q=r.notes[i];if(q.t-t>0.012)break;if(!q.res&&!q._p){q._p=1;tap(c[q.lane]||'KeyS');}}` },
  'sky-stack': { frames: 1500, acts: [{ at: 40, key: 'Enter' }],
    bot: `const G=SS.Game,t=G.tower;if(!t||t.over||!t.mover||G.state!=='play')return;const m=t.mover,d=m[m.axis]-t.top()[m.axis];if(Math.abs(d)<0.03)tap('Space');` },
  'courier-sprint': { frames: 1800, acts: [{ at: 40, key: 'Enter' }],
    bot: `const g=CS.game;if(g.state!=='play'||!g.sim)return;const i=CS.Rules.autopilot(g.sim);if(i.left)tap('ArrowLeft');if(i.right)tap('ArrowRight');if(i.up)tap('ArrowUp');if(i.down)tap('ArrowDown');` },
  'puck-scuffle': { frames: 1800, acts: [{ at: 40, key: 'ArrowDown' }, { at: 60, key: 'Enter' }],
    bot: `const G=PS.Game,m=G.match;if(!m||G.state!=='play'){['KeyW','KeyS','KeyA','KeyD'].forEach(k=>K(k,false));return;}const L=m.mallets[0].y+0.25,me=m.mallets[0];const p=m.pucks.reduce((b,q)=>q.y>b.y?q:b,m.pucks[0]);if(!p){['KeyW','KeyS','KeyA','KeyD'].forEach(k=>K(k,false));return;}let tx=p.x,ty=L-0.3;if(p.y>L/2-0.05){if(p.y<me.y-0.02){tx=p.x+(p.x-0.5)*0.15;ty=p.y-0.02;}else{tx=p.x<0.5?p.x+0.2:p.x-0.2;ty=Math.min(L-0.1,p.y+0.2);}}const e=0.025;K('KeyA',tx<me.x-e);K('KeyD',tx>me.x+e);K('KeyW',ty<me.y-e);K('KeyS',ty>me.y+e);` },
  'bonk-brawl': { frames: 1800, acts: [{ at: 40, key: 'Enter' }, { at: 100, key: 'KeyF' }, { at: 140, key: 'KeyF' }],
    bot: `const G=BB.Game,m=G.match;if(!m||G.screen!=='play'||n<200){return;}const f=m.fighters[0],o=m.fighters[1];if(!f||!o||f.x===undefined)return;const dx=o.x-f.x,dy=o.y-f.y;const P=m.stage.plats[0];const cx=P[0]+P[2]/2;const off=f.x<P[0]||f.x>P[0]+P[2];if(off&&f.y>P[1]-0.5){K('KeyD',f.x<cx);K('KeyA',f.x>cx);if(f.vy>1&&n%6===0)tap('KeyW');return;}K('KeyD',dx>0.9);K('KeyA',dx<-0.9);if(Math.abs(dx)<1.6&&Math.abs(dy)<1.3&&n%9===0)tap(n%27===0?'KeyG':'KeyF');if(dy<-1.2&&n%22===0)tap('KeyW');` },
};
