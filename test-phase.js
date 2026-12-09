const assert=require('node:assert/strict'),fs=require('node:fs');
const nodes={};const node=id=>nodes[id]??={value:id==='inputmode'?'speaker':id==='style'?'rock':id==='subdivision'?'auto':id==='swing'?'0':'45',checked:id==='follow',append(){},classList:{remove(){},toggle(){}}};
const doc={getElementById:node,createElement:()=>({}),addEventListener(){},querySelectorAll:()=>[],hidden:false};
const win={addEventListener(){}};const backing=require('./backing');const {SampleBank}=require('./samples');
const code=fs.readFileSync(__dirname+'/app.js','utf8');
const run=new Function('document','window','navigator','setInterval','clearInterval','requestAnimationFrame','BeatTracker','RhythmModel','DrumGrooves','BackingArrangement','SampleBank','fetch','assert',code+`
$('arrangement').value='drums';refreshArrangement();ctx={state:'running',currentTime:0};playing=true;next=.05;step=0;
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
run(doc,win,{},()=>1,()=>{},()=>1,class{},class{},{rock:{name:'Rock',level:1,k:[],s:[],h:[],swing:0}},backing,SampleBank,async()=>({ok:true,json:async()=>({version:'0.4.2'})}),assert);
console.log('Phase slider: advance, delay, reset, slew bound, startup and unchanged tempo passed');
