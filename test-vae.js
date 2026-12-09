const assert=require('node:assert/strict');const c=require('./vae-core');
(async()=>{
assert.deepEqual(c.chords('A','minor'),['Am','F','C','G']);assert.deepEqual(c.chords('C','major'),['C','G','Am','F']);
let disposed=0,calls=[];const sample={notes:[{pitch:60,quantizedStartStep:0,quantizedEndStep:24,program:0},{pitch:36,isDrum:true,quantizedStartStep:0,quantizedEndStep:2}],quantizationInfo:{stepsPerQuarter:24},totalQuantizedSteps:96};const z={dispose(){disposed++;}};
const model={dataConverter:{stepsPerQuarter:24,totalSteps:96},sample:async(n,t,a,s)=>{assert.equal(s,24);return [sample];},encode:async()=>z,decode:async(latent,t,a,s)=>{assert.equal(latent,z);calls.push(a.chordProgression[0]);return [sample];}};
const out=await c.generate(model,c.chords('A','minor'),.65);assert.deepEqual(calls,['Am','F','C','G']);assert.equal(disposed,1);
const seq=c.assemble(out,true,8,100);assert.equal(seq.totalQuantizedSteps,3072);assert.equal(seq.notes.length,64);assert(seq.notes.some(n=>n.quantizedStartStep===96));assert.equal(c.assemble(out,false,8).notes.length,32);
assert(seq.notes.every(n=>n.quantizedStartStep<n.quantizedEndStep&&n.quantizedEndStep<=seq.totalQuantizedSteps));console.log('MusicVAE orchestration: shared latent, chord progression, note offsets, loop length and drum filtering passed');
})().catch(e=>{console.error(e);process.exitCode=1;});