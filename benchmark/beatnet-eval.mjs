// Use the published browser-oriented ONNX runtime and BeatNet port in Node.
import {createBeatNet} from './neural-deps/node_modules/@jgorset/beatnet/dist/index.js';
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import readline from 'node:readline';
const model=path.resolve(process.argv[2]);
const server=http.createServer((req,res)=>{if(req.url!=='/model.onnx'){res.writeHead(404).end();return;}res.setHeader('Content-Type','application/octet-stream');res.end(fs.readFileSync(model));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let tracker;try{tracker=await createBeatNet({modelUrl:'http://127.0.0.1:'+server.address().port+'/model.onnx'});}catch(e){server.close();throw e;}
console.log(JSON.stringify({ready:true}));
for await(const line of readline.createInterface({input:process.stdin})){
 try{const {file}=JSON.parse(line),b=fs.readFileSync(file),audio=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));const r=await tracker.analyze(audio);console.log(JSON.stringify({beats:r.beats,downbeats:r.downbeats}));}
 catch(e){console.log(JSON.stringify({error:String(e)}));}
}await tracker.dispose();server.close();
