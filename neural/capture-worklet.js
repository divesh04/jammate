class GuitarCapture extends AudioWorkletProcessor {
  constructor() { super(); this.samples = new Float32Array(Math.round(sampleRate * 14)); this.offset = 0; }
  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    const count = Math.min(channels[0].length, this.samples.length - this.offset);
    for (let i = 0; i < count; i++) {
      let value = 0; for (const channel of channels) value += channel[i];
      this.samples[this.offset + i] = value / channels.length;
    }
    this.offset += count;
    if (this.offset === this.samples.length) {
      this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
      return false;
    }
    return true;
  }
}
registerProcessor('guitar-capture', GuitarCapture);
