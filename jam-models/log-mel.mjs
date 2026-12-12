// Beat This! frontend: centered, reflected 1024-point STFT, periodic Hann,
// magnitude / sqrt(1024), Slaney 128-bin bank, log1p(1000 * mel).
// The window and bank are exported from the reference torchaudio transform.
export const SAMPLE_RATE = 22050, MAX_SECONDS = 14;
const FFT_SIZE = 1024, HOP = 441, BINS = 513, MELS = 128;
export function validatePCM(pcm) {
  if (!(pcm instanceof Float32Array) || pcm.length < SAMPLE_RATE * 4 || pcm.length > SAMPLE_RATE * MAX_SECONDS)
    throw new RangeError('Use between 4 and 14 seconds of mono audio at 22050 Hz.');
  for (const x of pcm) if (!Number.isFinite(x)) throw new TypeError('Audio must contain finite samples.');
}
export class LogMel {
  constructor(bank, window) {
    if (bank.length !== BINS * MELS || window.length !== FFT_SIZE) throw new Error('Invalid Beat This! frontend assets.');
    this.window = window;
    this.filters = Array.from({length: MELS}, (_, m) => {
      const pairs = [];
      for (let k = 0; k < BINS; k++) if (bank[k * MELS + m]) pairs.push([k, bank[k * MELS + m]]);
      return pairs;
    });
    this.reverse = Uint16Array.from({length: FFT_SIZE}, (_, i) => {
      let x = i, j = 0;
      for (let b = 0; b < 10; b++) { j = (j << 1) | (x & 1); x >>= 1; }
      return j;
    });
    this.cos = Float64Array.from({length: FFT_SIZE / 2}, (_, i) => Math.cos(-2 * Math.PI * i / FFT_SIZE));
    this.sin = Float64Array.from({length: FFT_SIZE / 2}, (_, i) => Math.sin(-2 * Math.PI * i / FFT_SIZE));
  }
  transform(pcm) {
    validatePCM(pcm);
    const frames = Math.floor(pcm.length / HOP) + 1;
    const data = new Float32Array(frames * MELS), re = new Float64Array(FFT_SIZE), im = new Float64Array(FFT_SIZE), mag = new Float64Array(BINS);
    for (let t = 0; t < frames; t++) {
      im.fill(0);
      for (let j = 0; j < FFT_SIZE; j++) {
        let index = t * HOP + j - FFT_SIZE / 2;
        if (index < 0) index = -index;
        if (index >= pcm.length) index = 2 * pcm.length - index - 2;
        re[this.reverse[j]] = pcm[index] * this.window[j];
      }
      for (let size = 2; size <= FFT_SIZE; size *= 2) {
        const half = size / 2, stride = FFT_SIZE / size;
        for (let start = 0; start < FFT_SIZE; start += size) for (let j = 0; j < half; j++) {
          const a = start + j, b = a + half, k = j * stride;
          const r = this.cos[k] * re[b] - this.sin[k] * im[b], i = this.sin[k] * re[b] + this.cos[k] * im[b];
          re[b] = re[a] - r; im[b] = im[a] - i; re[a] += r; im[a] += i;
        }
      }
      for (let k = 0; k < BINS; k++) mag[k] = Math.hypot(re[k], im[k]) / 32;
      for (let m = 0; m < MELS; m++) {
        let sum = 0;
        for (const [k, weight] of this.filters[m]) sum += mag[k] * weight;
        data[t * MELS + m] = Math.log1p(1000 * sum);
      }
    }
    return {data, frames};
  }
}
