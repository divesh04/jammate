// Research heuristic: similarity to JamMate patterns, not measured musical quality.
const presets = require('../grooves.js');
function voice(pitch) {
  if ([35,36].includes(pitch)) return 'k';
  if ([37,38,40].includes(pitch)) return 's';
  if ([42,44,46,49,51,52,55,57,59].includes(pitch)) return 'h';
  return null;
}
function eventsForPreset(g, bpm) {
  const events=[];
  for(let bar=0;bar<2;bar++) for(const v of ['k','s','h']) {
    for(const step of g[v]) events.push({v, step:bar*16+step+(step%2 ? g.swing/100:0), velocity:v==='k'?(step===0?1:.76):v==='s'?.72:step%4===0?.32:.20});
    if(v==='s') for(const step of g.ghost||[]) if(!g.s.includes(step)) events.push({v,step:bar*16+step+(step%2?g.swing/100:0),velocity:.19});
  }
  return events;
}
function score(a,b) {
  let total=0, weight=0;
  for(const v of ['k','s','h']) {
    const aa=a.filter(e=>e.v===v), bb=b.filter(e=>e.v===v), used=new Set();
    let matches=0, timing=0;
    for(const e of aa) {
      let best=-1, dist=.5;
      bb.forEach((f,i)=>{const d=Math.abs(e.step-f.step);if(!used.has(i)&&d<dist){best=i;dist=d;}});
      if(best>=0){used.add(best);matches++;timing+=dist;}
    }
    const w=v==='h'?1:2;
    total+=w*(2*matches/Math.max(1,aa.length+bb.length)-.2*timing/Math.max(1,matches));weight+=w;
  }
  return total/weight;
}
function rank(notes,bpm) {
  const stepSeconds=60/bpm/4;
  const events=notes.map(n=>({v:voice(n.pitch),step:n.startTime/stepSeconds,velocity:n.velocity/127})).filter(e=>e.v);
  return Object.entries(presets).map(([id,g])=>({id,name:g.name,score:score(events,eventsForPreset(g,bpm))})).sort((a,b)=>b.score-a.score);
}
module.exports={rank,eventsForPreset,score,voice};
