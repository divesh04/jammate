// Use the published browser-oriented ONNX runtime and BeatNet port in Node.
import {createBeatNet} from './neural-deps/node_modules/@jgorset/beatnet/dist/index.js';
import fs from 'node:fs';import path from 'node:path';import readline from 'node:readline';
const model=path.resolve(process.argv[2]);
const tracker=await createBeatNet({modelUrl:model});
console.log(JSON.stringify({ready:true}));
for await(const line of readline.createInterface({input:process.stdin})){
 try{const {file}=JSON.parse(line),b=fs.readFileSync(file),audio=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));const r=await tracker.analyze(audio);console.log(JSON.stringify({beats:r.beats,downbeats:r.downbeats}));}
 catch(e){console.log(JSON.stringify({error:String(e)}));}
}await tracker.dispose();
