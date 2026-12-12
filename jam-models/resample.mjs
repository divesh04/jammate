export async function resample(samples, rate) {
  if (rate === 22050) return samples;
  const offline = new OfflineAudioContext(1, Math.round(samples.length * 22050 / rate), 22050);
  const buffer = offline.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0).slice();
}
