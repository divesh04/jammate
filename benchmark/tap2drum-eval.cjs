const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const {performance} = require('node:perf_hooks');
const {MusicVAE} = require('./groove-deps/node_modules/@magenta/music/node/music_vae');
const tf = require('./groove-deps/node_modules/@tensorflow/tfjs');
const {Midi} = require('./groove-deps/node_modules/@tonejs/midi');
const {rank} = require('./groove-ranking.cjs');
const CHECKPOINT='https://storage.googleapis.com/magentadata/js/checkpoints/groovae/tap2drum_2bar';

function inputSequence(onsets, grid) {
  const stepSeconds=60/grid.bpm/4, used=new Set(), notes=[];
  for(const onset of onsets) {
    const t=onset-grid.start, step=Math.round(t/stepSeconds);
    if(t<0||t>=grid.seconds||step<0||step>=32||used.has(step)) continue;
    used.add(step); notes.push({pitch:42,velocity:100,isDrum:true,startTime:t,endTime:t+.03,quantizedStartStep:step,quantizedEndStep:step+1});
  }
  return {notes,tempos:[{qpm:grid.bpm}],timeSignatures:[{numerator:4,denominator:4,time:0}],quantizationInfo:{stepsPerQuarter:4},totalQuantizedSteps:32,totalTime:grid.seconds};
}
function saveMidi(file,notes,bpm) {
  const midi=new Midi();midi.header.setTempo(bpm);const t=midi.addTrack();t.channel=9;
  notes.forEach(n=>t.addNote({midi:n.pitch,time:Math.max(0,n.startTime),duration:.06,velocity:Math.max(1,Math.min(127,n.velocity))/127}));
  fs.writeFileSync(file,Buffer.from(midi.toArray()));
}
async function checkpointServer() {
  // Serve the exact hashed response bytes to both Magenta's node-fetch and TFJS.
  const assets=new Map(),provenance={};
  async function download(file) {
    const url=`${CHECKPOINT}/${file}`, response=await fetch(url);
    if(!response.ok)throw Error(`${response.status} ${url}`);
    const bytes=Buffer.from(await response.arrayBuffer());assets.set('/'+file,bytes);
    provenance[url]={bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
    return bytes;
  }
  await download('config.json');
  const manifest=JSON.parse(await download('weights_manifest.json'));
  for(const file of new Set(manifest.flatMap(group=>group.paths)))await download(file);
  const server=http.createServer((req,res)=>{const b=assets.get(req.url);res.statusCode=b?200:404;res.end(b||'Not found');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {url:`http://127.0.0.1:${server.address().port}`,provenance,close:()=>new Promise(resolve=>server.close(resolve))};
}
async function main() {
  const out='groove-results', inputs=JSON.parse(fs.readFileSync(path.join(out,'inputs.json')));
  fs.mkdirSync(path.join(out,'midi'),{recursive:true});
  const server=await checkpointServer(),provenance=server.provenance;
  await tf.setBackend('cpu');await tf.ready();
  const model=new MusicVAE(server.url);
  const rows=[];
  try {
    await model.initialize();
    if(model.dataConverter.numSteps!==32||!model.dataConverter.tapify)throw Error('Unexpected checkpoint input format');
    for(const clip of inputs.clips) for(const [gridName,grid] of Object.entries(clip.grids)) {
      const row={track:clip.track,style:clip.style,mode:clip.mode,grid:gridName};
      if(!grid){rows.push({...row,skipped:'no complete two-bar grid'});continue;}
      const seq=inputSequence(clip.onsets,grid);
      if(seq.notes.length<2){rows.push({...row,skipped:'fewer than two taps'});continue;}
      const before=tf.memory().numTensors, started=performance.now();
      const z=await model.encode([seq]);let result;
      try { [result]=await model.decode(z,0,undefined,4,grid.bpm); } finally {z.dispose();}
      const inferenceSeconds=(performance.now()-started)/1000;
      if(tf.memory().numTensors!==before)throw Error('Tensor leak');
      const notes=result.notes.map(n=>({pitch:n.pitch,startTime:n.startTime,endTime:n.endTime,velocity:n.velocity}));
      if(notes.some(n=>![n.pitch,n.startTime,n.velocity].every(Number.isFinite)))throw Error('Invalid generated pattern');
      if(!notes.length){rows.push({...row,bpm:grid.bpm,start:grid.start,taps:seq.notes.length,inferenceSeconds,failed:'empty generated pattern'});console.log('EMPTY_PATTERN',clip.track,gridName);continue;}
      const ranking=rank(notes,grid.bpm);
      const file=`${clip.track}-${gridName}.mid`;
      saveMidi(path.join(out,'midi',file),notes,grid.bpm);
      rows.push({...row,bpm:grid.bpm,start:grid.start,taps:seq.notes.length,hits:notes.length,inferenceSeconds,top3:ranking.slice(0,3),margin:ranking[0].score-ranking[1].score,notes,midi:file});
      console.log('GENERATED',rows.length,clip.track,gridName,ranking[0].id,inferenceSeconds.toFixed(2));
    }
  } finally {model.dispose();await server.close();}
  const median=a=>{a.sort((a,b)=>a-b);return a.length?a[Math.floor(a.length/2)]:null;};
  const good=rows.filter(r=>!r.skipped&&!r.failed), counts={};
  good.forEach(r=>counts[r.top3[0].id]=(counts[r.top3[0].id]||0)+1);
  const pairs=inputs.clips.map(c=>rows.filter(r=>r.track===c.track&&!r.skipped&&!r.failed)).filter(p=>p.length===2);
  const summary={clips:inputs.clips.length,cases:rows.length,generated:good.length,skipped:rows.filter(r=>r.skipped).length,emptyPatterns:rows.filter(r=>r.failed).length,medianInferenceSeconds:median(rows.filter(r=>r.inferenceSeconds!=null).map(r=>r.inferenceSeconds)),medianTaps:median(good.map(r=>r.taps)),medianHits:median(good.map(r=>r.hits)),medianRankingMargin:median(good.map(r=>r.margin)),topPresetCounts:counts,pairedGrids:pairs.length,topPresetAgreement:pairs.length?pairs.filter(p=>p[0].top3[0].id===p[1].top3[0].id).length/pairs.length:null,warning:'Heuristic nearest preset; no paired drum ground truth, so no groove accuracy claim. CPU runtime is not iPhone Safari performance.'};
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({checkpoint:CHECKPOINT,provenance,summary,rows},null,2));
  fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));console.log('GROOVE_SUMMARY',JSON.stringify(summary));
  if(!good.length)throw Error('No nonempty patterns generated');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={inputSequence};
