const assert=require('node:assert/strict'),a=require('./backing');
assert.equal(a.choose('rock',120,{density:3}).style,'pad');
assert.equal(a.choose('house',125).style,'pulse');
assert.equal(a.choose('rock',100).style,'keys');
assert.equal(a.chord('C','pop',0).name,'C');assert.equal(a.chord('C','pop',1).name,'G');assert.equal(a.chord('C','pop',2).name,'Am');assert.equal(a.chord('C','pop',3).name,'F');
assert.equal(a.chord('A','minor',1).name,'F');assert.equal(a.chord('C','pop',1,2).name,'C');assert.equal(a.chord('C','pop',2,2).name,'G');
assert.equal(a.chord('','pop',0),null);assert.equal(a.events('pad',0,0,1,'','pop').length,0);
for(const key of a.keys)for(const prog of Object.keys(a.progressions))for(const style of ['pad','keys','arp','pulse','drums'])for(let bar=0;bar<8;bar++)for(let step=0;step<16;step++){const c=a.chord(key,prog,bar);for(const e of a.events(style,bar,step,.7,key,prog)){assert(e.gain>0&&e.gain<=1);assert(e.beats>0&&e.beats<=4);assert(e.notes.every(n=>c.notes.includes(n)&&n>=60&&n<=71));}assert.equal(a.events(style,bar,step,0,key,prog).length,0);}
assert.equal(a.events('drums',0,0,1,'C','pop').length,0);
console.log('Transposition, chord-tone accompaniment, progression timing, no-key silence and adaptive style passed');
