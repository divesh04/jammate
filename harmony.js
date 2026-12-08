/* JamMate harmony: Meyda audio features and Tonal chord vocabulary. */
(function(root){
const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class HarmonyTracker{
 constructor(tonal,meyda){this.tonal=tonal;this.meyda=meyda;this.templates=[];for(const name of names)for(const suffix of ['','m','7','maj7','m7','sus2','sus4','5']){const symbol=name+suffix,c=tonal.Chord.get(symbol);if(!c.empty&&c.notes.length>=2){const pcs=c.notes.map(n=>tonal.Note.chroma(n));if(pcs.every(n=>Number.isInteger(n)&&n>=0&&n<12))this.templates.push({symbol,root:name,pcs});}}this.reset();}
 reset(){this.pending=null;this.count=0;this.current=null;this.lastGood=-Infinity;}
 classify(chroma){if(!chroma||chroma.length!==12||Array.from(chroma).some(x=>!Number.isFinite(x)||x<0))return null;const max=Math.max(...chroma);if(max<1e-6)return null;const x=Array.from(chroma,v=>Math.max(0,v/max-.08)),total=x.reduce((a,b)=>a+b,0);if(total<.5)return null;const norm=Math.sqrt(x.reduce((s,v)=>s+v*v,0));let best=null,second=-Infinity;
 for(const t of this.templates){const n=t.pcs.length,vals=t.pcs.map(p=>x[p]),sum=vals.reduce((a,b)=>a+b,0),coverage=vals.filter(v=>v>.15).length/n;if(coverage<1)continue;const cosine=sum/(norm*Math.sqrt(n)),rootWeight=x[t.pcs[0]],score=.60*cosine+.40*sum/total+.025*rootWeight-.025*(n-3)**2;if(!best||score>best.score){second=best?.score??-Infinity;best={...t,score};}else second=Math.max(second,score);}
 if(!best||best.score<.73||best.score-second<.025)return null;return best;
 }
 observe(chroma,rms,t){const c=Number.isFinite(rms)&&rms>.006?this.classify(chroma):null;if(!c){this.pending=null;this.count=0;if(t-this.lastGood>.65)this.current=null;return this.current;}
 if(this.pending===c.symbol)this.count++;else{this.pending=c.symbol;this.count=1;}if(this.count>=3){this.current=c;this.lastGood=t;}else if(this.current?.symbol===c.symbol){this.lastGood=t;}else if(t-this.lastGood>.65)this.current=null;return this.current;}
 analyze(wave,sampleRate,t){this.meyda.bufferSize=wave.length;this.meyda.sampleRate=sampleRate;this.meyda.windowingFunction='hanning';const f=this.meyda.extract(['chroma','rms'],wave);return this.observe(f?.chroma,f?.rms,t);}
 bassNote(chord,step,mode='root'){if(!chord)return null;const notes=chord.pcs;let pc=notes[0];if(mode==='root-fifth'&&step===8){const fifth=(pc+7)%12;if(notes.includes(fifth))pc=fifth;}if(mode==='root-fifth'&&step===12)pc=notes[0];const midi=36+pc;const note=this.tonal.Note.fromMidi(midi),freq=this.tonal.Note.freq(note);return Number.isFinite(freq)?{note,freq,midi}:null;}
}
if(typeof module!=='undefined'&&module.exports)module.exports={HarmonyTracker};else root.HarmonyTracker=HarmonyTracker;
})(typeof globalThis!=='undefined'?globalThis:this);
