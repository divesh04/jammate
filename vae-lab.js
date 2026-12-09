'use strict';
const $=id=>document.getElementById(id),status=s=>$('vaeStatus').textContent=s;
const CHECKPOINT='https://storage.googleapis.com/magentadata/js/checkpoints/music_vae/multitrack_chords';
const SOUNDFONT='https://storage.googleapis.com/magentadata/js/soundfonts/sgm_plus';
let model=null,player=null,result=null,sequence=null,busy=false,playing=false,session=0;
function tempo(){return Math.max(35,Math.min(200,Number($('vaeTempo').value)||100));}
function controls(){ $('generateVae').disabled=busy||playing;$('playVae').disabled=busy||playing||!sequence;$('stopVae').disabled=!playing;for(const id of ['vaeKey','vaeProgression','vaeTemperature','vaeDrums','vaeTempo'])$(id).disabled=busy||playing;}
function chordPreview(){const c=VaeCore.chords($('vaeKey').value,$('vaeProgression').value);$('vaeChords').textContent=c.join('  ·  ');return c;}
function invalidate(){result=null;sequence=null;chordPreview();status('Ready to generate a new arrangement.');controls();}
function stop(){session++;playing=false;try{player?.stop();}catch{}controls();if(sequence)status('Ready · playback stopped.');}
for(const k of VaeCore.keys){const o=document.createElement('option');o.value=k;o.textContent=k;$('vaeKey').append(o);}
for(const [id,p] of Object.entries(VaeCore.progressions)){const o=document.createElement('option');o.value=id;o.textContent=p.label;$('vaeProgression').append(o);}
$('vaeKey').value='A';$('vaeProgression').value='minor';$('vaeTempo').value=Math.max(35,Math.min(200,Number(new URLSearchParams(location.search).get('bpm'))||100));
$('vaeKey').onchange=invalidate;$('vaeProgression').onchange=invalidate;
$('vaeTemperature').oninput=()=>{$('vaeTempValue').textContent=$('vaeTemperature').value;};
$('vaeDrums').onchange=()=>{if(result){sequence=null;status('Drum selection changed · prepare samples again using Generate.');controls();}};
$('generateVae').onclick=async()=>{
 if(busy||playing)return;busy=true;sequence=null;controls();
 try{
  if(!window.mm?.MusicVAE||!window.mm?.SoundFontPlayer)throw Error('Magenta library unavailable. Reload online.');
  if(!player)player=new mm.SoundFontPlayer(SOUNDFONT);
  player.resumeContext();
  if(!model){status('Loading pretrained MusicVAE (approximately 27 MB)…');model=new mm.MusicVAE(CHECKPOINT);try{await model.initialize();}catch(e){model.dispose();model=null;throw e;}}
  result=await VaeCore.generate(model,chordPreview(),Number($('vaeTemperature').value),status);
  const next=VaeCore.assemble(result,$('vaeDrums').checked,8,tempo());
  status('Loading instrument recordings for generated notes…');await player.loadSamples(next);
  sequence=next;const programs=new Set(next.notes.filter(n=>!n.isDrum).map(n=>n.program));
  $('vaeDetails').textContent='4 generated bars · repeated 8 times (32 bars) · '+programs.size+' pitched instrument programs · '+next.notes.length+' notes.';
  status('Ready to play. Regenerate for another musical arrangement.');
 }catch(e){status('Generation failed: '+(e?.message||String(e))+' — try again or use desktop Safari/Chrome.');}
 finally{busy=false;controls();}
};
$('playVae').onclick=async()=>{
 if(!sequence||busy||playing)return;const token=++session;playing=true;controls();
 try{player.resumeContext();do{if(token!==session)break;status('Playing · '+tempo()+' BPM · '+chordPreview().join(' / '));await player.start(sequence,tempo());}while(token===session&&$('vaeLoop').checked&&!document.hidden);}
 catch(e){if(token===session)status('Playback failed: '+(e?.message||String(e)));}
 finally{if(token===session){playing=false;controls();}}
};
$('stopVae').onclick=stop;window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop();});
chordPreview();controls();
