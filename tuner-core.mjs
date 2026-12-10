export const tunings={standard:{label:"Standard",notes:[40,45,50,55,59,64]},dropD:{label:"Drop D",notes:[38,45,50,55,59,64]},half:{label:"Half step down",notes:[39,44,49,54,58,63]},dadgad:{label:"DADGAD",notes:[38,45,50,55,57,62]},openG:{label:"Open G",notes:[38,43,50,55,59,62]},openD:{label:"Open D",notes:[38,45,50,54,57,62]},chromatic:{label:"Chromatic",notes:[]}};
const names=["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
export const hz=(m,a=440)=>a*2**((m-69)/12);
export const name=m=>names[((m%12)+12)%12]+(Math.floor(m/12)-1);
export function reading(f,mode="standard",selected=-1,a=440){
 if(!Number.isFinite(f)||f<=0)return null;
 const midi=69+12*Math.log2(f/a),notes=tunings[mode]?.notes||[];
 const target=notes.length?(Number.isInteger(selected)&&selected>=0&&selected<notes.length?notes[selected]:notes.reduce((x,y)=>Math.abs(x-midi)<=Math.abs(y-midi)?x:y)):Math.round(midi);
 const cents=100*(midi-target);
 return {target,note:name(target),detected:name(Math.round(midi)),frequency:f,targetHz:hz(target,a),cents,string:notes.indexOf(target),inTune:Math.abs(cents)<=3};
}
export function measure(detector,wave,sampleRate){
 let sum=0,mean=0;for(const x of wave)mean+=x;mean/=wave.length;for(let i=0;i<wave.length;i++){wave[i]-=mean;sum+=wave[i]*wave[i];}
 if(Math.sqrt(sum/wave.length)<.0025)return null;
 const [frequency,clarity]=detector.findPitch(wave,sampleRate);
 return Number.isFinite(frequency)&&frequency>=50&&frequency<=1400&&clarity>=.85?{frequency,clarity}:null;
}
