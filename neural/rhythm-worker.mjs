import * as ort from '../benchmark/strum-deps/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';
import * as tf from '../benchmark/strum-deps/node_modules/@tensorflow/tfjs/dist/index.js';
import {setWasmPaths, setThreadsCount} from '../benchmark/strum-deps/node_modules/@tensorflow/tfjs-backend-wasm/dist/index.js';
import {outputToNotesPoly, noteFramesToTime} from '../benchmark/strum-deps/node_modules/@spotify/basic-pitch/esm/toMidi.js';
import {BasicPitchStrums} from '../benchmark/basic-pitch-strums.mjs';
import {BeatThis} from './beat-this.mjs';
import {validatePCM} from './log-mel.mjs';
import {combineRhythm} from './fusion.mjs';
import {RhythmModel} from '../rhythm.js';

let beatThis, basicPitch, busy = false;
const base = new URL('./', self.location.href);
async function floats(name) {
  const response = await fetch(new URL(name, base));
  if (!response.ok) throw new Error(`Cannot load ${name}: HTTP ${response.status}`);
  return new Float32Array(await response.arrayBuffer());
}
async function initialize(progress) {
  if (!beatThis) {
    progress('Loading Beat This!');
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = new URL('ort/', base).href;
    const [bank, window] = await Promise.all([floats('mel-bank.f32'), floats('hann-window.f32')]);
    const session = await ort.InferenceSession.create(new URL('beat-this-small0.onnx', base).href, {executionProviders: ['wasm'], graphOptimizationLevel: 'all'});
    beatThis = new BeatThis({ort, session, bank, window});
  }
  if (!basicPitch) {
    progress('Loading Basic Pitch');
    setWasmPaths(new URL('tf/', base).href); setThreadsCount(1);
    await tf.setBackend('wasm'); await tf.ready();
    const model = await tf.loadGraphModel(new URL('basic-pitch/model.json', base).href);
    basicPitch = new BasicPitchStrums({tf, model, outputToNotesPoly, noteFramesToTime});
  }
}
self.onmessage = async ({data}) => {
  if (!['analyze', 'prepare'].includes(data.type)) return;
  const id = data.id;
  if (busy) { self.postMessage({id, type: 'error', name: 'BusyError', message: 'Analysis already running.'}); return; }
  busy = true;
  const started = performance.now();
  const progress = stage => self.postMessage({id, type: 'progress', stage});
  try {
    const pcm = data.type === 'analyze' ? new Float32Array(data.pcm) : null;
    if (pcm) validatePCM(pcm);
    await initialize(progress);
    if (!pcm) { self.postMessage({id, type: 'ready', loadSeconds: (performance.now() - started) / 1000}); return; }
    const before = tf.memory().numTensors, beatStart = performance.now();
    progress('Finding beats');
    const timing = await beatThis.analyze(pcm, {includeLogits: data.includeLogits === true});
    const beatSeconds = (performance.now() - beatStart) / 1000;
    progress('Finding strums');
    const strumStart = performance.now();
    const {strums} = await basicPitch.extract(pcm, {onProgress: n => self.postMessage({id, type: 'progress', stage: 'Finding strums', progress: n})});
    const strumSeconds = (performance.now() - strumStart) / 1000;
    const result = combineRhythm({...timing, strums, seconds: pcm.length / 22050}, RhythmModel);
    self.postMessage({id, type: 'result', result,
      metrics: {beatSeconds, strumSeconds, totalSeconds: (performance.now() - started) / 1000, tensorsBefore: before, tensorsAfter: tf.memory().numTensors, backend: 'wasm', checkpoint: 'small0'},
      ...(data.includeLogits ? {beatLogits: timing.beatLogits, downbeatLogits: timing.downbeatLogits} : {})});
  } catch (error) {
    self.postMessage({id, type: 'error', name: error.name, message: error.message});
  } finally { busy = false; }
};
