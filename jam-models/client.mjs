// Worker termination makes Cancel immediate, even during a long WASM operation.
export class RhythmClient {
  constructor(url = new URL('./assets/worker.js', import.meta.url), {timeoutMs = 120000} = {}) {
    this.url = url; this.timeoutMs = timeoutMs; this.serial = 0;
  }
  request(type, {pcm, onProgress, includeLogits = false} = {}) {
    if (this.pending) return Promise.reject(new Error('Analysis already running.'));
    if (!this.worker) {
      this.worker = new Worker(this.url);
      this.worker.onmessage = ({data}) => {
        const job = this.pending; if (!job || job.id !== data.id) return;
        if (data.type === 'progress') { job.onProgress?.(data); return; }
        clearTimeout(job.timer); this.pending = null;
        if (data.type === 'error') { const error = new Error(data.message); error.name = data.name; job.reject(error); }
        else job.resolve(data);
      };
      this.worker.onerror = e => this.stop(new Error(e.message || 'The audio model could not start.'));
      this.worker.onmessageerror = () => this.stop(new Error('The audio worker returned an invalid response.'));
    }
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      this.pending = {id, resolve, reject, onProgress, timer: setTimeout(() => this.stop(new Error('Analysis took too long. Try a shorter file or another browser.')), this.timeoutMs)};
      // Keep ownership of the caller's audio for playback and retry.
      const copy = pcm?.slice();
      this.worker.postMessage({id, type, pcm: copy?.buffer, includeLogits}, copy ? [copy.buffer] : []);
    });
  }
  analyze(pcm, options = {}) { return this.request('analyze', {pcm, ...options}); }
  prepare(options) { return this.request('prepare', options); }
  stop(error = new DOMException('Analysis cancelled', 'AbortError')) {
    this.worker?.terminate(); this.worker = null;
    if (this.pending) { clearTimeout(this.pending.timer); this.pending.reject(error); this.pending = null; }
  }
}
