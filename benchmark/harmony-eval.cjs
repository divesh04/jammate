// Research only. Actual Meyda 5.6.3 + upstream BeatFinder chord callback.
const fs=require('node:fs'),readline=require('node:readline'),path=require('node:path');
const Meyda0=require('./eval-deps/node_modules/meyda');const Meyda=Meyda0.default||Meyda0;
const source=fs.readFileSync(path.join(__dirname,'upstream-beatfinder.mjs'),'utf8');
let clock=0;
const {createChordAnalyzer,DEFAULT_CONFIG,cosineDistance}=new Function('performance',source.replace('export async function','async function').replace('export const _internal','const _internal')+'\nreturn {createChordAnalyzer,DEFAULT_CONFIG,cosineDistance};')({now:()=>clock});
function average(frames,a,b){const v=Array(12).fill(0);for(let i=a;i<b;i++)for(let j=0;j<12;j++)v[j]+=frames[i][j]/(b-a);return v;}
function analyze(x,rate,n){
 Meyda.bufferSize=n;Meyda.sampleRate=rate;Meyda.chromaFilterBank=undefined;Meyda.melFilterBank=undefined;Meyda.barkScale=undefined;
 const ch=[],ts=[],events=[];let callback;
 createChordAnalyzer({createMeydaAnalyzer(o){callback=o.callback;return {start(){}};}},{},{},{...DEFAULT_CONFIG,chordChromaBufferSize:n},(type,p)=>events.push({time:clock/1000,distance:p.distance}));
 for(let end=n;end<=x.length;end+=n){const c=Meyda.extract('chroma',x.subarray(end-n,end));if(!c||!c.every(Number.isFinite))throw Error('Non-finite Meyda chroma');clock=end/rate*1000;ch.push(c);ts.push(clock/1000);callback({chroma:c});}
 // JamMate research wrapper: compare sustained adjacent chroma averages.
 // No future frames beyond the emitted timestamp, delayed by confirmation window.
 const L=Math.max(2,Math.round(.45*rate/n)),nov=[],out=[];
 for(let i=L;i+L<=ch.length;i++)nov.push({t:ts[i-1],emit:ts[i+L-1],d:cosineDistance(average(ch,i-L,i),average(ch,i,i+L))});
 for(let i=1;i<nov.length-1;i++){const p=nov[i];if(p.d<.12||p.d<nov[i-1].d||p.d<=nov[i+1].d)continue;const before=nov.slice(Math.max(0,i-L),i),after=nov.slice(i+1,i+L+1);if(!before.length||!after.length||p.d-Math.min(...before.map(x=>x.d))<.07||p.d-Math.min(...after.map(x=>x.d))<.07)continue;const emitted=nov[Math.min(nov.length-1,i+L)].emit;if(out.length&&p.t-out.at(-1).time<.65)continue;out.push({time:p.t,emitted});}
 return {beatfinder:events,sustained:out};
}
function main(msg){const buf=fs.readFileSync(msg.file);const x=new Float32Array(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));const result={};for(const n of [2048,4096,8192])result[n]=analyze(x,msg.rate,n);return result;}
if(process.argv.includes('--self-test')){const rate=44100,x=Float32Array.from({length:rate*5},(_,i)=>.15*Math.sin(2*Math.PI*(i<2.5*rate?220:293.665)*i/rate));const r=analyze(x,rate,4096);if(!r.sustained.length)throw Error('No sustained change detected');console.log(JSON.stringify(r));}else{readline.createInterface({input:process.stdin}).on('line',l=>{try{console.log(JSON.stringify(main(JSON.parse(l))));}catch(e){console.log(JSON.stringify({error:e.message}));}});}
