/* Native Web Audio playback of the original JJazzLab MIDI events.
 * Samples use Magenta's documented SGM Plus format. */
(function(root){
const BASE='https://storage.googleapis.com/magentadata/js/soundfonts/sgm_plus';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const program=n=>n.isDrum?'drums':String(Number(n.program)||0);
function request(n,m,folder){const pitch=clamp(n.pitch,m.minPitch,m.maxPitch),velocity=clamp(Number(n.velocity)||75,1,127),layer=m.velocities?.length?m.velocities.reduce((a,b)=>Math.abs(a-velocity)<=Math.abs(b-velocity)?a:b):null;return {url:BASE+'/'+folder+'/p'+pitch+(layer===null?'':'_v'+layer)+'.mp3',rate:2**((n.pitch-pitch)/12),velocity,layer,meta:m};}
async function parallel(items,limit,fn){let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const j=i++;await fn(items[j]);}}));}
class NativeMidiPlayer{
 constructor(ctx){this.ctx=ctx;this.output=ctx.createGain();this.output.gain.value=.8;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-15;comp.ratio.value=5;this.meter=ctx.createAnalyser();this.meter.fftSize=256;this.level=new Float32Array(256);this.output.connect(comp).connect(this.meter).connect(ctx.destination);this.buffers=new Map();this.active=new Set();this.events=[];this.timer=null;}
 async resume(){if(this.ctx.state==='running')return;let timeout;try{await Promise.race([this.ctx.resume(),new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error('Audio did not unlock; tap Play again.')),3500))]);}finally{clearTimeout(timeout);}if(this.ctx.state!=='running')throw Error('Audio context: '+this.ctx.state);}
 async json(url){const r=await fetch(url);if(!r.ok)throw Error('SoundFont metadata HTTP '+r.status);return r.json();}
 async prepare(seq,progress=()=>{}){
  this.stop();this.events=[];const bank=await this.json(BASE+'/soundfont.json'),specs=new Map(),groups=[...new Set(seq.notes.map(program))];
  await parallel(groups,4,async id=>{const folder=bank.instruments[id];if(!folder)throw Error('Missing SoundFont instrument '+id);const meta=await this.json(BASE+'/'+folder+'/instrument.json');if(!Number.isFinite(meta.minPitch)||!Number.isFinite(meta.maxPitch))throw Error('Invalid instrument range');specs.set(id,{folder,meta});});
  const events=seq.notes.filter(n=>Number.isFinite(n.startTime)&&Number.isFinite(n.endTime)&&n.endTime>n.startTime).map(n=>{const s=specs.get(program(n));return {...n,sample:request(n,s.meta,s.folder)};}).sort((a,b)=>a.startTime-b.startTime);
  const urls=[...new Set(events.map(n=>n.sample.url))],needed=new Set(urls);for(const u of this.buffers.keys())if(!needed.has(u))this.buffers.delete(u);
  let done=0;progress(0,urls.length);
  await parallel(urls,6,async url=>{if(!this.buffers.has(url)){const r=await fetch(url);if(!r.ok)throw Error('Sample HTTP '+r.status+' · '+url.split('/').at(-1));const b=await this.ctx.decodeAudioData(await r.arrayBuffer());if(!b.length||!b.duration)throw Error('Empty decoded sample');this.buffers.set(url,b);}progress(++done,urls.length);});
  if(!events.some(n=>!n.isDrum))throw Error('No playable pitched notes');
  this.events=events;this.duration=events.reduce((d,n)=>Math.max(d,n.endTime),Number(seq.totalTime)||0);return {notes:events.length,samples:urls.length,instruments:groups.length};
 }
 volume(v){this.output.gain.setTargetAtTime(clamp(v,0,1.5),this.ctx.currentTime,.02);}
 rms(){this.meter.getFloatTimeDomainData(this.level);return Math.sqrt(this.level.reduce((s,x)=>s+x*x,0)/this.level.length);}
 voice(n,t){const b=this.buffers.get(n.sample.url);if(!b)throw Error('Missing decoded audio');const o=this.ctx.createBufferSource(),g=this.ctx.createGain(),rate=n.sample.rate;o.buffer=b;o.playbackRate.value=rate;
  const available=b.duration/rate,held=Math.max(.02,n.endTime-n.startTime),drum=n.isDrum||n.sample.meta.percussive,release=drum?.06:Math.min(.18,held*.4),dur=Math.min(available,drum?available:held+release),attack=Math.min(.006,dur*.15),peak=.35*(n.sample.layer?clamp(n.sample.velocity/n.sample.layer,.3,1.3):n.sample.velocity/100);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+attack);g.gain.setValueAtTime(peak,Math.max(t+attack,t+dur-release));g.gain.linearRampToValueAtTime(0,t+dur);o.connect(g).connect(this.output);this.active.add(o);o.onended=()=>{this.active.delete(o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+dur+.005);this.count++;
 }
 start(loop,state){if(this.ctx.state!=='running')throw Error('Audio context not running');if(!this.events.length)throw Error('Prepare backing first');this.stop();this.started=this.ctx.currentTime+.12;this.count=0;let index=0,pass=0,finished=false;
 const tick=()=>{try{const now=this.ctx.currentTime;if(this.ctx.state!=='running')throw Error('Audio interrupted · press Play again');while(!finished){const n=this.events[index],t=this.started+pass*this.duration+n.startTime;if(t>now+.18)break;if(t>=now-.2)this.voice(n,Math.max(t,now+.004));index++;if(index===this.events.length){if(!loop()){finished=true;break;}index=0;pass++;}}if(finished&&now>=this.started+(pass+1)*this.duration){this.stop();state('done');return;}state('playing',{seconds:Math.max(0,now-this.started),count:this.count,rms:this.rms()});}catch(e){this.stop();state('error',e.message);}};
 this.timer=setInterval(tick,25);tick();
 }
 stop(){if(this.timer!==null)clearInterval(this.timer);this.timer=null;for(const o of this.active){try{o.stop();}catch{}}this.active.clear();}
 test(){const t=this.ctx.currentTime+.03,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.value=440;o.type='sine';g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22,t+.02);g.gain.linearRampToValueAtTime(0,t+.35);o.connect(g).connect(this.output);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.36);}
}
const api={NativeMidiPlayer,request};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NativeMidiPlayer=NativeMidiPlayer;
})(typeof globalThis!=='undefined'?globalThis:this);
