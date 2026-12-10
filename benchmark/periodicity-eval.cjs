// Research only: Meyda chroma and Harte tonal-centroid harmonic novelty.
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const {replay}=require('./replay.cjs'),{RhythmModel}=require('../rhythm');
const M=require('./eval-deps/node_modules/meyda'),meyda=M.default||M;
const source=fs.readFileSync(path.join(__dirname,'../rhythm.js'),'utf8'),needle='candidates.push({bpm,score,q});';
if(!source.includes(needle))throw Error('Unexpected baseline');
const patched={exports:{}};
new Function('module',source.replace(needle,'candidates.push({bpm,score:score+(this.harmonicBonus?.(bpm,origin,now)??0),q});'))(patched);
const Assisted=patched.exports.RhythmModel;
const sum=a=>a.reduce((s,v)=>s+v,0),norm=a=>Math.sqrt(sum(a.map(v=>v*v))),clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function unit(a){const s=sum(a.map(Math.abs));return a.map(v=>s>1e-12?v/s:0);}
function tonnetz(chroma){
 const a=unit(chroma),out=[];
 for(const [s,r] of [[7/6,1],[3/2,1],[2/3,.5]]){
  out.push(r*sum(a.map((v,k)=>v*Math.sin(Math.PI*s*k))));
  out.push(r*sum(a.map((v,k)=>v*Math.cos(Math.PI*s*k))));
 }return out;
}
function avg(a,i,j){return a[i].map((_,k)=>sum(a.slice(i,j).map(v=>v[k]))/(j-i));}
function cosine(a,b){return clamp(1-sum(a.map((x,i)=>x*b[i]))/Math.max(1e-12,norm(a)*norm(b)),0,2);}
function extract(x,rate){
 const n=8192,hop=Math.round(rate*.05),dt=hop/rate;
 meyda.bufferSize=n;meyda.sampleRate=rate;meyda.chromaFilterBank=undefined;meyda.melFilterBank=undefined;meyda.barkScale=undefined;
 const ch=[],ton=[],rms=[],times=[];
 for(let end=n;end<=x.length;end+=hop){
  const seg=x.subarray(end-n,end),c=Array.from(meyda.extract('chroma',seg));
  if(!c.every(Number.isFinite))throw Error('Invalid chroma');
  ch.push(unit(c));ton.push(tonnetz(c));rms.push(Math.sqrt(seg.reduce((s,v)=>s+v*v,0)/n));times.push(end/rate);
 }
 const L=Math.max(2,Math.round(.20/dt)),streams={chroma:[],tonnetz:[]};
 for(let i=L;i+L<=times.length;i++){
  const r1=sum(rms.slice(i-L,i))/L,r2=sum(rms.slice(i,i+L))/L;
  const valid=Math.min(r1,r2)>.001&&Math.min(r1,r2)>.12*Math.max(r1,r2);
  const a=avg(ch,i-L,i),b=avg(ch,i,i+L),u=avg(ton,i-L,i),v=avg(ton,i,i+L);
  const time=(times[i-1]+times[i])/2-n/(2*rate),emit=times[i+L-1];
  streams.chroma.push({time,emit,v:valid?cosine(a,b):0});
  streams.tonnetz.push({time,emit,v:valid?norm(u.map((x,k)=>x-v[k])):0});
 }return {streams,dt};
}
function bonusFunction(stream,dt,weight){
 let key='',ac=[],strength=0;
 return (bpm,origin,now)=>{
  const next=origin+':'+now;
  if(next!==key){
   key=next;const f=stream.filter(x=>x.time>=origin&&x.emit<=now);ac=[];strength=0;
   if(f.length>=80){
    const v=f.map(x=>x.v),sorted=v.slice().sort((a,b)=>a-b),cap=sorted[Math.floor(.95*(v.length-1))];
    const clipped=v.map(x=>Math.min(x,cap)),mean=sum(clipped)/clipped.length,z=clipped.map(x=>x-mean);
    if(sum(z.map(x=>x*x))>1e-8&&cap>.015){
     strength=clamp((cap-mean)/Math.max(cap,.001),0,1);
     const maxLag=Math.min(Math.floor(z.length*.65),Math.ceil(8*60/50/dt)+1);
     for(let k=0;k<=maxLag;k++){let dot=0,a=0,b=0;for(let i=k;i<z.length;i++){dot+=z[i]*z[i-k];a+=z[i]*z[i];b+=z[i-k]*z[i-k];}ac[k]=dot/Math.max(1e-12,Math.sqrt(a*b));}
    }
   }
  }
  function at(l){const k=Math.floor(l);return k<1||k+1>=ac.length?0:ac[k]+(l-k)*(ac[k+1]-ac[k]);}
  const p=60/bpm/dt;
  return weight*strength*(.15*at(p)+.30*at(2*p)+.40*at(4*p)+.15*at(8*p));
 };
}
function peaks(s,dt){
 const h=Math.max(8,Math.round(2/dt)),out=[];let last=-Infinity;
 for(let i=h;i<s.length-1;i++){
  const a=s.slice(i-h,i).map(x=>x.v),mean=sum(a)/a.length,sd=Math.sqrt(sum(a.map(x=>(x-mean)**2))/a.length);
  if(s[i].v>Math.max(.015,mean+2*sd)&&s[i].v>=s[i-1].v&&s[i].v>s[i+1].v&&s[i].time-last>=.3){out.push({time:s[i].time,emitted:s[i+1].emit});last=s[i].time;}
 }return out;
}
function run(msg){
 const b=fs.readFileSync(msg.file),x=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
 const {streams,dt}=extract(x,msg.input.rate),r={baseline:JSON.parse(replay(msg.input,RhythmModel))},events={};
 for(const [name,stream] of Object.entries(streams)){
  events[name]=peaks(stream,dt);
  for(const weight of [.15,.30]){
   class Model extends Assisted{constructor(){super();this.harmonicBonus=bonusFunction(stream,dt,weight);}}
   r[name+'_'+weight]=JSON.parse(replay(msg.input,Model));
  }
 }return {r,events};
}
if(process.argv.includes('--self-test')){
 const a=tonnetz([1,0,0,0,0,0,0,0,0,0,0,0]);if(a.some((v,i)=>Math.abs(v-[0,1,0,1,0,.5][i])>1e-9))throw Error('Tonnetz transform');
 const rate=44100,x=Float32Array.from({length:rate*5},(_,i)=>.15*Math.sin(2*Math.PI*(i<2.5*rate?220:293.665)*i/rate));
 const e=extract(x,rate);if(e.streams.tonnetz.length<50||!e.streams.tonnetz.every(x=>x.emit>=x.time&&Number.isFinite(x.v)))throw Error('Causal features');
 const v=Array.from({length:240},(_,i)=>({time:i*.05,emit:i*.05+.25,v:Math.exp(-.5*((i%64)/2)**2)}));
 const f=bonusFunction(v,.05,.30);if(f(75,0,12)<=f(99,0,12))throw Error('Periodic harmonic bonus');
 if(f(75,0,1)!==0)throw Error('Future leakage');
 console.log('Tonal centroid, harmonic periodicity and causal feature tests passed');
}else readline.createInterface({input:process.stdin}).on('line',l=>{try{console.log(JSON.stringify(run(JSON.parse(l))));}catch(e){console.log(JSON.stringify({error:e.stack}));}});
