/* Original, dependency-free adaptive beat estimator. */
(function(root){
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class BeatTracker {
 constructor(bpm=100){this.reset(bpm)}
 reset(bpm=100,mode='auto'){this.mode=mode;this.anchor=clamp(bpm,70,115);this.bpm=bpm;this.period=60/bpm;this.onsets=[];this.last=null;this.phase=null;this.confidence=0;}
 add(t){
 if(!Number.isFinite(t)||this.last!==null&&t-this.last<.13)return null;
 if(this.last!==null&&t-this.last>3)this.reset(this.bpm,this.mode);
 this.last=t;this.onsets.push(t);this.onsets=this.onsets.filter(x=>t-x<8).slice(-24);
 if(this.onsets.length<5)return null;
 const ds=this.onsets.slice(1).map((x,i)=>x-this.onsets[i]).filter(d=>d>=.14&&d<=2.4);
 if(ds.length<4)return null;
 let best=this.bpm,score=-1,fit=0;
 for(let bpm=this.mode==='auto'?55:50;bpm<=(this.mode==='auto'?140:200);bpm+=.5){
 const p=60/bpm;let sum=0,f=0,wSum=0;
 ds.forEach((d,i)=>{let match=0,s=0;for(const [m,w] of (this.mode==='eighth'?[[.5,1],[1,.75],[1.5,.55],[2,.5]]:this.mode==='quarter'?[[1,1],[2,.75],[3,.45],[4,.3]]:[[.5,.96],[1,1],[1.5,.75],[2,.78],[3,.48],[4,.32]])){const q=Math.exp(-.5*((d-p*m)/Math.max(.035,p*.075))**2);if(q*w>s){s=q*w;match=q;}}const weight=Math.pow(.88,ds.length-1-i);sum+=s*weight;f+=match*weight;wSum+=weight;});
 const s=sum/wSum*Math.exp(-Math.abs(Math.log2(bpm/(this.mode==='auto'?this.anchor:this.bpm)))*(this.mode==='auto'?.30:.13));if(s>score){score=s;best=bpm;fit=f/wSum;}
 }
 this.confidence=clamp(fit*score/.8,0,1);if(this.confidence<.5)return null;
 this.bpm=clamp(this.bpm+(this.onsets.length<=7?.65:.20)*(best-this.bpm),this.mode==='auto'?55:50,this.mode==='auto'?140:200);this.period=60/this.bpm;
 if(this.phase===null)this.phase=t;
 else {const grid=this.mode==='quarter'?this.period:this.period/2;const n=Math.round((t-this.phase)/grid);const error=t-this.phase-n*grid;this.phase+=Math.round((t-this.phase)/this.period)*this.period+clamp(.20*error,-.025,.025);}
 return {bpm:this.bpm,confidence:this.confidence,time:t,phase:this.phase};
 }
 nextBeat(after){if(this.phase===null)return null;return this.phase+Math.ceil((after-this.phase)/this.period)*this.period;}
}
if(typeof module!=='undefined'&&module.exports)module.exports={BeatTracker};else root.BeatTracker=BeatTracker;
})(typeof globalThis!=='undefined'?globalThis:this);
