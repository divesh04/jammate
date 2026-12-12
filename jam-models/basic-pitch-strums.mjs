/*
 * Basic Pitch windowing adapted from Spotify basic-pitch-ts (Apache-2.0).
 * Copyright 2022 Spotify AB. See licenses/BASIC-PITCH-LICENSE.txt.
 * Changes: bounded windows, explicit tensor cleanup, cancellation, strum grouping.
 * Experimental reusable module. Dependencies are injected for worker isolation.
 */
export const SAMPLE_RATE = 22050;
const WINDOW = 43844, HOP = 36164, PAD = 3840, TRIM = 15;

export function groupStrums(notes, samples, sampleRate = SAMPLE_RATE) {
  const groups = [];
  for (const note of notes.filter(n => n.startTimeSeconds >= 0 && n.startTimeSeconds < samples.length/sampleRate).sort((a,b) => a.startTimeSeconds-b.startTimeSeconds)) {
    let last = groups.at(-1);
    if (!last || note.startTimeSeconds-last.time > .05) {
      last = {time:note.startTimeSeconds, pitches:[], confidence:0}; groups.push(last);
    }
    last.pitches.push(note.pitchMidi);
    last.confidence = Math.max(last.confidence, note.amplitude);
  }
  // Neural note confidence is not loudness: derive accent strength from PCM.
  for (const group of groups) {
    const center = Math.round(group.time*sampleRate), radius = Math.round(.015*sampleRate);
    const from = Math.max(0,center-radius), to = Math.min(samples.length,center+radius);
    let power=0;for(let i=from;i<to;i++)power+=samples[i]*samples[i];
    group.strength=Math.sqrt(power/Math.max(1,to-from));
  }
  return groups;
}

export class BasicPitchStrums {
  constructor({tf, model, outputToNotesPoly, noteFramesToTime}) {
    this.tf=tf;this.model=model;this.outputToNotesPoly=outputToNotesPoly;
    this.noteFramesToTime=noteFramesToTime;this.busy=false;this.closed=false;
  }
  async extract(samples,{signal,onProgress=()=>{},includeFrames=false}={}) {
    if(this.closed)throw Error('Extractor is closed');
    if(this.busy)throw Error('Analysis already running');
    if(!(samples instanceof Float32Array)||samples.length<Math.ceil(SAMPLE_RATE/86)||samples.length>SAMPLE_RATE*30||!samples.every(Number.isFinite))throw Error('Expected 12 ms–30 seconds of finite mono 22050 Hz PCM');
    this.busy=true;
    const tf=this.tf, frames=[],onsets=[];
    const target=Math.floor(samples.length*86/SAMPLE_RATE);
    const check=()=>{if(signal?.aborted)throw new DOMException('Analysis cancelled','AbortError');};
    try {
      check();
      for(let w=0;frames.length<target;w++) {
        check();
        const start=w*HOP-PAD, input=new Float32Array(WINDOW);
        const from=Math.max(0,start),to=Math.min(samples.length,start+WINDOW);
        if(to>from)input.set(samples.subarray(from,to),from-start);
        const tensors=tf.tidy(()=>{
          const x=tf.tensor3d(input,[1,WINDOW,1]);
          const raw=this.model.execute(x,['Identity_1','Identity_2']);
          return raw.map(t=>{
            const count=Math.min(t.shape[1]-2*TRIM,target-frames.length);
            if(count<=0)throw Error('Unexpected model output length');
            return t.slice([0,TRIM,0],[1,count,-1]).reshape([count,t.shape[2]]);
          });
        });
        try {
          const [f,o]=await Promise.all(tensors.map(t=>t.array()));
          frames.push(...f);onsets.push(...o);
        } finally {tf.dispose(tensors);}
        check();onProgress(frames.length/target);
        // Yield between windows so a worker can receive cancellation messages.
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      check();
      const notes=this.noteFramesToTime(this.outputToNotesPoly(frames,onsets,.5,.3,4,true,null,null,false));
      const result={notes,strums:groupStrums(notes,samples)};
      if(includeFrames)Object.assign(result,{frames,onsets});
      return result;
    } finally {this.busy=false;}
  }
  dispose() {
    if(this.busy)throw Error('Cancel and await the current analysis before disposal');
    if(!this.closed){this.model.dispose();this.closed=true;}
  }
}
