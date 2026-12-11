const median = xs => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const mod = (x, n) => ((x % n) + n) % n;
export function combineRhythm({beats, downbeats, strums, seconds}, RhythmModel) {
  // Beat This! owns tempo/phase. Basic Pitch only describes attacks on this grid.
  if (beats.length < 5 || strums.length < 6) return {usable: false, reason: 'Not enough clear beats and strums. Try steady playing for 14 seconds.', beats, downbeats, strums};
  const gaps = beats.slice(1).map((t, i) => t - beats[i]), middle = median(gaps);
  const regular = gaps.filter(x => Math.abs(x - middle) <= .2 * middle);
  if (regular.length < 3) return {usable: false, reason: 'The beat grid is inconsistent. Try another take.', beats, downbeats, strums};
  const period = regular.reduce((a, b) => a + b, 0) / regular.length, bpm = 60 / period;
  // Robust intercept in the last beat's coordinate system avoids a first-peak bias.
  const last = beats.at(-1), phase = median(beats.map(t => t - Math.round((t - last) / period) * period));
  const barGaps = downbeats.slice(1).map((t, i) => Math.round((t - downbeats[i]) / period));
  const meterSupported = !(barGaps.length >= 2 && barGaps.filter(x => x === 3).length > barGaps.length / 2);
  const barPhase = downbeats.length ? phase + Math.round((downbeats.at(-1) - phase) / period) * period : phase;
  const rhythm = new RhythmModel(); for (const s of strums) rhythm.attack(s.time, s.strength);
  const suggestion = rhythm.suggest(bpm, phase, 0);
  const aligned = strums.map(s => {
    const beatPosition = (s.time - barPhase) / period;
    return {...s, beatPosition, barPosition: mod(beatPosition, 4), offsetMs: (beatPosition - Math.round(beatPosition)) * period * 1000};
  });
  const coverage = (beats.at(-1) - beats[0]) / seconds, regularity = regular.length / gaps.length;
  const usable = bpm >= 35 && bpm <= 220 && regularity >= .6 && coverage >= .5 && meterSupported;
  return {usable, reason: !meterSupported ? 'This sounds like triple meter; the current drum presets use 4/4.' : !usable ? 'The beat grid needs a steadier or longer take.' : null,
    bpm, period, phase, barPhase, regularity, coverage, meterSupported, barAligned: downbeats.length >= 2,
    beats, downbeats, strums: aligned, suggestion: usable ? suggestion : null};
}
