const assert=require('node:assert/strict'),a=require('./backing');
assert.equal(a.choose('rock',120,{density:3}).style,'minimal');
assert.equal(a.choose('ballad',65).style,'acoustic');
assert.equal(a.choose('funk',105,{density:1.9,sync:.6}).style,'funk');
assert.equal(a.choose('house',125).style,'electronic');
assert.equal(a.choose('rock',100).style,'rock');
for(const style of Object.keys(a.styles).filter(s=>s!=='auto'))for(let bar=0;bar<16;bar++)for(let step=0;step<16;step++){for(const e of a.events(style,bar,step,.7)){assert(e.gain>0&&e.gain<=1);assert(['shaker','tambourine','rim','clap','fill','crash'].includes(e.voice));}assert.equal(a.events(style,bar,step,0).length,0);}
assert.equal(a.events('drums',7,15).length,0);
assert(a.events('rock',3,15).some(e=>e.voice==='fill'));
assert(a.events('rock',8,0).some(e=>e.voice==='crash'));
assert(!a.events('rock',2,15).some(e=>e.voice==='fill'));
console.log('Arrangement selection, bounded gain, phrase fills and drums-only passed');
