class JamCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(10 * sampleRate);
    this.written = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels || !channels.length) return true;
    const size = channels[0].length;
    if (!this.written) {
      let energy = 0;
      for (const v of channels[0]) energy += v*v;
      if (energy < size*.004**2) return true;
      this.origin = currentFrame/sampleRate;
    }
    const count = Math.min(size,this.samples.length-this.written);
    for(let i=0;i<count;i++) {
      let sum=0;
      for(const channel of channels) sum+=channel[i];
      this.samples[this.written+i]=sum/channels.length;
    }
    this.written+=count;
    if(this.written<this.samples.length) return true;
    this.port.postMessage({origin:this.origin,pcm:this.samples.buffer},[this.samples.buffer]);
    return false;
  }
}
registerProcessor('jam-capture',JamCapture);
