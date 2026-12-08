'use strict';
/* Session-local recording, diagnostics and explicit sharing. */
(()=>{
let rec=null,recording=false,busy=false,chunks=[],start=0,wall=0,onsets=[],estimates=[],blob=null,url=null,meta=null,limit=0,tick=0,name='',err='';
const msg=s=>$('sampleStatus').textContent=s;
function controls(){const active=busy||!!rec;$('recordSample').disabled=active;$('stopSample').disabled=!recording;$('importSample').disabled=active;for(const id of ['exportAudio','exportTrace','shareSample','clearSample'])$(id).disabled=active||!blob;}
function ext(t){return /mp4|m4a/i.test(t)?'m4a':/wav/i.test(t)?'wav':/mpeg|mp3/i.test(t)?'mp3':/ogg/i.test(t)?'ogg':/aac/i.test(t)?'aac':'webm';}
function unload(){const a=$('samplePreview');a.pause();a.removeAttribute('src');a.load();a.hidden=true;if(url)URL.revokeObjectURL(url);url=null;}
function ready(b,m){unload();blob=b;name='jammate-'+new Date().toISOString().replace(/[:.]/g,'-');meta={version:'0.2.4',mime:b.type,bytes:b.size,...m};url=URL.createObjectURL(b);$('samplePreview').src=url;$('samplePreview').hidden=false;controls();msg('Sample ready · '+Math.round(b.size/1024)+' KB. Save or share before leaving.');}
function audioFile(){return new File([blob],name+'.'+(meta.extension||ext(blob.type)),{type:blob.type||'application/octet-stream'});}
function dataFile(){const bpm=Number($('sampleBpm').value);return new File([JSON.stringify({...meta,label:$('sampleLabel').value.trim(),expectedBpm:bpm>=35&&bpm<=240?bpm:null},null,2)],name+'.json',{type:'application/json'});}
function save(f){const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
window.sampleTrace=(t,n,r)=>{if(recording&&onsets.length<2000)onsets.push([+(t-start).toFixed(4),+n.toFixed(4),+r.toFixed(5)]);};
window.sampleEstimate=(t,r)=>{if(recording&&estimates.length<2000)estimates.push([+(t-start).toFixed(4),+r.bpm.toFixed(2),+r.confidence.toFixed(3)]);};
function stop(){recording=false;clearTimeout(limit);clearInterval(tick);if(rec&&rec.state!=='inactive')rec.stop();controls();}
function jamControls(disabled){for(const id of ['start','play','reset','inputmode','subdivision','follow','tempo','tap','half','lock'])$(id).disabled=disabled;}
$('recordSample').onclick=async()=>{
 if(busy||rec)return;if(!window.MediaRecorder){msg('Recorder unavailable. Import an audio file from Voice Memos.');return;}
 if(blob&&!confirm('Replace the current sample? Save it first if needed.'))return;
 busy=true;controls();jamControls(true);err='';
 try{
  $('samplePreview').pause();if(playing)stopDrums();if(listening)stopMic();jamControls(true);
  session('play-and-record');await audio();
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}});
  if(document.hidden)throw Error('Keep JamMate visible.');
  await audio();source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=0;source.connect(analyser);analyser.wave=new Float32Array(analyser.fftSize);analyser.freq=new Float32Array(analyser.frequencyBinCount);
  reset();$('follow').checked=true;autoPending=false;listening=true;onsets=[];estimates=[];chunks=[];
  const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  rec.onerror=e=>{err=e.error?.message||'Recording failed';stop();};
  rec.onstop=()=>{const duration=(performance.now()-wall)/1000,type=rec.mimeType||chunks[0]?.type||'audio/webm',out=new Blob(chunks,{type});rec=null;recording=false;clearTimeout(limit);clearInterval(tick);stopMic();jamControls(false);busy=false;controls();if(out.size&&!err)ready(out,{origin:'microphone',durationSeconds:+duration.toFixed(2),sampleRate:ctx.sampleRate,inputSensitivity:Number($('sensitivity').value),strummingMode:$('subdivision').value,onsetColumns:['seconds','novelty','rms'],onsets,estimateColumns:['seconds','bpm','confidence'],estimates});else msg(err||'No audio captured.');};
  start=ctx.currentTime;wall=performance.now();rec.start();recording=true;busy=false;controls();awake();animate();
  tick=setInterval(()=>msg('Recording guitar · '+Math.floor((performance.now()-wall)/1000)+' / 45 s'),200);limit=setTimeout(stop,45000);msg('Recording guitar · 0 / 45 s');
 }catch(e){recording=false;rec=null;busy=false;stopMic();jamControls(false);controls();msg('Recording unavailable: '+e.message);}
};
$('stopSample').onclick=stop;
$('importSample').onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>50*1024*1024){msg('Choose a sample under 50 MB.');return;}if(blob&&!confirm('Replace the current sample?'))return;ready(f,{origin:'import',originalName:f.name,extension:f.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'')||ext(f.type)});};
$('exportAudio').onclick=()=>{if(blob)save(audioFile());};$('exportTrace').onclick=()=>{if(blob)save(dataFile());};
$('shareSample').onclick=async()=>{if(!blob)return;const files=[audioFile(),dataFile()];if(navigator.canShare?.({files})){try{await navigator.share({files,title:'JamMate guitar sample'});}catch(e){if(e.name!=='AbortError')msg('Use Save audio and Save data instead.');}}else msg('Use Save audio and Save data to share these files.');};
$('clearSample').onclick=()=>{unload();blob=meta=null;$('importSample').value='';controls();msg('Sample cleared.');};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&recording)stop();});window.addEventListener('pagehide',()=>{if(recording)stop();});controls();
})();
