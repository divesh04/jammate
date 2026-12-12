// Stage matching JS/WASM runtime versions beside the worker on GitHub Pages.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const source=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(process.argv[2] || '_site/jam-models');
const assets=path.join(out,'assets');
await fs.mkdir(assets,{recursive:true});
for (const name of ['client.mjs','listen.mjs','capture.js','resample.mjs','licenses']) {
  await fs.cp(path.join(source,name),path.join(out,name),{recursive:true});
}
await fs.cp(path.join(source,'weights'),assets,{recursive:true});
await build({entryPoints:[path.join(source,'worker.mjs')],outfile:path.join(assets,'worker.js'),platform:'browser',format:'iife',bundle:true,minify:true,legalComments:'linked',target:['safari16.4','chrome110']});
async function runtime(pkg,folder,files) {
  await fs.mkdir(path.join(assets,folder),{recursive:true});
  for(const name of files) await fs.copyFile(path.join(source,'node_modules',pkg,'dist',name),path.join(assets,folder,name));
}
await runtime('onnxruntime-web','ort',['ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']);
await runtime('@tensorflow/tfjs-backend-wasm','tf',['tfjs-backend-wasm.wasm','tfjs-backend-wasm-simd.wasm','tfjs-backend-wasm-threaded-simd.wasm']);
