const assert=require('node:assert/strict'),fs=require('node:fs');
const nodes={};const node=id=>nodes[id]??={value:id==='inputmode'?'speaker':id==='style'?'rock':id==='subdivision'?'auto':id==='swing'?'0':'45',checked:id==='follow',append(){},classList:{remove(){},toggle(){}}};
const doc={getElementById:node,createElement:()=>({}),addEventListener(){},querySelectorAll:()=>[],hidden:false};
const win={addEventListener(){}};const changes=[];const nav={audioSession:{set type(v){changes.push(v);}}};
const code=fs.readFileSync(__dirname+'/app.js','utf8');
const run=new Function('document','window','navigator','setInterval','clearInterval','requestAnimationFrame','BeatTracker','RhythmModel','DrumGrooves','fetch','assert','changes','performance','clearTimeout',code+`
let stopped=0,disconnected=0,resumed=0;ctx={state:'running',currentTime:25,resume(){resumed++;return Promise.resolve();}};master={gain:{cancelScheduledValues(){},setTargetAtTime(){}}};playing=listening=true;next=25.1;step=9;stream={getTracks:()=>[{stop(){stopped++;}}]};source={disconnect(){disconnected++;}};session('play-and-record');const originalNext=next,originalStep=step,originalTempo=bpm;stopMic(true);assert.equal(stopped,1);assert.equal(disconnected,1);assert(!listening&&playing);assert.equal(changes.join(','),'play-and-record');assert.equal(next,originalNext);assert.equal(step,originalStep);assert.equal(bpm,originalTempo);
ctx.state='interrupted';schedule();assert.equal(resumed,1);schedule();assert.equal(resumed,1);ctx.state='running';ctx.currentTime=25.43;schedule();assert.equal(step,12);assert(Math.abs(next-25.55)<1e-8);stopDrums();assert.equal(changes.join(','),'play-and-record,playback');
listening=true;stream={getTracks:()=>[{stop(){stopped++;}}]};tracker.reset=()=>{};rhythm.reset=()=>{};stopMic(true);assert.equal(stopped,2);assert.equal(changes.at(-1),'playback');assert(!playing&&!listening);
ctx={state:'running',currentTime:0};playing=true;next=.05;step=0;
const originalBpm=bpm;setPhase(200);for(let i=0;i<80;i++){ctx.currentTime=i*.05;schedule();}
assert(Math.abs(phaseApplied-.2)<1e-9);assert.equal(bpm,originalBpm);assert.equal($('phaseValue').textContent,'+200 ms');
setPhase(-250);let previous=next;for(let i=80;i<180;i++){ctx.currentTime=i*.05;schedule();assert(next>=previous);previous=next;}
assert(Math.abs(phaseApplied+.25)<1e-9);assert.equal(bpm,originalBpm);
$('phaseReset').onclick();for(let i=180;i<260;i++){ctx.currentTime=i*.05;schedule();}
assert(Math.abs(phaseApplied)<1e-9);assert.equal($('phaseValue').textContent,'0 ms');
setPhase(500);assert.equal(phaseTarget,.25);
for(const interval of [.03,.075,.15]){const d=phaseSlew(interval);assert(Math.abs(d)<=interval*.25+1e-9);}
playing=false;listening=true;ctx.currentTime=15;lastEstimate=15;tracker.nextBeat=t=>Math.ceil(t/.6)*.6;master={gain:{setTargetAtTime(){}}};
setPhase(-100);assert(startDrums(true));assert(Math.abs(phaseApplied+.1)<1e-9);assert(next>=15.05);assert.equal(bpm,originalBpm);
`);
run(doc,win,nav,()=>1,()=>{},()=>1,class{},class{},{rock:{name:'Rock',level:1,k:[],s:[],h:[],swing:0}},async()=>({ok:true,json:async()=>({version:'0.4.12'})}),assert,changes,{now:()=>1000},()=>{});
console.log('Mic cutoff releases capture without route switch; resume throttling, beat phase and existing phase tests passed');
