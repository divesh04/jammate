'use strict';
const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let bpm=100,tracker=new BeatTracker(bpm),ctx,master,noise,stream,source,analyser,playing=false,listening=false,timer=0,raf=0,next=0,step=0,queue=[],lastBeat=null,lastAttack=-Infinity,lastEstimate=-Infinity,prev=null,base=0,dev=0,rms0=0,frames=0,taps=[],wake=null,prevNovelty=0,prevThreshold=0,prevRms=0,prevTime=0,olderNovelty=0,floor=.001,phaseCorrection=0,learnAt=null,learnDefault=100,learnedBpm=null,liveAt=0,autoPending=false;
let harmonicAnalyser=null;
let jamCapture=null, modelGrid=null;
function clearJamCapture(){
  jamCapture?.abort();
  jamCapture=null;
  modelGrid=null;
}
function beginJamCapture(){
  clearJamCapture();
  if (!source || !ctx?.audioWorklet || !$('follow').checked || $('subdivision').value!=='auto') return;
  const controller=new AbortController();
  jamCapture=controller;
  import('./jam-models/listen.mjs').then(({listen})=>listen(ctx,source,controller.signal,(origin,events)=>{
    if (controller.signal.aborted || !autoPending || !listening || playing || !$('follow').checked || $('subdivision').value!=='auto') return;
    const grid=JamGrid.decide(events,patterns);
    if(grid && ctx.currentTime-origin<=14) modelGrid={...grid,origin};
  })).catch(()=>{ /* Keep the live tracker available on unsupported browsers. */ });
}
let phaseTarget=0,phaseApplied=0,phaseAtBeat=0,micHandoffUntil=0,lastResumeAttempt=-Infinity;
const patterns=DrumGrooves,rhythm=new RhythmModel();let warmAttacks=[],lastHybrid=null,suggested=null,micTimer=0,micDeadline=0;const MIC_SECONDS=25;
const status=s=>$('status').textContent=s,hint=s=>$('hint').textContent=s;
function tempo(v){bpm=clamp(v,35,220);$('bpm').value=Math.round(bpm);$('tempo').value=Math.round(bpm);$('vaeLink').href='./vae.html?bpm='+Math.min(200,Math.round(bpm));$('jjazzLink').href='./jjazz.html?bpm='+Math.min(200,Math.round(bpm));}
function reset(){tracker.reset(bpm,$('subdivision').value);rhythm.reset();warmAttacks=[];lastHybrid=null;suggested=null;$('suggestion').textContent='Play guitar to get a groove suggestion.';$('useSuggestion').disabled=true;prev=null;base=dev=rms0=frames=0;prevNovelty=prevThreshold=prevRms=prevTime=olderNovelty=0;floor=.001;phaseCorrection=0;lastAttack=lastEstimate=-Infinity;}
function manual(v){clearJamCapture();$('follow').checked=false;tempo(v);learnDefault=bpm;learnedBpm=bpm;reset();status('Manual tempo');}
function session(type){try{if(navigator.audioSession)navigator.audioSession.type=type;}catch{}}
function gain(){return Math.pow(Number($('volume').value)/100,1.25)*2.25;}
async function audio(){if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});master=ctx.createGain();const comp=ctx.createDynamicsCompressor();master.gain.value=0;comp.threshold.value=-10;comp.knee.value=12;comp.ratio.value=12;comp.attack.value=.003;comp.release.value=.12;const limit=ctx.createWaveShaper();const curve=new Float32Array(4097);for(let i=0;i<curve.length;i++){const x=2*i/(curve.length-1)-1;curve[i]=.92*Math.tanh(1.65*x)/Math.tanh(1.65);}limit.curve=curve;master.connect(comp).connect(limit).connect(ctx.destination);noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}if(ctx.state!=='running')await ctx.resume();}
async function awake(){if(!wake&&navigator.wakeLock&&!document.hidden)try{wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null);}catch{}}
function release(){if(!playing&&!listening&&wake){wake.release().catch(()=>{});wake=null;}}
function kick(t,v){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(45,t+.13);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(v*.8+.001,t+.005);g.gain.exponentialRampToValueAtTime(.001,t+.24);o.connect(g).connect(master);o.start(t);o.stop(t+.26);const click=ctx.createOscillator(),cg=ctx.createGain();click.type='triangle';click.frequency.setValueAtTime(340,t);click.frequency.exponentialRampToValueAtTime(170,t+.045);cg.gain.setValueAtTime(v*.22+.001,t);cg.gain.exponentialRampToValueAtTime(.001,t+.065);click.connect(cg).connect(master);click.start(t);click.stop(t+.07);}
function hit(t,v,snare,open=false){const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),d=snare?.15:open?.17:.055;n.buffer=noise;f.type=snare?'bandpass':'highpass';f.frequency.value=snare?2200:5500;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(v+.001,t+.002);g.gain.exponentialRampToValueAtTime(.001,t+d);n.connect(f).connect(g).connect(master);n.start(t,Math.random()*.6);n.stop(t+d+.01);}
function setPhase(ms){phaseTarget=clamp(Number(ms)||0,-250,250)/1000;$('phase').value=Math.round(phaseTarget*1000);$('phaseValue').textContent=(phaseTarget>0?'+':'')+Math.round(phaseTarget*1000)+' ms';}
function phaseSlew(interval){const limit=Math.min(.020,interval*.25),delta=clamp(phaseTarget-phaseApplied,-limit,limit);phaseApplied+=delta;return delta;}
function advanceStep(){const interval=60/bpm/4*(1+(step%2===0?1:-1)*Number($('swing').value)/100);next+=interval+phaseSlew(interval);step=(step+1)%16;if(step%4===0){next+=phaseCorrection;phaseCorrection=0;}}
function recoverAudio(){const now=performance.now();if(!playing||!ctx||ctx.state==='running'||ctx.state==='closed'||now>micHandoffUntil||now-lastResumeAttempt<300)return;lastResumeAttempt=now;ctx.resume().catch(()=>{});}
function schedule(){if(!playing)return;if(ctx.state!=='running'){recoverAudio();return;}const now=ctx.currentTime;if(next<now-.1){queue=[];lastBeat=null;/* Skip missed subdivisions, preserving measure phase. */while(next<now-.025){if(phaseApplied===phaseTarget&&phaseCorrection===0&&now-next>8*60/bpm){next+=Math.floor((now-next-.025)/(4*60/bpm))*4*60/bpm;}else advanceStep();}}while(next<now+.075){const t=Math.max(next,now+.004),p=patterns[$('style').value]||patterns.rock,soft=p.level;if(p.k.includes(step))kick(t,soft*(step===0?1:.76));if(p.s.includes(step))hit(t,soft*.72,true);else if(p.ghost?.includes(step))hit(t,soft*.19,true);if(p.h.includes(step))hit(t,soft*(step%4===0?.32:.20),false,p.open?.includes(step));if(step%4===0){queue.push({t,i:step/4});lastBeat=t;phaseAtBeat=phaseApplied;}advanceStep();}}
function stopDrums(){clearJamCapture();autoPending=false;playing=false;micHandoffUntil=0;clearInterval(timer);queue=[];lastBeat=null;phaseCorrection=0;if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.008);}$('play').textContent='Play drums';document.querySelectorAll('#beats i').forEach(x=>x.classList.remove('on'));if(!listening){session('playback');status('Ready to jam');}release();}
function startDrums(auto=false,grid=null){
 if(playing||document.hidden||!ctx||ctx.state!=='running')return false;
 autoPending=false;playing=true;step=0;learnedBpm=bpm;liveAt=ctx.currentTime;
 const start=ctx.currentTime+.05;phaseApplied=phaseTarget;phaseAtBeat=phaseTarget;const aligned=listening&&$('follow').checked&&ctx.currentTime-lastEstimate<2?tracker.nextBeat(start-phaseTarget):null;next=aligned===null?start+Math.max(0,phaseTarget):Math.max(start,aligned+phaseTarget);
 if(grid){
   const entry=JamGrid.entry(grid,grid.origin,start,phaseTarget,patterns[$('style').value]);
   next=entry.time;
   step=entry.step;
 }
 clearJamCapture();
 master.gain.setTargetAtTime(gain(),ctx.currentTime,.008);timer=setInterval(schedule,20);schedule();$('play').textContent='Stop drums';
 status(auto?'Drums joined · '+Math.round(bpm)+' BPM': 'Drums playing');
 hint((auto?patterns[$('style').value].name+' · ':'')+(auto&&!grid&&lastHybrid?.harmonic?'Chord-aware tempo · ':'')+'Microphone switches off after 25 seconds. Adjust beat phase if needed.');
 awake();animate();return true;
}
$('play').onclick=async()=>{if(playing){stopDrums();return;}$('play').disabled=true;try{if(!listening)session('playback');await audio();startDrums();}catch(e){hint(e.message);stopDrums();}finally{$('play').disabled=false;}};
function armMicLimit(){clearTimeout(micTimer);micDeadline=performance.now()+MIC_SECONDS*1000;micTimer=setTimeout(()=>{if(listening)finishListening();},MIC_SECONDS*1000);}
function finishListening(){if(!listening)return;stopMic(true);}
function beginLearn(){learnAt=null;learnDefault=bpm;learnedBpm=null;autoPending=true;reset();beginJamCapture();status('Listening for guitar');armMicLimit();hint('Play naturally. Drums join in about 12 seconds; microphone turns off after 25 seconds.');}
function showSuggestion(){const g=rhythm.suggest(bpm,tracker.phase,learnAt??-Infinity);if(!g)return;suggested=g.id;$('suggestion').textContent='Suggested: '+patterns[g.id].name+' — '+g.reason+((lastHybrid?.ambiguous)?' (tempo uncertain)':'');$('useSuggestion').disabled=false;}
function maybeJoin(now){
 if(!autoPending||playing)return;
 if(modelGrid && now-modelGrid.origin<=14 && $('follow').checked && $('subdivision').value==='auto' && now-modelGrid.origin>=12){
   const grid=modelGrid;
   tempo(grid.bpm);
   tracker.bpm=grid.bpm;tracker.period=grid.period;tracker.phase=grid.origin+grid.phase;
   lastEstimate=now;
   suggested=grid.groove;
   $('style').value=suggested;
   $('style').onchange();
   $('suggestion').textContent='Automatically selected: '+patterns[suggested].name;
   $('useSuggestion').disabled=false;
   startDrums(true,grid);
   return;
 }
 if(learnAt===null)return;
 const elapsed=now-learnAt;
 if(elapsed<12){status('Learning rhythm · '+Math.ceil(12-elapsed)+' s');return;}
 const reliable=$('follow').checked&&tracker.confidence>=.55&&now-lastEstimate<3&&($('subdivision').value==='auto'?rhythm.attacks.filter(a=>a[0]>=learnAt).length>=5:tracker.onsets.length>=5);
 if(!reliable&&elapsed<14)return;
 if(jamCapture && $('follow').checked && $('subdivision').value==='auto' && elapsed<13)return;
 if(reliable){showSuggestion();if(suggested&&patterns[suggested]){$('style').value=suggested;$('style').onchange();$('suggestion').textContent='Automatically selected: '+patterns[suggested].name;$('useSuggestion').disabled=false;}}else if($('follow').checked){tempo(learnDefault);reset();}
 if(startDrums(true)&&!reliable&&$('follow').checked){status('Drums joined · preset '+Math.round(bpm)+' BPM');hint('Could not confidently detect tempo. Use Tap tempo or Relearn.');}
}
function stopMic(expired=false){clearJamCapture();clearTimeout(micTimer);micTimer=0;micDeadline=0;autoPending=false;learnAt=null;listening=false;const oldStream=stream,oldSource=source;stream=source=analyser=harmonicAnalyser=null;if(playing){micHandoffUntil=performance.now()+5000;lastResumeAttempt=-Infinity;}else micHandoffUntil=0;oldSource?.disconnect();oldStream?.getTracks().forEach(t=>t.stop());/* Keep the current iOS audio session through the jam. */if(!playing)session('playback');$('inputmode').disabled=false;$('level').value=0;$('start').textContent='Start jam';phaseCorrection=0;if(playing){status('Drums playing · mic off');hint('Microphone off. '+patterns[$('style').value].name+' · '+Math.round(bpm)+' BPM. Relearn to listen again.');recoverAudio();}else{reset();status(expired===true?'Listening ended · mic off':'Ready to jam');if(expired===true)hint('25-second listening limit reached. Tap Start jam to try again.');}release();}
async function startMic(){if(listening||$('start').disabled)return;micHandoffUntil=0;$('start').disabled=true;try{session('play-and-record');await audio();if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone requires HTTPS or localhost.');const speaker=$('inputmode').value==='speaker';stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:speaker,noiseSuppression:false,autoGainControl:false,channelCount:1}});session('play-and-record');$('inputmode').disabled=true;if(document.hidden){stopMic();return;}await audio();source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=0;source.connect(analyser);harmonicAnalyser=ctx.createAnalyser();harmonicAnalyser.fftSize=8192;harmonicAnalyser.smoothingTimeConstant=0;harmonicAnalyser.spectrum=new Float32Array(harmonicAnalyser.frequencyBinCount);source.connect(harmonicAnalyser);analyser.wave=new Float32Array(analyser.fftSize);analyser.freq=new Float32Array(analyser.frequencyBinCount);if(playing)stopDrums();listening=true;$('follow').checked=true;beginLearn();stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{if(listening&&stream?.getAudioTracks().includes(t))stopMic();}));$('start').textContent='Stop listening';status('Listening for guitar');awake();animate();}catch(e){stopMic();hint('Microphone unavailable: '+e.message);}finally{$('start').disabled=false;}};
$('start').onclick=()=>{if(listening)stopMic();else startMic(false);};

function detect(){
 if(!analyser||ctx.state!=='running')return;
 const a=analyser,now=ctx.currentTime;a.getFloatTimeDomainData(a.wave);a.getFloatFrequencyData(a.freq);
 let ss=0;for(const x of a.wave)ss+=x*x;const rms=Math.sqrt(ss/a.wave.length);
 $('level').value=clamp((20*Math.log10(Math.max(rms,1e-6))+65)/60,0,1);
 const lo=Math.max(1,Math.ceil(100*a.fftSize/ctx.sampleRate)),hi=Math.min(a.freq.length-1,Math.floor(4500*a.fftSize/ctx.sampleRate));
 let flux=0;const spec=new Float32Array(hi-lo+1);
 for(let i=lo;i<=hi;i++){const x=Number.isFinite(a.freq[i])?Math.max(0,(a.freq[i]+78)/78):0;spec[i-lo]=x;if(prev)flux+=Math.max(0,x-prev[i-lo]);}
 const novelty=flux/spec.length+.6*Math.max(0,Math.log1p(rms*50)-Math.log1p(rms0*50));
 const sens=Number($('sensitivity').value)/100,threshold=Math.max(.009+(1-sens)*.025,base+(3.6-2.1*sens)*Math.max(.004,dev));
 floor=.995*floor+.005*Math.min(rms,floor*2+.001);
 const tracking=!playing||($('adapt').checked&&$('inputmode').value==='headphones');if(tracking){rhythm.frame(now,novelty);if(harmonicAnalyser&&$('harmonicAssist').checked&&$('subdivision').value==='auto'&&now-rhythm.lastHarmony>=.095){harmonicAnalyser.getFloatFrequencyData(harmonicAnalyser.spectrum);rhythm.spectrum(now,harmonicAnalyser.spectrum,ctx.sampleRate,harmonicAnalyser.fftSize);}}
 // Pick local peaks rather than counting every frame of a strum; timestamp the peak.
 if(frames>12&&prevNovelty>prevThreshold&&prevNovelty>=olderNovelty&&prevNovelty>novelty&&prevRms>Math.max(.0018,floor*1.7)&&prevTime-lastAttack>Math.max(.11,tracker.period*.16)){
  lastAttack=prevTime;if(tracking)rhythm.attack(prevTime,prevNovelty);
  if(autoPending&&learnAt===null&&prevRms>Math.max(.02*(1.55-sens),floor*3)){warmAttacks=warmAttacks.filter(t=>prevTime-t<=2.8);warmAttacks.push(prevTime);if(warmAttacks.length>=3)learnAt=warmAttacks[0];}
  if($('follow').checked&&tracking&&$('subdivision').value!=='auto'&&learnAt!==null){
   const r=tracker.add(prevTime);
   if(r){lastEstimate=now;if(playing){const dt=clamp(now-liveAt,0,1),target=clamp(r.bpm,learnedBpm*.85,learnedBpm*1.15);tempo(bpm+clamp(target-bpm,-dt,dt));liveAt=now;}else{tempo(r.bpm);if(!autoPending)status(r.confidence>.7?'Following rhythm':'Acquiring tempo');hint('Rhythmic consistency '+Math.round(r.confidence*100)+'% · '+tracker.onsets.length+' recent onsets');}
    if(playing&&lastBeat!==null){const period=60/bpm,err=r.phase-(lastBeat-phaseAtBeat)-Math.round((r.phase-(lastBeat-phaseAtBeat))/period)*period;phaseCorrection=clamp(err*.22,-.025,.025);}
   }
  }
 }
 if(tracking&&$('follow').checked&&$('subdivision').value==='auto'&&learnAt!==null){const r=rhythm.estimate(now,learnDefault,learnAt,$('harmonicAssist').checked);if(r&&r!==lastHybrid){lastHybrid=r;lastEstimate=now;tracker.confidence=r.confidence;tracker.phase=r.phase;if(playing){const dt=clamp(now-liveAt,0,1),target=clamp(r.bpm,learnedBpm*.85,learnedBpm*1.15);tempo(bpm+clamp(target-bpm,-dt,dt));liveAt=now;if(lastBeat!==null){const p=60/bpm,err=r.phase-(lastBeat-phaseAtBeat)-Math.round((r.phase-(lastBeat-phaseAtBeat))/p)*p;phaseCorrection=clamp(err*.12,-.018,.018);}}else{tempo(r.bpm);hint((r.harmonic?'Chord-aware tempo ':'Tempo candidate ')+Math.round(r.bpm)+' BPM'+(r.ambiguous?' · alternative '+Math.round(r.alternative)+' BPM':'')+ (r.harmonic?' · '+r.harmonic.changes+' repeated chord changes':' · rhythm score '+Math.round(r.confidence*100)+'%'));}tracker.bpm=bpm;tracker.period=60/bpm;}}
 base=.95*base+.05*Math.min(novelty,threshold);dev=.95*dev+.05*Math.min(Math.abs(novelty-base),threshold);rms0=rms;prev=spec;frames++;
 olderNovelty=prevNovelty;prevNovelty=novelty;prevThreshold=threshold;prevRms=rms;prevTime=now;
 if(!playing&&!autoPending&&$('follow').checked&&now-lastAttack>3&&lastEstimate>-Infinity){reset();status('Waiting for guitar');hint('Holding last tempo. Resume playing to reacquire.');}
}
function animate(){if(raf)return;const loop=()=>{raf=0;if(listening){if(micDeadline&&performance.now()>=micDeadline)finishListening();else{detect();maybeJoin(ctx.currentTime);}}if(playing)while(queue.length&&queue[0].t<=ctx.currentTime){const b=queue.shift();document.querySelectorAll('#beats i').forEach((x,i)=>x.classList.toggle('on',i===b.i));}if(listening||playing)raf=requestAnimationFrame(loop);};raf=requestAnimationFrame(loop);}
$('subdivision').onchange=()=>{if(listening&&!playing){beginLearn();}else{reset();status(playing?'Tempo held; Relearn to apply rhythm mode':'Ready to jam');}};$('half').onclick=()=>{manual(bpm/2);status('Half tempo · '+Math.round(bpm)+' BPM');};$('double').onclick=()=>{manual(bpm*2);status('Double tempo · '+Math.round(bpm)+' BPM');};$('lock').onclick=()=>{if($('follow').checked){$('follow').checked=false;clearJamCapture();phaseCorrection=0;status('Tempo locked');hint('Drums hold the learned tempo. Re-enable Auto follow to track again.');}else{$('follow').checked=true;reset();status('Finding tempo');}};$('tempo').oninput=e=>manual(+e.target.value);$('follow').onchange=()=>{clearJamCapture();reset();status($('follow').checked?(playing?'Tempo held; Relearn to estimate again':'Finding tempo'):'Manual tempo');};$('reset').onclick=()=>{if(playing)stopDrums();taps=[];$('follow').checked=true;if(listening)beginLearn();else{reset();$('start').click();}};$('tap').onclick=()=>{const t=performance.now()/1000;if(taps.length&&t-taps.at(-1)>2)taps=[];taps.push(t);taps=taps.slice(-6);if(taps.length>1)manual(60*(taps.length-1)/(t-taps[0]));};$('volume').oninput=()=>{if(playing)master.gain.setTargetAtTime(gain(),ctx.currentTime,.03);};for(const [id,p] of Object.entries(patterns)){const o=document.createElement('option');o.value=id;o.textContent=p.name;$('style').append(o);}$('style').value='rock';$('style').onchange=()=>{$('swing').value=patterns[$('style').value].swing;};$('useSuggestion').onclick=()=>{if(suggested&&patterns[suggested]){$('style').value=suggested;$('style').onchange();}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopDrums();if(listening)stopMic();}});window.addEventListener('pagehide',()=>{stopDrums();if(listening)stopMic();});
// Release management: never interrupt an active jam automatically.

$('phase').oninput=e=>setPhase(e.target.value);$('phaseReset').onclick=()=>setPhase(0);setPhase(0);
const APP_VERSION='0.4.15';
let registration=null,checking=false,availableVersion=null;
function updateNotice(v){availableVersion=v;$('cache').textContent='Update available'+(v?' · v'+v:'')+' — reload when ready';$('applyUpdate').hidden=false;}
async function checkUpdate(manual=false){
 if(checking)return;
 checking=true;$('checkUpdate').disabled=true;
 if(manual)$('cache').textContent='Checking for updates…';
 try{
  if(registration)await registration.update().catch(()=>{});
  const r=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
  if(!r.ok)throw Error('Version check unavailable');
  const data=await r.json();
  if(typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version))throw Error('Invalid release metadata');
  if(data.version!==APP_VERSION){updateNotice(data.version);}
  else if(!availableVersion){$('cache').textContent='Up to date · v'+APP_VERSION;}
 }catch{
  if(!availableVersion)$('cache').textContent='Cannot check online · using v'+APP_VERSION;
 }finally{checking=false;$('checkUpdate').disabled=false;}
}
$('checkUpdate').onclick=()=>checkUpdate(true);
$('applyUpdate').onclick=()=>{
 if((playing||listening)&&!window.confirm('Reloading stops your current jam. Continue?'))return;
 const target=new URL(location.href);target.searchParams.set('update',Date.now());location.replace(target.href);
};
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  registration=reg;
  navigator.serviceWorker.ready.then(()=>{if(!availableVersion&&!checking)$('cache').textContent='Offline assets cached · v'+APP_VERSION;});
  reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='installed')checkUpdate();});});
  checkUpdate();
 }).catch(()=>{$('cache').textContent='Offline cache unavailable';checkUpdate();});
 navigator.serviceWorker.addEventListener('controllerchange',()=>checkUpdate());
}else{checkUpdate();}
window.addEventListener('online',()=>checkUpdate());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate();});
setInterval(()=>{if(!document.hidden&&!playing&&!listening)checkUpdate();},60000);

