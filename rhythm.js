/* Causal, multi-scale rhythm inference. All audio stays in the browser. */
(function(root){
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const median=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.floor(s.length/2)]:0;};
// Rank beat evidence without unconditional octave overrides.
function chooseTempo(candidates){return candidates[0];}
// Sustained harmonic changes, not chord naming. An 8192-point spectrum provides
// pitch-class peaks; separate bass and full-spectrum chroma are normalized.
function chroma(db,rate,size){
 const v=new Float64Array(24),lo=Math.max(1,Math.floor(65*size/rate)),hi=Math.min(db.length-2,Math.floor(1400*size/rate));let max=-Infinity;
 for(let k=lo;k<=hi;k++){const l=db[k-1],c=db[k],r=db[k+1];if(!Number.isFinite(c)||c<=l||c<r)continue;max=Math.max(max,c);const den=l-2*c+r,delta=Number.isFinite(den)&&Math.abs(den)>1e-9?clamp(.5*(l-r)/den,-.5,.5):0;const f=(k+delta)*rate/size;if(f<65||f>1400)continue;const note=((Math.round(69+12*Math.log2(f/440))%12)+12)%12,w=10**(c/20);v[note]+=w;if(f<300)v[12+note]+=w;}
 if(max< -85)return null;for(const offset of [0,12]){let s=0;for(let j=0;j<12;j++)s+=v[offset+j]**2;if(s<1e-16)return null;s=Math.sqrt(s);for(let j=0;j<12;j++)v[offset+j]/=s;}return v;
}
function chordChanges(frames,begin){
 const f=frames.filter(x=>x[0]>=begin);if(f.length<35)return null;
 const L=6,nov=[];
 for(let i=L;i+L<=f.length;i++){
  // Reject silence gaps and irregular sampling instead of treating them as harmony changes.
  if(f[i+L-1][0]-f[i-L][0]>1.5)continue;
  let d=0;for(const off of [0,12]){let dot=0,aa=0,bb=0;for(let j=0;j<12;j++){let a=0,b=0;for(let k=0;k<L;k++){a+=f[i-L+k][1][off+j];b+=f[i+k][1][off+j];}dot+=a*b;aa+=a*a;bb+=b*b;}d+=.5*(1-dot/Math.max(1e-12,Math.sqrt(aa*bb)));}
  nov.push({t:f[i][0],d});
 }
 const peaks=nov.filter((p,i)=>p.d>=.35&&i>0&&i<nov.length-1&&p.d>=nov[i-1].d&&p.d>nov[i+1].d&&Math.min(...nov.filter(q=>q.t>=p.t-.7&&q.t<p.t).map(q=>q.d))<p.d-.18&&Math.min(...nov.filter(q=>q.t>p.t&&q.t<=p.t+.7).map(q=>q.d))<p.d-.18).sort((a,b)=>b.d-a.d);
 const chosen=[];for(const p of peaks)if(chosen.every(q=>Math.abs(p.t-q.t)>=1.2))chosen.push(p);chosen.sort((a,b)=>a.t-b.t);
 if(chosen.length<3)return null;const gaps=chosen.slice(1).map((p,i)=>p.t-chosen[i].t),interval=median(gaps);
 if(interval<2.4||interval>4.8||gaps.some(g=>Math.abs(g-interval)>Math.max(.12,.065*interval)))return null;
 const mean=gaps.reduce((s,x)=>s+x,0)/gaps.length;return {bpm:240/mean,interval:mean,changes:chosen.length,times:chosen.map(p=>p.t)};
}
class RhythmModel{
 constructor(){this.reset();}
 reset(){this.frames=[];this.attacks=[];this.lastEval=-Infinity;this.result=null;this.harmony=[];this.lastHarmony=-Infinity;}
 frame(t,v){if(!Number.isFinite(t)||!Number.isFinite(v))return;this.frames.push([t,Math.max(0,v)]);while(this.frames.length&&this.frames[0][0]<t-12.2)this.frames.shift();}
 attack(t,w){if(!Number.isFinite(t)||!Number.isFinite(w))return;this.attacks.push([t,Math.max(0,w)]);while(this.attacks.length&&this.attacks[0][0]<t-12.2)this.attacks.shift();}
 harmonicFrame(t,v){if(!v||!Number.isFinite(t))return;this.harmony.push([t,v]);while(this.harmony.length&&this.harmony[0][0]<t-12.5)this.harmony.shift();}
 spectrum(now,db,rate,size){if(now-this.lastHarmony<.095)return;this.lastHarmony=now;this.harmonicFrame(now-size/(2*rate),chroma(db,rate,size));}
 estimate(now,anchor=100,begin=-Infinity,useHarmony=false){
  if(now-this.lastEval<.65)return this.result;this.lastEval=now;
  const f=this.frames.filter(x=>x[0]>=begin&&x[0]>=now-12);if(f.length<150||f.at(-1)[0]-f[0][0]<5)return null;
  const rate=60,origin=f[0][0],n=Math.floor((f.at(-1)[0]-origin)*rate)+1;if(n<300)return null;
  const vals=f.map(x=>x[1]).sort((a,b)=>a-b),cap=vals[Math.floor(.98*(vals.length-1))];if(cap<.005)return null;
  const raw=new Float64Array(n);let j=0;for(let i=0;i<n;i++){const t=origin+i/rate;while(j+1<f.length-1&&f[j+1][0]<t)j++;const a=f[j],b=f[j+1]||a;const u=clamp((t-a[0])/Math.max(.001,b[0]-a[0]),0,1);raw[i]=Math.min(cap,a[1]+u*(b[1]-a[1]));}
  const y=raw.map((x,i)=>(2*x+(raw[i-1]??x)+(raw[i+1]??x))/4);const mean=y.reduce((a,b)=>a+b,0)/n;let energy=0;for(let i=0;i<n;i++){y[i]-=mean;energy+=y[i]*y[i];}if(energy<1e-6)return null;
  const ac=new Float64Array(Math.min(n-1,Math.ceil(4.1*60/50*rate))+1);for(let lag=1;lag<ac.length;lag++){let s=0;for(let i=lag;i<n;i++)s+=y[i]*y[i-lag];ac[lag]=clamp(s/energy*n/(n-lag),-1,1);}
  function at(lag){const k=Math.floor(lag);if(k<1||k+1>=ac.length)return 0;return ac[k]+(lag-k)*(ac[k+1]-ac[k]);}
  const events0=this.attacks.filter(x=>x[0]>=origin);const gaps=events0.slice(1).map((x,i)=>x[0]-events0[i][0]);const weights=events0.map(x=>x[1]).sort((a,b)=>a-b),strong=events0.filter(x=>x[1]>=.65*(weights[Math.floor(.75*(weights.length-1))]||1));const accents=strong.slice(1).map((x,i)=>x[0]-strong[i][0]);function support(g,bpm){return g.length?g.reduce((s,d)=>s+Math.exp(-.5*((d-60/bpm)/Math.max(.025,.08*60/bpm))**2),0)/g.length:0;}const candidates=[];for(let bpm=50;bpm<=220;bpm+=.5){const p=60*rate/bpm;const q=[.5,1,2,3,4].map(m=>at(p*m));const score=.06*q[0]+.47*q[1]+.23*q[2]+.04*q[3]+.20*q[4]+.15*support(gaps,bpm)+.13*support(accents,bpm)-.015*Math.abs(Math.log2(bpm/clamp(anchor,65,150)));candidates.push({bpm,score,q});}
  candidates.sort((a,b)=>b.score-a.score);const onsetTop=chooseTempo(candidates);let top=onsetTop,harmonic=null;const evidence=useHarmony?chordChanges(this.harmony,origin):null;
  if(evidence){const target=candidates.reduce((a,b)=>Math.abs(b.bpm-evidence.bpm)<Math.abs(a.bpm-evidence.bpm)?b:a);if(target.score>=Math.max(.085,.45*onsetTop.score)){top=target;harmonic=evidence;}}
  const other=candidates.find(c=>Math.abs(c.bpm-top.bpm)>Math.max(5,top.bpm*.07));if(top.score<.055)return null;
  const octave=candidates.find(c=>Math.abs(c.bpm-top.bpm/2)<Math.max(1,top.bpm*.015)||Math.abs(c.bpm-top.bpm*2)<Math.max(2,top.bpm*.03));const margin=Math.max(0,top.score-(other?.score??0)),octaveAmbiguous=!!octave&&top.score-octave.score<.12,confidence=clamp(.38+1.6*top.score+1.2*margin,0,1);const period=60/top.bpm;
  const events=this.attacks.filter(x=>x[0]>=origin);let phase=origin,best=-Infinity;for(let k=0;k<32;k++){const p=origin+k*period/32;let s=0;for(const [t,w] of events){const d=(t-p)/period;s+=Math.sqrt(w)*Math.exp(-.5*((d-Math.round(d))/.12)**2);}if(s>best){best=s;phase=p;}}
  const result={bpm:top.bpm,phase,confidence,score:top.score,alternative:harmonic&&onsetTop!==top?onsetTop.bpm:octaveAmbiguous?octave.bpm:other?.bpm,margin,ambiguous:margin<.025||octaveAmbiguous||!!(harmonic&&onsetTop!==top),harmonic};this.result=result;return result;
 }
 suggest(bpm,phase,begin=-Infinity){const a=this.attacks.filter(x=>x[0]>=begin);if(a.length<6||!Number.isFinite(phase))return null;const p=60/bpm,span=a.at(-1)[0]-a[0][0],density=a.length*p/Math.max(span,p),weights=a.map(x=>x[1]),med=median(weights)||.001;let off=0,total=0;for(const [t,w] of a){const x=(t-phase)/p,d=Math.abs(x-Math.round(x)),v=Math.min(3,w/med);total+=v;if(d>.20)off+=v;}const sync=off/Math.max(total,.001);let id='rock',reason='Steady backbeat';if(bpm<75){id='ballad';reason='Slow tempo, spacious accompaniment';}else if(density>2.6&&bpm>=115){id=sync>.48?'funk':'pop';reason='Fast playing; steady full-time backbeat';}else if(density>2.6){id='halftime';reason='Dense guitar attacks; leaves room for playing';}else if(sync>.48&&density>1.4){id='funk';reason='Frequent off-beat accents';}else if(bpm>=120){id='pop';reason='Brisk tempo, regular backbeat';}else if(density<1.15){id='ballad';reason='Sparse guitar attacks';}return {id,reason,density,sync};}
}
if(typeof module!=='undefined'&&module.exports)module.exports={RhythmModel,chooseTempo};else root.RhythmModel=RhythmModel;
})(typeof globalThis!=='undefined'?globalThis:this);
