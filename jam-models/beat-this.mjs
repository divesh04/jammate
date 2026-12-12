// MIT Beat This! small0 port. Pre/postprocessing follows CPJKU/beat_this.
import {LogMel} from './log-mel.mjs';
function peaks(logits) {
  const indices = [];
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] <= 0) continue;
    let max = -Infinity;
    for (let j = Math.max(0, i - 3); j <= Math.min(logits.length - 1, i + 3); j++) max = Math.max(max, logits[j]);
    if (logits[i] === max) indices.push(i);
  }
  const out = []; let mean, count = 0;
  for (const p of indices) {
    if (count && p - mean <= 1) { count++; mean += (p - mean) / count; }
    else { if (count) out.push(mean / 50); mean = p; count = 1; }
  }
  if (count) out.push(mean / 50);
  return out;
}
export function decodeBeats(beat, downbeat) {
  const beats = peaks(beat), raw = peaks(downbeat);
  const downbeats = [...new Set(raw.map(t => beats.length ? beats.reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a) : t))].sort((a, b) => a - b);
  return {beats, downbeats};
}
export class BeatThis {
  constructor({ort, session, bank, window}) { this.ort = ort; this.session = session; this.frontend = new LogMel(bank, window); }
  async analyze(pcm, {includeLogits = false} = {}) {
    if (this.busy) throw new Error('Beat This! is already running.');
    this.busy = true;
    let input, output;
    try {
      const {data, frames} = this.frontend.transform(pcm);
      const padded = new Float32Array((frames + 12) * 128); padded.set(data, 6 * 128);
      input = new this.ort.Tensor('float32', padded, [1, frames + 12, 128]);
      output = await this.session.run({spect: input});
      const beat = output.beat.data.slice(6, 6 + frames), downbeat = output.downbeat.data.slice(6, 6 + frames);
      return {...decodeBeats(beat, downbeat), ...(includeLogits ? {beatLogits: Array.from(beat), downbeatLogits: Array.from(downbeat)} : {})};
    } finally {
      input?.dispose(); if (output) for (const tensor of Object.values(output)) tensor.dispose();
      this.busy = false;
    }
  }
  async dispose() { if (this.busy) throw new Error('Cannot release an active model.'); await this.session.release(); }
}
