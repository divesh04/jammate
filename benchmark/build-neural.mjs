// Run after setup-browser-strums.py and export-beatthis.py. No network at build time.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from './strum-deps/node_modules/esbuild/lib/main.js';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '..');
const out = path.resolve(process.argv[2] || path.join(repo, 'dist/neural'));
const model = path.resolve(process.argv[3] || path.join(here, 'beatthis-model'));
await fs.mkdir(path.join(out, 'assets'), {recursive: true});
await build({entryPoints: [path.join(repo, 'neural/rhythm-worker.mjs')], outfile: path.join(out, 'assets/worker.js'), bundle: true, platform: 'browser', format: 'iife', minify: true, legalComments: 'linked', target: ['safari16.4', 'chrome110']});
async function copy(source, target) { await fs.mkdir(path.dirname(target), {recursive: true}); await fs.copyFile(source, target); }
for (const name of ['beat-this-small0.onnx', 'mel-bank.f32', 'hann-window.f32', 'manifest.json']) await copy(path.join(model, name), path.join(out, 'assets', name));
const ortDir = path.join(here, 'strum-deps/node_modules/onnxruntime-web/dist');
for (const name of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) await copy(path.join(ortDir, name), path.join(out, 'assets/ort', name));
const tfDir = path.join(here, 'strum-deps/node_modules/@tensorflow/tfjs-backend-wasm/dist');
for (const name of ['tfjs-backend-wasm.wasm', 'tfjs-backend-wasm-simd.wasm', 'tfjs-backend-wasm-threaded-simd.wasm']) await copy(path.join(tfDir, name), path.join(out, 'assets/tf', name));
for (const name of ['model.json', 'group1-shard1of1.bin']) await copy(path.join(here, 'strum-model', name), path.join(out, 'assets/basic-pitch', name));
for (const name of ['client.mjs', 'index.html', 'demo.mjs', 'capture-worklet.js', 'style.css']) await copy(path.join(repo, 'neural', name), path.join(out, name));
for (const name of ['grooves.js']) await copy(path.join(repo, name), path.join(out, name));
await fs.cp(path.join(repo, 'neural/licenses'), path.join(out, 'licenses'), {recursive: true});
await copy(path.join(here, 'licenses/BASIC-PITCH-LICENSE.txt'), path.join(out, 'licenses/BASIC-PITCH-LICENSE.txt'));
console.log(out);
