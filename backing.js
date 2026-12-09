/* Original pitched backing arrangements, no automatic chord recognition. */
(function(root){
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const keys=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const styles={auto:'Adaptive',pad:'Ambient pad',keys:'Soft electric piano',arp:'Gentle arpeggio',pulse:'Synth pulse',drums:'Drums only'};
const progressions={
 drone:{name:'Tonic / fifth (open harmony)',chords:[[0,[0,7]]]},
 pop:{name:'I – V – vi – IV (major)',chords:[[0,[0,4,7]],[7,[0,4,7]],[9,[0,3,7]],[5,[0,4,7]]]},
 major:{name:'I – IV – V – I (major)',chords:[[0,[0,4,7]],[5,[0,4,7]],[7,[0,4,7]],[0,[0,4,7]]]},
 minor:{name:'i – VI – III – VII (minor)',chords:[[0,[0,3,7]],[8,[0,4,7]],[3,[0,4,7]],[10,[0,4,7]]]},
 minor2:{name:'i – iv – VII – i (minor)',chords:[[0,[0,3,7]],[5,[0,3,7]],[10,[0,4,7]],[0,[0,3,7]]]},
 jazz:{name:'ii – V – I – I (major)',chords:[[2,[0,3,7,10]],[7,[0,4,7,10]],[0,[0,4,7,11]],[0,[0,4,7,11]]]}
};
function choose(groove,bpm,features={}){
 const density=Number.isFinite(features?.density)?features.density:1.5;
 if(density>2.6||bpm<75)return {style:'pad',reason:'Leave room for the guitar'};
 if(['house','disco','hiphop'].includes(groove))return {style:'pulse',reason:'Steady electronic pulse'};
 if(['ballad','country','blues','shuffle'].includes(groove))return {style:'arp',reason:'Gentle chord-tone motion'};
 return {style:'keys',reason:'Light rhythmic keyboard accompaniment'};
}
function chord(key,progression,bar,barsPerChord=1){
 const k=keys.indexOf(key),p=progressions[progression];if(k<0||!p)return null;
 const [offset,intervals]=p.chords[Math.floor(Math.max(0,bar)/(barsPerChord===2?2:1))%p.chords.length];
 const root=(k+offset)%12,pcs=intervals.map(i=>(root+i)%12);
 // Compact mid-register voicings; omit a competing low bass line.
 const notes=pcs.map(pc=>60+(pc+12)%12).sort((a,b)=>a-b);
 const suffix=intervals.length===2?'5':intervals[1]===3?(intervals.length===4?'m7':'m'):intervals.length===4?(intervals[3]===11?'maj7':'7'):'';
 return {name:keys[root]+suffix,notes,root};
}
function events(style,bar,step,intensity=.5,key='',progression='drone',barsPerChord=1){
 if(style==='drums'||!styles[style])return [];
 const c=chord(key,progression,bar,barsPerChord),v=clamp(Number(intensity)||0,0,1);if(!c||!v)return [];
 const out=[],add=(notes,beats,gain,voice)=>out.push({notes,beats,gain:gain*v,voice});
 const n=c.notes;
 if(style==='pad'&&step===0)add(n,3.85,.19,'pad');
 if(style==='keys'&&(step===0||step===8))add(n,step===0?1.7:1.2,step===0?.27:.20,'keys');
 if(style==='arp'&&step%2===0){const seq=[0,1,2,1,0,1,2,1];add([n[seq[step/2]%n.length]],.43,.30,'keys');}
 if(style==='pulse'&&step%4===2)add(n,.40,.22,'pulse');
 return out;
}
const api={styles,keys,progressions,choose,chord,events};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BackingArrangement=api;
})(typeof globalThis!=='undefined'?globalThis:this);
