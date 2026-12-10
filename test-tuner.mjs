import assert from "node:assert/strict";
import {PitchDetector} from "./vendor/pitchy.mjs";
import {tunings,hz,reading,measure} from "./tuner-core.mjs";
let count=0,maxError=0;
for(const rate of [44100,48000])for(const m of tunings.standard.notes)for(const offset of [-20,0,20]){
 const f=hz(m)*2**(offset/1200);
 const w=Float32Array.from({length:4096},(_,i)=>.15*Math.sin(2*Math.PI*f*i/rate)+.22*Math.sin(4*Math.PI*f*i/rate)+.08*Math.sin(6*Math.PI*f*i/rate));
 const d=measure(PitchDetector.forFloat32Array(4096),w,rate);assert(d);const err=Math.abs(1200*Math.log2(d.frequency/f));assert(err<2);maxError=Math.max(maxError,err);assert.equal(reading(d.frequency).target,m);count++;
}
assert.equal(measure(PitchDetector.forFloat32Array(4096),new Float32Array(4096),48000),null);
assert.equal(reading(hz(38),"dropD").target,38);assert.equal(reading(hz(69),"chromatic").note,"A4");assert.equal(reading(hz(52),"standard",0).target,40);assert(Math.abs(reading(hz(40),"standard",0).cents)<.001);
console.log(count+" harmonic guitar-like cases passed; maximum error "+maxError.toFixed(3)+" cents; silence and tuning presets passed");
