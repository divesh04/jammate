import {RhythmClient} from './client.mjs';
const $ = id => document.getElementById(id), patterns = globalThis.DrumGrooves;
const client = new RhythmClient();
let context, stream, capture, source, silentGain, captureReject, recordingTimer, recordingDeadline;
let serial = 0, playSerial = 0, busy = false, take, analysis, playback, scheduleTimer, playEnd, drumBus, noise;
const activeNodes = new Set();
const say = text => { $('status').textContent = text; };
for (const [id, pattern] of Object.entries(patterns)) { const option = new Option(pattern.name, id); $('groove').add(option); }
function audioSession(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} }
async function audio() {
  if (!context || context.state === 'closed') context = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'});
  if (context.state !== 'running') await context.resume();
  return context;
}
function setBusy(value) {
  busy = value; $('record').disabled = value; $('choose').disabled = value; $('cancel').hidden = !value;
  for (const id of ['playTake', 'playDrums']) $(id).disabled = value || !analysis?.usable;
}
function releaseMic() {
  captureReject = null;
  clearInterval(recordingTimer); clearTimeout(recordingDeadline);
  source?.disconnect(); capture?.disconnect(); silentGain?.disconnect();
  source = capture = silentGain = null;
  stream?.getTracks().forEach(track => track.stop()); stream = null;
  $('recordProgress').hidden = true; $('elapsed').textContent = '';
}
function cancel(message = 'Cancelled. Ready for another take.') {
  serial++; client.stop(); const reject = captureReject; captureReject = null; releaseMic();
  reject?.(new DOMException('Recording cancelled', 'AbortError')); setBusy(false); say(message);
}
async function resample(buffer) {
  const seconds = Math.min(14, buffer.duration);
  if (seconds < 4) throw new Error('Please choose at least 4 seconds of guitar audio.');
  // Average channels explicitly, then use the browser's band-limited resampler.
  const length = Math.min(buffer.length, Math.round(buffer.sampleRate * seconds));
  const offline = new OfflineAudioContext(1, Math.min(308700, Math.round(seconds * 22050)), 22050);
  const mono = offline.createBuffer(1, length, buffer.sampleRate), target = mono.getChannelData(0);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const channel = buffer.getChannelData(c); for (let i = 0; i < length; i++) target[i] += channel[i] / buffer.numberOfChannels; }
  const player = offline.createBufferSource(); player.buffer = mono; player.connect(offline.destination); player.start();
  return (await offline.startRendering()).getChannelData(0).slice();
}
async function analyze(pcm, name, token) {
  say('Loading audio models…');
  const response = await client.analyze(pcm, {onProgress: p => { if (token === serial) say(p.stage + '…'); }});
  if (token !== serial) return;
  take = pcm; analysis = response.result; $('result').hidden = false; $('sourceName').textContent = name;
  $('detectedTempo').textContent = analysis.bpm?.toFixed(1) || '—'; $('strumCount').textContent = analysis.strums.length; $('beatCount').textContent = analysis.beats.length;
  $('tempo').value = analysis.bpm ? Math.max(35, Math.min(220, analysis.bpm)).toFixed(1) : 100;
  if (analysis.suggestion) $('groove').value = analysis.suggestion.id;
  $('finding').textContent = analysis.usable ? `${patterns[analysis.suggestion?.id || 'rock'].name}: ${analysis.suggestion?.reason || 'Try a steady backbeat'}.${analysis.barAligned ? '' : ' Bar position is uncertain; listen before settling on a groove.'}` : analysis.reason;
  $('playStatus').textContent = analysis.usable ? 'Compare the drums with your take, or start a fresh jam at this tempo.' : 'Playback is held until a usable 4/4 beat grid is found.';
  drawTimeline(); say(`Take analyzed in ${(response.metrics.beatSeconds + response.metrics.strumSeconds).toFixed(1)} seconds. Mic off.`);
}
async function run(task) {
  if (busy) return;
  stopPlayback(); const token = ++serial; setBusy(true);
  try { await task(token); }
  catch (e) { if (token === serial && e.name !== 'AbortError') say(e.message || 'Could not analyze this take.'); }
  finally { if (token === serial) { releaseMic(); setBusy(false); } }
}
$('record').onclick = () => run(async token => {
  audioSession('play-and-record'); const ctx = await audio();
  say('Waiting for microphone permission…');
  const acquired = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
  if (token !== serial || document.hidden) { acquired.getTracks().forEach(t => t.stop()); return; }
  stream = acquired;
  try { await ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url)); }
  catch { throw new Error('This browser cannot record here. Choose an audio file instead.'); }
  if (token !== serial) return;
  const recorded = new Promise((resolve, reject) => {
    captureReject = reject; capture = new AudioWorkletNode(ctx, 'guitar-capture');
    capture.port.onmessage = ({data}) => { captureReject = null; resolve(new Float32Array(data)); };
    capture.onprocessorerror = () => reject(new Error('Recording stopped unexpectedly. Please retry.'));
    source = ctx.createMediaStreamSource(stream); silentGain = ctx.createGain(); silentGain.gain.value = 0;
    source.connect(capture).connect(silentGain).connect(ctx.destination);
    stream.getTracks().forEach(track => track.addEventListener('ended', () => reject(new Error('Microphone disconnected.')), {once: true}));
    const started = performance.now(); $('recordProgress').hidden = false; $('recordProgress').value = 0; say('Recording — play now.');
    recordingTimer = setInterval(() => { const elapsed = Math.min(14, (performance.now() - started) / 1000); $('recordProgress').value = elapsed; $('elapsed').textContent = `${Math.ceil(14 - elapsed)} s left`; }, 100);
    recordingDeadline = setTimeout(() => reject(new Error('Recording timed out. Please retry.')), 20000);
  });
  const pcm = await recorded; captureReject = null; releaseMic();
  if (token !== serial) return;
  const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate); buffer.copyToChannel(pcm, 0);
  const converted = await resample(buffer); if (token !== serial) return;
  await analyze(converted, 'Guitar recording', token);
});
$('choose').onclick = () => $('file').click();
$('file').onchange = () => { const file = $('file').files[0]; $('file').value = ''; if (!file) return; run(async token => {
  if (file.size > 40 * 1024 * 1024) throw new Error('Choose an audio file under 40 MB.');
  const ctx = await audio(); say('Reading audio…');
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  const pcm = await resample(buffer); if (token !== serial) return;
  await analyze(pcm, file.name, token);
}); };
$('cancel').onclick = () => cancel();
function drawTimeline() {
  const canvas = $('timeline'), g = canvas.getContext('2d'), width = canvas.width, height = canvas.height, duration = take.length / 22050;
  g.clearRect(0, 0, width, height);
  for (const t of analysis.beats) { const down = analysis.downbeats.includes(t); g.strokeStyle = down ? '#cce5d6' : '#4e6d62'; g.lineWidth = down ? 3 : 1; const x = 10 + t / duration * (width - 20); g.beginPath(); g.moveTo(x, 12); g.lineTo(x, height - 18); g.stroke(); }
  const max = Math.max(.001, ...analysis.strums.map(s => s.strength));
  g.fillStyle = '#e7c48d';
  for (const s of analysis.strums) { const x = 10 + s.time / duration * (width - 20), y = height - 25 - Math.sqrt(s.strength / max) * 90; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
}
function trackNode(node, cleanup) { activeNodes.add(node); node.onended = () => { activeNodes.delete(node); node.disconnect(); cleanup?.(); }; return node; }
function hit(time, velocity, kind, open = false) {
  const gain = context.createGain(); gain.connect(drumBus);
  if (kind === 'kick') {
    const osc = trackNode(context.createOscillator(), () => gain.disconnect()); osc.frequency.setValueAtTime(130, time); osc.frequency.exponentialRampToValueAtTime(45, time + .13);
    gain.gain.setValueAtTime(velocity * .8 + .001, time); gain.gain.exponentialRampToValueAtTime(.001, time + .24); osc.connect(gain); osc.start(time); osc.stop(time + .26);
  } else {
    const filter = context.createBiquadFilter(), player = trackNode(context.createBufferSource(), () => { filter.disconnect(); gain.disconnect(); }), duration = kind === 'snare' ? .15 : open ? .17 : .055;
    player.buffer = noise; filter.type = kind === 'snare' ? 'bandpass' : 'highpass'; filter.frequency.value = kind === 'snare' ? 2200 : 5500;
    gain.gain.setValueAtTime(velocity + .001, time); gain.gain.exponentialRampToValueAtTime(.001, time + duration); player.connect(filter).connect(gain); player.start(time); player.stop(time + duration + .01);
  }
}
function stopPlayback() {
  playSerial++;
  clearInterval(scheduleTimer); clearTimeout(playEnd);
  if (playback) { try { playback.stop(); } catch {} playback.disconnect(); playback = null; }
  for (const node of activeNodes) { try { node.stop(); node.disconnect(); } catch {} } activeNodes.clear();
  drumBus?.disconnect(); drumBus = null;
  $('stop').disabled = true;
}
async function play(withTake) {
  if (busy || !analysis?.usable) return;
  stopPlayback(); const token = playSerial; audioSession('playback'); await audio();
  if (token !== playSerial || busy || document.hidden) return;
  const bpm = Number($('tempo').value); if (!Number.isFinite(bpm) || bpm < 35 || bpm > 220) { $('playStatus').textContent = 'Choose a tempo between 35 and 220 BPM.'; return; }
  const period = 60 / bpm, subdivision = period / 4, pattern = patterns[$('groove').value], start = context.currentTime + .12;
  drumBus = context.createGain(); drumBus.gain.value = Number($('volume').value) / 100 * .8;
  const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 12; drumBus.connect(limiter).connect(context.destination);
  if (!noise) { noise = context.createBuffer(1, context.sampleRate, context.sampleRate); const values = noise.getChannelData(0); for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1; }
  const duration = take.length / 22050, origin = withTake ? start + analysis.barPhase : start;
  let index = withTake ? Math.ceil(-analysis.barPhase / subdivision) : 0;
  const at = i => origin + (i + (Math.abs(i % 2) ? pattern.swing / 100 : 0)) * subdivision;
  if (withTake) {
    playback = context.createBufferSource(); playback.buffer = context.createBuffer(1, take.length, 22050); playback.buffer.copyToChannel(take, 0); playback.connect(context.destination); playback.start(start);
    playEnd = setTimeout(() => { stopPlayback(); $('playStatus').textContent = 'Take finished. Adjust the groove or tempo and compare again.'; }, (duration + .3) * 1000);
  }
  const schedule = () => {
    if (context.state !== 'running') return;
    if (at(index) < context.currentTime - .1) index = Math.ceil((context.currentTime - origin) / subdivision);
    while (at(index) < context.currentTime + .1) {
      const time = at(index), step = ((index % 16) + 16) % 16;
      if (time >= context.currentTime && (!withTake || time < start + duration)) {
        if (pattern.k.includes(step)) hit(time, pattern.level * (step === 0 ? 1 : .76), 'kick');
        if (pattern.s.includes(step)) hit(time, pattern.level * .72, 'snare'); else if (pattern.ghost?.includes(step)) hit(time, pattern.level * .19, 'snare');
        if (pattern.h.includes(step)) hit(time, pattern.level * (step % 4 === 0 ? .32 : .2), 'hat', pattern.open?.includes(step));
      }
      index++;
    }
  };
  scheduleTimer = setInterval(schedule, 25); schedule(); $('stop').disabled = false;
  $('playStatus').textContent = withTake ? 'Playing your take with drums. Tempo edits may drift from the original recording.' : 'Drums playing. Join in at your own pace — microphone is off.';
}
$('playTake').onclick = () => play(true).catch(e => { stopPlayback(); say(e.message); });
$('playDrums').onclick = () => play(false).catch(e => { stopPlayback(); say(e.message); });
$('stop').onclick = () => { stopPlayback(); $('playStatus').textContent = 'Stopped.'; };
function changeTempo(multiplier) { stopPlayback(); $('tempo').value = Math.min(220, Math.max(35, Number($('tempo').value) * multiplier)).toFixed(1); }
$('half').onclick = () => changeTempo(.5); $('double').onclick = () => changeTempo(2);
$('tempo').onchange = $('groove').onchange = () => stopPlayback();
$('volume').oninput = () => { if (drumBus) drumBus.gain.setTargetAtTime(Number($('volume').value) / 100 * .8, context.currentTime, .02); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopPlayback(); if (busy) cancel('Paused while this page was in the background.'); } });
window.addEventListener('pagehide', () => { stopPlayback(); cancel(); client.stop(); });
