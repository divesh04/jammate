const assert=require('node:assert/strict');const {RhythmModel}=require('./rhythm');const grooves=require('./grooves');
for(const bpm of [65,80,90,100]){const m=new RhythmModel(),p=60/bpm;for(let i=0;i<720;i++){const t=i/60,d=t/p-Math.round(t/p);m.frame(t,Math.exp(-.5*(d/.03)**2));}for(let t=0;t<12;t+=p)m.attack(t,1);const r=m.estimate(11.99,100,0);assert(r&&Math.abs(r.bpm-bpm)<4);assert(Number.isFinite(r.phase));assert(grooves[m.suggest(r.bpm,r.phase).id]);console.log('Periodic input',bpm,r.bpm);}
const silent=new RhythmModel();for(let i=0;i<720;i++)silent.frame(i/60,0);assert.equal(silent.estimate(11.99),null);assert.equal(silent.suggest(90,0),null);
const m=new RhythmModel();for(let i=0;i<720;i++){let t=i/60,d=t/.5-Math.round(t/.5);m.frame(t,Math.exp(-.5*(d/.03)**2));}for(let t=0;t<12;t+=.5)m.attack(t,1);const r=m.estimate(11.99);assert(r.bpm<70&&r.ambiguous);console.log('Conservative half-time selection',r.bpm);
const {chooseTempo}=require('./rhythm');const c=(bpm,score,beat,bar)=>({bpm,score,q:[0,beat,0,0,bar]});
assert.equal(chooseTempo([c(121,.143,.19,.33),c(60.5,.142,-.01,.19)]).bpm,121);
assert.equal(chooseTempo([c(60,.145,-.01,.19),c(120,.14,.19,.33)]).bpm,120);
assert.equal(chooseTempo([c(132.5,.161,.26,.15),c(66.5,.148,.26,.12)]).bpm,66.5);
console.log('Fast pulse evidence, near-tied octave and conservative fallback passed');
const dense=new RhythmModel();for(let i=0;i<40;i++)dense.attack(i*.13,1);assert(['pop','funk'].includes(dense.suggest(125,0).id));
