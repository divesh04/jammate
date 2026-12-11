import {RhythmClient} from '/jammate/neural/client.mjs';
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const progress = document.getElementById('progress'), output = document.getElementById('result');
const client = new RhythmClient('/jammate/neural/assets/worker.js');
const pcm = async track => new Float32Array(await (await fetch('/pcm/' + encodeURIComponent(track) + '.f32')).arrayBuffer());
async function main() {
  const reference = await (await fetch('/reference.json')).json(), all = new URL(location.href).searchParams.has('all');
  const clips = all ? reference : [reference[0], reference[9], reference.at(-1)];
  const rows = [];
  const initial = await client.prepare({onProgress: p => progress.textContent = p.stage});
  let heartbeats = 0; const timer = setInterval(() => heartbeats++, 25);
  try {
    for (const ref of clips) {
      progress.textContent = `${rows.length + 1}/${clips.length} ${ref.track}`;
      const input = await pcm(ref.track), result = await client.analyze(input, {includeLogits: true});
      let maxError = 0;
      for (const key of ['beatLogits', 'downbeatLogits']) {
        assert(result[key].length === ref[key].length, 'Length mismatch');
        for (let i = 0; i < ref[key].length; i++) maxError = Math.max(maxError, Math.abs(result[key][i] - ref[key][i]));
      }
      assert(maxError < .001, `Python/browser mismatch ${maxError}`);
      for (const key of ['beats', 'downbeats']) assert(JSON.stringify(result.result[key]) === JSON.stringify(ref[key]), 'Peak mismatch ' + ref.track + ' ' + key);
      assert(result.metrics.tensorsBefore === result.metrics.tensorsAfter, 'Basic Pitch tensor leak');
      assert(input.byteLength > 0, 'Caller audio detached');
      rows.push({track: ref.track, referenceBpm: ref.referenceBpm, maxLogitError: maxError, ...result});
    }
    const testPcm = await pcm(clips[0].track);
    const repeat = await client.analyze(testPcm);
    assert(JSON.stringify(repeat.result) === JSON.stringify(rows[0].result), 'Repeated result changed');
    const job = client.analyze(testPcm, {onProgress: p => { if (p.stage === 'Finding beats') client.stop(); }});
    let cancel = false; try { await job; } catch (e) { cancel = e.name === 'AbortError'; }
    assert(cancel, 'Cancellation failed');
    const recovered = await client.analyze(testPcm);
    assert(JSON.stringify(recovered.result) === JSON.stringify(repeat.result), 'Retry after cancellation changed');
    let invalid = false; try { await client.analyze(new Float32Array(22050 * 5).fill(NaN)); } catch (e) { invalid = e.name === 'TypeError'; }
    assert(invalid, 'Invalid samples accepted');
    const silent = await client.analyze(new Float32Array(22050 * 14));
    assert(!silent.result.usable, 'Silence produced usable groove');
    assert(heartbeats > 20, 'Main thread did not remain responsive');
    const report = {userAgent: navigator.userAgent, loadSeconds: initial.loadSeconds, heartbeats, cancellation: true, recovery: true, invalidSamplesRejected: true, silenceRejected: true, repeatedResultStable: true, rows};
    await fetch('/save-results', {method: 'POST', body: JSON.stringify(report)});
    output.textContent = JSON.stringify({...report, rows: rows.map(r => ({track: r.track, error: r.maxLogitError, bpm: r.result.bpm, strums: r.result.strums.length, ...r.metrics}))}, null, 2);
    progress.textContent = 'PASS';
  } finally { clearInterval(timer); client.stop(); }
}
main().catch(error => { progress.textContent = 'FAIL'; output.textContent = error.stack; client.stop(); });
