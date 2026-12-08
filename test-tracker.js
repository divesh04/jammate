const assert=require('node:assert/strict');const {BeatTracker}=require('./tracker');
for(const bpm of [65,90,120,165,190]){const b=new BeatTracker(100);for(let i=0;i<40;i++)b.add(i*60/bpm+.008*Math.sin(i*2.2));assert(Math.abs(b.bpm-bpm)<3);const n=b.nextBeat(b.last+.05);assert(n>=b.last+.05-1e-9&&n<=b.last+.05+b.period+1e-9);console.log(bpm,b.bpm.toFixed(1));}
const b=new BeatTracker(100);for(let i=0;i<30;i++)if(i%7!==3)b.add(i*.5);assert(Math.abs(b.bpm-120)<3);b.add(30);assert.equal(b.onsets.length,1);assert.equal(b.phase,null);
const c=new BeatTracker(100);let t=0;for(let i=0;i<35;i++){c.add(t);t+=.6;}for(let i=0;i<45;i++){c.add(t);t+=.45;}assert(Math.abs(c.bpm-133.33)<4);console.log('Tempo change, missing beats, gap reset and beat prediction passed');

for(const [mode,division] of [['quarter',1],['eighth',2]]){const b=new BeatTracker(100);b.reset(100,mode);for(let i=0;i<40;i++){if(i%11!==4)b.add(i*.5/division+.012*Math.sin(i*1.7));}assert(Math.abs(b.bpm-120)<4);console.log(mode,b.bpm.toFixed(1));}
