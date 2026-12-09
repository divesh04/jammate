/* Original pitched backing arrangements, no automatic chord recognition. */
(function(root){
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const keys=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const styles={auto:'Adaptive',pad:'Ambient pad',keys:'Electric piano',arp:'Concert harp',vibes:'Vibraphone',pizz:'Pizzicato strings',pulse:'Synth pulse',drums:'Drums only'};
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
 const notes=pcs.map(pc=>60+(pc+6)%12-6).sort((a,b)=>a-b);
 const suffix=intervals.length===2?'5':intervals[1]===3?(intervals.length===4?'m7':'m'):intervals.length===4?(intervals[3]===11?'maj7':'7'):'';
 return {name:keys[root]+suffix,notes,root};
}
function transition(previous,next){return {keep:next.filter(n=>previous.includes(n)),enter:next.filter(n=>!previous.includes(n)),leave:previous.filter(n=>!next.includes(n))};}
function events(style,bar,step,intensity=.5,key='',progression='drone',barsPerChord=1){
 if(style==='drums'||style==='pad'||!styles[style])return [];
 const c=chord(key,progression,bar,barsPerChord),v=clamp(Number(intensity)||0,0,1);if(!c||!v)return [];
 const phrase=bar%4,n=c.notes,out=[];
 const add=(notes,beats,gain,voice,stagger=0)=>out.push({notes,beats,gain:gain*v,voice,stagger,delay:[.003,.009,.005,.014][phrase]});
 if(style==='keys'){const starts=[[0,6,11],[2,8,13],[0,7,12],[0,5,10]][phrase],i=starts.indexOf(step);if(i>=0)add(i===1?n.slice(1):n,[1.65,1.4,1.35][i],[.30,.22,.25][i],'keys',.017);}
 if(style==='arp'){const starts=[[0,3,6,8,11,14],[1,4,6,10,12,15],[0,2,5,8,11,13],[0,4,7,10,13]][phrase],i=starts.indexOf(step);if(i>=0)add([n[(i+phrase)%n.length]+(i%3===2?12:0)],.92,.32*(i===0?1:.78),'arp');}
 if(style==='vibes'&&[[2,8,13],[0,6,11],[3,9,14],[1,7,12]][phrase].includes(step))add([n[(step+phrase)%n.length]+12],1.5,.29,'vibes');
 if(style==='pizz'&&[[0,5,10,14],[2,7,12],[0,6,9,14],[1,5,11]][phrase].includes(step))add([n[(step+phrase)%n.length]],.75,.28,'pizz');
 if(style==='pulse'&&[[2,6,10,14],[0,6,9,14],[2,7,10,13],[0,5,10,14]][phrase].includes(step))add(n,.62,.19,'pulse',.009);
 return out;
}
const api={styles,keys,progressions,choose,chord,events,transition};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BackingArrangement=api;
})(typeof globalThis!=='undefined'?globalThis:this);
