// Research worker: isolates TensorFlow 3 from the app's existing Magenta runtime.
import * as tf from './strum-deps/node_modules/@tensorflow/tfjs/dist/index.js';
import {setWasmPaths,setThreadsCount} from './strum-deps/node_modules/@tensorflow/tfjs-backend-wasm/dist/index.js';
import {outputToNotesPoly,noteFramesToTime} from './strum-deps/node_modules/@spotify/basic-pitch/esm/toMidi.js';
import {BasicPitchStrums} from './basic-pitch-strums.mjs';

let extractor,initializing,active;
async function initialize(){
  if(extractor)return extractor;
  if(!initializing)initializing=(async()=>{
    setWasmPaths('/wasm/');setThreadsCount(1);await tf.setBackend('wasm');await tf.ready();
    const model=await tf.loadGraphModel('/model/model.json');
    extractor=new BasicPitchStrums({tf,model,outputToNotesPoly,noteFramesToTime});return extractor;
  })();
  try{return await initializing;}catch(e){initializing=null;throw e;}
}
self.onmessage=async({data})=>{
  if(data.type==='cancel'){if(active?.id===data.id)active.controller.abort();return;}
  if(data.type!=='analyze')return;
  if(active){self.postMessage({id:data.id,type:'error',name:'BusyError',message:'Analysis already running'});return;}
  active={id:data.id,controller:new AbortController()};
  const job=active;
  try{
    const engine=await initialize(),before=tf.memory().numTensors,start=performance.now();
    const result=await engine.extract(new Float32Array(data.pcm),{signal:job.controller.signal,onProgress:progress=>self.postMessage({id:data.id,type:'progress',progress})});
    self.postMessage({id:data.id,type:'result',strums:result.strums,seconds:(performance.now()-start)/1000,tensorsBefore:before,tensorsAfter:tf.memory().numTensors,backend:tf.getBackend()});
  }catch(e){self.postMessage({id:data.id,type:'error',name:e.name,message:e.message,tensorsAfter:tf.memory().numTensors});}
  finally{if(active===job)active=null;}
};
