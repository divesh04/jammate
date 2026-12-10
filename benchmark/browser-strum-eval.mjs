import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {BasicPitchStrums,SAMPLE_RATE} from './basic-pitch-strums.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const req=createRequire(path.resolve(here,'strum-deps/package.json'));
const tf=req('@tensorflow/tfjs'), bp=req('@spotify/basic-pitch');
const wasm=req('@tensorflow/tfjs-backend-wasm');
const localRequire=createRequire(import.meta.url);
process.env.JAMMATE_REPLAY_ROOT=path.join(here,'strum-production');
const {RhythmModel}=localRequire('./strum-production/rhythm.js');
const {replay}=localRequire('./replay.cjs');
const args=process.argv.slice(2);
const dir=path.resolve(args[0]||path.join(here,'../../browser-pilot'));
const out=path.resolve(args[1]||path.join(here,'../../browser-strum-results'));
const backend=args.includes('--cpu')?'cpu':'wasm';
fs.mkdirSync(out,{recursive:true});

function match(ref,pred,tolerance=.07){let i=0,j=0,tp=0;while(i<ref.length&&j<pred.length){const d=pred[j]-ref[i];if(Math.abs(d)<=tolerance){tp++;i++;j++;}else if(d<0)j++;else i++;}return{tp,fp:pred.length-tp,fn:ref.length-tp};}
function eventEstimate(strums,seconds){
  const model=new RhythmModel();
  const max=Math.max(...strums.map(s=>s.strength),.001);
  for(const s of strums)model.attack(s.time,Math.max(.02,s.strength/max));
  // Event-train replacement experiment: retain the app's estimator unchanged.
  for(let i=0;i<=Math.floor(seconds*60);i++){
    const t=i/60;let value=0;
    for(const s of strums){const z=(t-s.time)/.025;if(Math.abs(z)<4)value+=Math.max(.02,s.strength/max)*Math.exp(-.5*z*z);}
    model.frame(t,value);
  }
  const estimate=model.estimate(seconds,100,0,false);
  return estimate?{...estimate,suggestion:model.suggest(estimate.bpm,estimate.phase,0)}:null;
}
function beatEstimate(clip,events){
  const b=events.beats,ds=b.slice(1).map((t,i)=>t-b[i]).sort((a,b)=>a-b);if(b.length<5)return null;
  const p=ds[Math.floor(ds.length/2)],good=ds.filter(d=>Math.abs(d-p)<=.2*p);return good.length>=3?60/(good.reduce((a,b)=>a+b,0)/good.length):null;
}
async function main(){
  const modelDir=path.resolve(here,'strum-model');
  const server=http.createServer((req,res)=>{const name=req.url.slice(1);if(!['model.json','group1-shard1of1.bin'].includes(name)){res.writeHead(404).end();return;}res.end(fs.readFileSync(path.join(modelDir,name)));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let model,extractor;
  try{
    if(backend==='wasm'){
      wasm.setWasmPaths(path.join(path.dirname(req.resolve('@tensorflow/tfjs-backend-wasm/package.json')),'dist/'));
      wasm.setThreadsCount(1);
      // Emscripten in TFJS 3 predates Node's built-in fetch; use its fs loader.
      const saved=globalThis.fetch;globalThis.fetch=undefined;
      try{await tf.setBackend('wasm');await tf.ready();}finally{globalThis.fetch=saved;}
    }else{await tf.setBackend('cpu');await tf.ready();}
    model=await tf.loadGraphModel(`http://127.0.0.1:${server.address().port}/model.json`);
    extractor=new BasicPitchStrums({tf,model,...bp});
    const sine=Float32Array.from({length:Math.round(3.83*SAMPLE_RATE)},(_,i)=>.15*Math.sin(2*Math.PI*110*i/SAMPLE_RATE)*Math.exp(-8*((i/SAMPLE_RATE)%.5)));
    const custom=await extractor.extract(sine,{includeFrames:true});
    const stable=tf.memory().numTensors;let upstreamFrames=[],upstreamOnsets=[],upstreamLeaked;
    let parity;
    const goldenFile=path.resolve(here,'../../browser-strum-cpu-results/golden-synthetic.json');
    if(backend==='cpu'){
      tf.engine().startScope('upstream-parity-test');
      try{
        const original=new bp.BasicPitch(Promise.resolve(model));
        await original.evaluateModel(sine,(f,o)=>{upstreamFrames.push(...f);upstreamOnsets.push(...o);},()=>{});
        upstreamLeaked=tf.memory().numTensors-stable;
        assert.deepEqual(custom.frames,upstreamFrames);assert.deepEqual(custom.onsets,upstreamOnsets);
      }finally{tf.engine().endScope();}
      fs.mkdirSync(path.dirname(goldenFile),{recursive:true});fs.writeFileSync(goldenFile,JSON.stringify({frames:upstreamFrames,onsets:upstreamOnsets}));
      parity={upstreamFramesMatchExactly:true};
    }else{
      const golden=JSON.parse(fs.readFileSync(goldenFile));let delta=0;
      for(const key of ['frames','onsets']){assert.equal(custom[key].length,golden[key].length);for(let i=0;i<custom[key].length;i++)for(let j=0;j<custom[key][i].length;j++)delta=Math.max(delta,Math.abs(custom[key][i][j]-golden[key][i][j]));}
      assert.ok(delta<2e-4,'WASM/CPU numerical mismatch: '+delta);parity={matchesUpstreamCpuWithinTolerance:true,maxAbsoluteDifference:delta};
    }
    assert.equal(tf.memory().numTensors,stable);
    for(let i=0;i<3;i++){await extractor.extract(sine);assert.equal(tf.memory().numTensors,stable);}
    const controller=new AbortController();
    await assert.rejects(extractor.extract(sine,{signal:controller.signal,onProgress:()=>controller.abort()}),{name:'AbortError'});
    assert.equal(tf.memory().numTensors,stable);
    await assert.rejects(extractor.extract(new Float32Array([NaN])),/finite/);
    const checks={backend:tf.getBackend(),...parity,upstreamTemporaryTensorsRetained:upstreamLeaked,repeatedAnalysisAndCancellationLeak:0};
    console.log('CHECKS',JSON.stringify(checks));
    fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(checks,null,2));
    if(args.includes('--smoke')||!fs.existsSync(path.join(dir,'index.json'))){console.log('Smoke checks completed.');return;}
    const index=JSON.parse(fs.readFileSync(path.join(dir,'index.json')));
    const previous=JSON.parse(fs.readFileSync(path.join(here,'../../results/groove-final/inputs.json')));
    const beatEvents=JSON.parse(fs.readFileSync(path.join(here,'../../results/beatthis/events.json')));
    const rows=[];
    for(const clip of index.clips){
      const buffer=fs.readFileSync(path.join(dir,clip.track+'.f32'));
      const samples=new Float32Array(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
      const before=tf.memory().numTensors,t=performance.now();
      const result=await extractor.extract(samples),seconds=(performance.now()-t)/1000;
      assert.equal(tf.memory().numTensors,before,'Tensor leak on '+clip.track);
      const old=previous.clips.find(x=>x.track===clip.track);
      const replayInput=JSON.parse(fs.readFileSync(path.join(dir,clip.track+'-replay.json')));
      const original=JSON.parse(replay(replayInput));
      const neuralEstimate=eventEstimate(result.strums,clip.seconds);
      const beatThisBpm=beatEstimate(clip,beatEvents[clip.track]);
      const grooveModel=new RhythmModel();result.strums.forEach(s=>grooveModel.attack(s.time,s.strength));
      const beatPhase=beatEvents[clip.track].beats[0];
      const knownGridSuggestion=beatThisBpm&&Number.isFinite(beatPhase)?grooveModel.suggest(beatThisBpm,beatPhase,0):null;
      rows.push({track:clip.track,mode:clip.mode,style:clip.style,referenceBpm:clip.bpm,inferenceSeconds:seconds,
        onsetScore:match(clip.onsets,result.strums.map(s=>s.time)),pythonOnsetScore:old.onset_score.basic_pitch,
        spectralOnsetScore:old.onset_score.spectral,browserVersusPython:match(old.onsets,result.strums.map(s=>s.time),.03),
        productionReplay:original,neuralEventEstimate:neuralEstimate,beatThisBpm,knownGridSuggestion,strums:result.strums});
      console.log('CLIP',rows.length,clip.track,JSON.stringify({seconds:seconds.toFixed(3),strums:result.strums.length,reference:clip.bpm,production:original.joined?.bpm,neural:neuralEstimate?.bpm}));
    }
    const f1=rs=>{const tp=rs.reduce((s,r)=>s+r.tp,0),fp=rs.reduce((s,r)=>s+r.fp,0),fn=rs.reduce((s,r)=>s+r.fn,0);return{tp,fp,fn,f1:2*tp/(2*tp+fp+fn)};};
    const median=x=>x.sort((a,b)=>a-b)[Math.floor(x.length/2)];
    const methods={production:r=>r.productionReplay.joined?.bpm,neuralEvents:r=>r.neuralEventEstimate?.bpm,beatThis:r=>r.beatThisBpm};
    const timing=Object.fromEntries(Object.entries(methods).map(([name,get])=>[name,{estimated:rows.filter(r=>get(r)!=null).length,within1:rows.filter(r=>get(r)!=null&&Math.abs(get(r)-r.referenceBpm)<=1).length,total:rows.length}]));
    const summary={backend:tf.getBackend(),n:rows.length,browserOnsets:f1(rows.map(r=>r.onsetScore)),browserVersusPython:f1(rows.map(r=>r.browserVersusPython)),medianInferenceSeconds:median(rows.map(r=>r.inferenceSeconds)),timing,checks,
      limitation:'Public GuitarSet pilot with training overlap. Production uses causal join within the clipped input; neural event estimator uses fixed 14-second prefix. No personal audio or iPhone Safari validation.'};
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({summary,rows},null,2));fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
    console.log('SUMMARY',JSON.stringify(summary));
  }finally{if(extractor)extractor.dispose();else if(model)model.dispose();await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
