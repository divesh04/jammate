// Replay production app.js detection and join decisions, not a replacement estimator.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),readline=require('node:readline');
const root=process.env.JAMMATE_REPLAY_ROOT||path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8').split('// Release management:')[0];
const tracker=require(path.join(root,'tracker')),rhythm=require(path.join(root,'rhythm')),grooves=require(path.join(root,'grooves'));
function replay(input,Model=rhythm.RhythmModel){
 const nodes={};const node=id=>nodes[id]??={value:({style:'rock',subdivision:'auto',sensitivity:'55',inputmode:'speaker',swing:'0',volume:'65'}[id]||''),checked:id==='follow',append(){},classList:{remove(){},toggle(){}}};
 const doc={hidden:false,getElementById:node,createElement:()=>({}),querySelectorAll:()=>[],addEventListener(){}};
 const sandbox={document:doc,window:{addEventListener(){}},navigator:{},BeatTracker:tracker.BeatTracker||tracker,RhythmModel:Model,DrumGrooves:grooves,setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame:()=>1,performance:{now:()=>0},input};
 return vm.runInNewContext(app+`
 let joined=null,latest=null;
 ctx={state:'running',currentTime:0,sampleRate:input.rate};
 master={gain:{setTargetAtTime(){},cancelScheduledValues(){}}};
 analyser={fftSize:1024,wave:new Float32Array(1024),freq:new Float32Array(512),getFloatTimeDomainData(a){a.fill(frame.rms);},getFloatFrequencyData(a){a.fill(-Infinity);a.set(frame.db,input.lo);}};
 let frame; listening=true;beginLearn();
 // Intercept sound output only; use the actual production join eligibility and groove selection.
 startDrums=(auto)=>{const start=ctx.currentTime+.05;const aligned=listening&&$('follow').checked&&ctx.currentTime-lastEstimate<2?tracker.nextBeat(start):null;joined={time:ctx.currentTime,firstBeat:aligned??start,bpm,groove:$('style').value,confidence:tracker.confidence,estimate:lastHybrid,learnAt,reliable:!!(lastHybrid&&ctx.currentTime-lastEstimate<3&&tracker.confidence>=.55&&suggested)};playing=true;autoPending=false;return true;};
 for(frame of input.frames){ctx.currentTime=frame.t;detect();maybeJoin(frame.t);if(lastHybrid)latest=lastHybrid;if(joined)break;}
 JSON.stringify({joined,latest,learnAt});
 `,sandbox,{timeout:15000});
}
module.exports={replay};
if(require.main===module&&process.argv.includes('--self-test')){
 const frames=Array.from({length:1500},(_,i)=>{const t=i/60,hit=i%36===0;return {t,rms:hit?.2:.025,db:Array(100).fill(hit?-15:-65)};});
 const r=JSON.parse(replay({rate:44100,lo:3,frames}));if(!r.joined?.reliable||Math.abs(r.joined.bpm-100)>3)throw Error(JSON.stringify(r));console.log('Production replay synthetic 100 BPM passed',r.joined.bpm);
}else if(require.main===module){const rl=readline.createInterface({input:process.stdin});rl.on('line',l=>{try{console.log(replay(JSON.parse(l)));}catch(e){console.log(JSON.stringify({error:e.message}));}});}
