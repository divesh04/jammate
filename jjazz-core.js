(function(root){
const keys=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
function transform(seq,from,to,bpm,drums=true,bars=0){
 const a=keys.indexOf(from),b=keys.indexOf(to);
 if(a<0||b<0)throw Error('Select valid source and target keys');
 const original=Number(seq.tempos?.[0]?.qpm)||120;
 const ratio=original/Math.max(35,Math.min(200,Number(bpm)||100)),shift=((b-a+18)%12)-6;
 const notes=(seq.notes||[]).filter(n=>(drums||!n.isDrum)&&Number.isFinite(n.startTime)&&Number.isFinite(n.endTime)&&n.endTime>n.startTime).map(n=>{
 let pitch=n.pitch;if(!n.isDrum){pitch+=shift;while(pitch<0)pitch+=12;while(pitch>127)pitch-=12;}
 return {...n,pitch,startTime:n.startTime*ratio,endTime:n.endTime*ratio};});
 if(!notes.some(n=>!n.isDrum))throw Error('No pitched notes in MIDI');
 const end=Math.max(...notes.map(n=>n.endTime)),duration=Math.max(end,(Number(seq.totalTime)||0)*ratio,bars*4*60/original*ratio);
 return {notes,totalTime:duration,tempos:(seq.tempos?.length?seq.tempos:[{time:0,qpm:original}]).map(t=>({...t,time:t.time*ratio,qpm:t.qpm/ratio})),timeSignatures:(seq.timeSignatures||[]).map(t=>({...t,time:t.time*ratio}))};
}
function catalogGroups(catalog,genre,progression){const rows=catalog.filter(x=>x.genre&&x.progressionId&&Number.isInteger(x.track));return {genres:[...new Set(rows.map(x=>x.genre))],progressions:[...new Map(rows.filter(x=>x.genre===genre).map(x=>[x.progressionId,x.progression])).entries()],tracks:rows.filter(x=>x.genre===genre&&x.progressionId===progression).sort((a,b)=>a.track-b.track)};}
function transposeChords(chords,from,to){const a=keys.indexOf(from),b=keys.indexOf(to);if(a<0||b<0)return [];return (chords||[]).map(s=>s.replace(/^[A-G](?:#|b)?/,r=>keys[(keys.indexOf(r)+b-a+12)%12]||r));}
const api={keys,transform,catalogGroups,transposeChords};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.JJazzCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
