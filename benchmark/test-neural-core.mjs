import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {decodeBeats} from '../neural/beat-this.mjs';
import {combineRhythm} from '../neural/fusion.mjs';
import {validatePCM} from '../neural/log-mel.mjs';
import {RhythmClient} from '../neural/client.mjs';
const require = createRequire(import.meta.url), {RhythmModel} = require('../rhythm.js');

// Peak ties, strict probability threshold, and downbeats snap to actual beats.
assert.deepEqual(decodeBeats([-1, 2, 2, -1, -1, -1, -1, 4, -1], [-1, -1, -1, 3, -1, -1, -1, 0, -1]), {beats: [.03, .14], downbeats: [.03]});
assert.deepEqual(decodeBeats([0, -1], [0, -1]), {beats: [], downbeats: []});
assert.throws(() => validatePCM(new Float32Array(22050)), RangeError);
assert.throws(() => validatePCM(new Float32Array(22050 * 4).fill(NaN)), TypeError);
validatePCM(new Float32Array(22050 * 14));
const beats = Array.from({length: 28}, (_, i) => .1 + i * .5), downbeats = beats.filter((_, i) => i % 4 === 0);
const strums = Array.from({length: 54}, (_, i) => ({time: .1 + i * .25, strength: i % 2 ? .1 : .3, confidence: .8, pitches: [40, 47, 52]}));
const result = combineRhythm({beats, downbeats, strums, seconds: 14}, RhythmModel);
assert.equal(result.usable, true); assert.equal(result.bpm, 120);
assert.ok(result.strums.every(s => Math.abs(s.beatPosition * 2 - Math.round(s.beatPosition * 2)) < 1e-10));
assert.ok(result.strums.every(s => s.barPosition >= 0 && s.barPosition < 4));
assert.equal(combineRhythm({beats: [], downbeats: [], strums: [], seconds: 14}, RhythmModel).usable, false);
assert.equal(combineRhythm({beats, downbeats: beats.filter((_, i) => i % 3 === 0), strums, seconds: 14}, RhythmModel).meterSupported, false);

// Recording stops at exactly 14 seconds even when the final block is partial.
for (const sampleRate of [44100, 48000]) {
  let Processor, delivered;
  const sandbox = {sampleRate, Float32Array, AudioWorkletProcessor: class {constructor() {this.port = {postMessage: data => { delivered = data; }};}}, registerProcessor: (_, implementation) => {Processor = implementation;}};
  vm.runInNewContext(fs.readFileSync(new URL('../neural/capture-worklet.js', import.meta.url), 'utf8'), sandbox);
  const instance = new Processor(), left = new Float32Array(128).fill(.4), right = new Float32Array(128).fill(-.2);
  let frames = 0; while (instance.process([[left, right]])) {frames++; assert.ok(frames <= 14 * sampleRate / 128);}
  const pcm = new Float32Array(delivered); assert.equal(pcm.length, 14 * sampleRate); assert.ok(Math.abs(pcm[0] - .1) < 1e-7); assert.equal(pcm.at(-1), pcm[0]);
}

// Terminate in-flight inference; a late response must not settle a newer job.
const workers = [];
globalThis.Worker = class {constructor() {workers.push(this);} postMessage(message) {this.sent = message;} terminate() {this.terminated = true;}};
const client = new RhythmClient('worker.js', {timeoutMs: 25});
const a = client.prepare(); const aRejected = assert.rejects(a, {name: 'AbortError'});
await assert.rejects(client.prepare(), /already running/);
client.stop(); await aRejected; assert.equal(workers[0].terminated, true);
const b = client.prepare(); workers[0].onmessage({data: {id: 1, type: 'ready'}}); assert.ok(client.pending);
workers[1].onmessage({data: {id: 2, type: 'ready'}}); assert.equal((await b).type, 'ready');
const c = client.prepare(); await assert.rejects(c, /too long/); assert.equal(workers[1].terminated, true);
const d = client.prepare(); workers[2].onerror({message: 'Load failed'}); await assert.rejects(d, /Load failed/);
client.stop(); delete globalThis.Worker;
console.log('PASS: peak decoding, grid fusion, input validation, 44.1/48 kHz recording bounds, cancellation, busy guard, stale replies, timeout and error cleanup.');
