/* Causal, multi-scale rhythm inference. All audio stays in the browser. */
(function(root){
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const median=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.floor(s.length/2)]:0;};
// Retain the conservative octave preference unless independent beat and bar
// evidence support the faster interpretation. Candidates are score-sorted.
function chooseTempo(candidates){
 let top=candidates[0];
 const fastEvidence=(fast,slow)=>fast.q[1]-slow.q[1]>.09&&fast.q[4]-slow.q[4]>.07&&slow.score-fast.score<.035;
 const half=candidates.find(c=>Math.abs(c.bpm-top.bpm/2)<2);
 const double=candidates.find(c=>Math.abs(c.bpm-top.bpm*2)<4);
 if(half&&top.score-half.score<.03&&!fastEvidence(top,half))top=half;
 if(double&&fastEvidence(double,top))top=double;
 return top;
}
class RhythmModel{
 constructor(){this.reset();}
 reset(){this.frames=[];this.attacks=[];this.lastEval=-Infinity;this.result=null;}
 frame(t,v){if(!Number.isFinite(t)||!Number.isFinite(v))return;this.frames.push([t,Math.max(0,v)]);while(this.frames.length&&this.frames[0][0]<t-12.2)this.frames.shift();}
 attack(t,w){if(!Number.isFinite(t)||!Number.isFinite(w))return;this.attacks.push([t,Math.max(0,w)]);while(this.attacks.length&&this.attacks[0][0]<t-12.2)this.attacks.shift();}
 estimate(now,anchor=100,begin=-Infinity){
  if(now-this.lastEval<.65)return this.result;this.lastEval=now;
  const f=this.frames.filter(x=>x[0]>=begin&&x[0]>=now-12);if(f.length<150||f.at(-1)[0]-f[0][0]<5)return null;
  const rate=60,origin=f[0][0],n=Math.floor((f.at(-1)[0]-origin)*rate)+1;if(n<300)return null;
  const vals=f.map(x=>x[1]).sort((a,b)=>a-b),cap=vals[Math.floor(.98*(vals.length-1))];if(cap<.005)return null;
  const raw=new Float64Array(n);let j=0;for(let i=0;i<n;i++){const t=origin+i/rate;while(j+1<f.length-1&&f[j+1][0]<t)j++;const a=f[j],b=f[j+1]||a;const u=clamp((t-a[0])/Math.max(.001,b[0]-a[0]),0,1);raw[i]=Math.min(cap,a[1]+u*(b[1]-a[1]));}
  const y=raw.map((x,i)=>(2*x+(raw[i-1]??x)+(raw[i+1]??x))/4);const mean=y.reduce((a,b)=>a+b,0)/n;let energy=0;for(let i=0;i<n;i++){y[i]-=mean;energy+=y[i]*y[i];}if(energy<1e-6)return null;
  const ac=new Float64Array(Math.min(n-1,Math.ceil(4.1*60/55*rate))+1);for(let lag=1;lag<ac.length;lag++){let s=0;for(let i=lag;i<n;i++)s+=y[i]*y[i-lag];ac[lag]=s/energy;}
  function at(lag){let best=-1;const r=Math.max(1,Math.round(lag*.025));for(let k=Math.max(1,Math.round(lag)-r);k<=Math.min(ac.length-1,Math.round(lag)+r);k++)best=Math.max(best,ac[k]);return best===-1?0:best;}
  const candidates=[];for(let bpm=55;bpm<=180;bpm+=.5){const p=60*rate/bpm;const q=[.5,1,2,3,4].map(m=>at(p*m));const score=.10*q[0]+.26*q[1]+.28*q[2]+.06*q[3]+.30*q[4]-.035*Math.abs(Math.log2(bpm/clamp(anchor,75,115)))-.025*Math.max(0,(bpm-140)/40);candidates.push({bpm,score,q});}
  candidates.sort((a,b)=>b.score-a.score);const top=chooseTempo(candidates);const other=candidates.find(c=>Math.abs(c.bpm-top.bpm)>Math.max(5,top.bpm*.07));if(top.score<.055)return null;
  const margin=Math.max(0,top.score-(other?.score??0)),confidence=clamp(.38+1.8*top.score+1.5*margin,0,1);const period=60/top.bpm;
  const events=this.attacks.filter(x=>x[0]>=origin);let phase=origin,best=-Infinity;for(let k=0;k<32;k++){const p=origin+k*period/32;let s=0;for(const [t,w] of events){const d=(t-p)/period;s+=Math.sqrt(w)*Math.exp(-.5*((d-Math.round(d))/.12)**2);}if(s>best){best=s;phase=p;}}
  const result={bpm:top.bpm,phase,confidence,score:top.score,alternative:other?.bpm,margin,ambiguous:margin<.025};this.result=result;return result;
 }
 suggest(bpm,phase,begin=-Infinity){const a=this.attacks.filter(x=>x[0]>=begin);if(a.length<6||!Number.isFinite(phase))return null;const p=60/bpm,span=a.at(-1)[0]-a[0][0],density=a.length*p/Math.max(span,p),weights=a.map(x=>x[1]),med=median(weights)||.001;let off=0,total=0;for(const [t,w] of a){const x=(t-phase)/p,d=Math.abs(x-Math.round(x)),v=Math.min(3,w/med);total+=v;if(d>.20)off+=v;}const sync=off/Math.max(total,.001);let id='rock',reason='Steady backbeat';if(bpm<75){id='ballad';reason='Slow tempo, spacious accompaniment';}else if(density>2.6&&bpm>=115){id=sync>.48?'funk':'pop';reason='Fast playing; steady full-time backbeat';}else if(density>2.6){id='halftime';reason='Dense guitar attacks; leaves room for playing';}else if(sync>.48&&density>1.4){id='funk';reason='Frequent off-beat accents';}else if(bpm>=120){id='pop';reason='Brisk tempo, regular backbeat';}else if(density<1.15){id='ballad';reason='Sparse guitar attacks';}return {id,reason,density,sync};}
}
if(typeof module!=='undefined'&&module.exports)module.exports={RhythmModel,chooseTempo};else root.RhythmModel=RhythmModel;
})(typeof globalThis!=='undefined'?globalThis:this);
