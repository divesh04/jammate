const assert=require('node:assert/strict');const {RhythmModel,chooseTempo}=require('./rhythm');const grooves=require('./grooves');
function pulse(bpm,sub=1,accent=false){const m=new RhythmModel(),p=60/bpm/sub;for(let i=0;i<720;i++){const t=i/60,k=Math.round(t/p),d=t/p-k,w=accent&&k%sub!==0?.15:1;m.frame(t,w*Math.exp(-.5*(d/.03)**2));}for(let k=0;k*p<12;k++)m.attack(k*p,accent&&k%sub!==0?.15:1);return m;}
for(const bpm of [50,55,65,80,90,100,110,120,140,160,180,200,220]){const m=pulse(bpm),r=m.estimate(11.99,100,0);assert(r&&Math.abs(r.bpm-bpm)<=2,JSON.stringify({bpm,r}));assert(Number.isFinite(r.phase));assert(grooves[m.suggest(r.bpm,r.phase).id]);console.log('Periodic input',bpm,r.bpm);}
const silent=new RhythmModel();for(let i=0;i<720;i++)silent.frame(i/60,0);assert.equal(silent.estimate(11.99),null);assert.equal(silent.suggest(90,0),null);
assert.equal(chooseTempo([{bpm:132.5,score:.161},{bpm:66.5,score:.148}]).bpm,132.5);
for(const bpm of [65,80,100]){const m=pulse(bpm,2,true),r=m.estimate(11.99,100,0);assert(r&&Math.abs(r.bpm-bpm)<=2,JSON.stringify({bpm,r}));console.log('Accented subdivisions',bpm,r.bpm);}
const dense=new RhythmModel();for(let i=0;i<40;i++)dense.attack(i*.13,1);assert(['pop','funk'].includes(dense.suggest(125,0).id));console.log('All tempo tests passed');
