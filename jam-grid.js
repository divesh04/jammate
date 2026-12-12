/* Guitar beat times are seconds from the first sample of the capture. */
(function (root) {
  const mod = (x, n) => ((x % n) + n) % n;
  const median = xs => [...xs].sort((a,b) => a-b)[Math.floor(xs.length/2)];
  function fitGrid(beats, downbeats) {
    if (beats.length < 6) return null;
    const gaps = beats.slice(1).map((t,i) => t - beats[i]);
    let period = median(gaps);
    // Downbeat intervals disambiguate missing or doubled beats when there
    // are several consistent 4/4 bars and the predicted pulse supports it.
    if (downbeats.length >= 3) {
      const bars = downbeats.slice(1).map((t,i) => (t-downbeats[i])/4);
      const barBeat = median(bars);
      const stable = bars.filter(x => Math.abs(x/barBeat-1)<.08).length;
      const direct = gaps.filter(g => Math.abs(g/barBeat-1)<.12).length;
      if (stable >= Math.max(2,.65*bars.length) && direct >= gaps.length*.25) period = barBeat;
    }
    if (!(period > 0)) return null;
    const steps = [0];
    for (const gap of gaps) steps.push(steps.at(-1) + Math.round(gap/period));
    let phase = median(beats.map((t,i) => t-steps[i]*period));
    let good = [];
    for (let iteration=0; iteration<3; iteration++) {
      good = beats.map((t,i) => i).filter(i => Math.abs(beats[i]-phase-steps[i]*period) <= .20*period);
      if (good.length < Math.max(5,beats.length*.65)) return null;
      const meanStep = good.reduce((s,i)=>s+steps[i],0)/good.length;
      const meanTime = good.reduce((s,i)=>s+beats[i],0)/good.length;
      const variance = good.reduce((s,i)=>s+(steps[i]-meanStep)**2,0);
      if (!variance) return null;
      period = good.reduce((s,i)=>s+(steps[i]-meanStep)*(beats[i]-meanTime),0)/variance;
      phase = meanTime - meanStep*period;
    }
    const bpm = 60/period;
    if (!(bpm >= 50 && bpm <= 220) || beats[good.at(-1)] - beats[good[0]] < 4 || beats[good.at(-1)] < 7) return null;
    const votes = [0,0,0,0];
    for (const t of downbeats) {
      const pos = (t-phase)/period, nearest = Math.round(pos);
      if (Math.abs(pos-nearest)<.2) votes[mod(nearest,4)]++;
    }
    const strongest = Math.max(...votes);
    const barKnown = strongest >= 2 && strongest >= .6*downbeats.length;
    return {bpm, period, phase, barPhase:phase+(barKnown?votes.indexOf(strongest):0)*period, barKnown};
  }

  function pickGroove(grid, strums, patterns) {
    // Compare the repeating guitar accents with the kick/snare/hat pattern.
    // Normalize both profiles so filling every slot does not automatically win.
    const profile = Array(16).fill(0);
    const typical = median(strums.map(s=>s.strength)) || .001;
    let swingVotes = 0, evenVotes = 0, offbeat = 0;
    for (const s of strums) {
      const pos = (s.time-grid.barPhase)/grid.period, frac = mod(pos,1);
      const accent = Math.min(2,Math.sqrt(s.strength/typical))*(.5+s.confidence/2);
      profile[mod(Math.round(pos*4),16)] += accent;
      if (frac>.57 && frac<.76) swingVotes++;
      if (frac>.44 && frac<.56) evenVotes++;
      if (frac>.15 && frac<.85) offbeat++;
    }
    const swing = swingVotes / Math.max(1,swingVotes+evenVotes);
    const swung = swingVotes >= 3 && swing>.58;
    const density = (strums.length-1)*grid.period/Math.max(grid.period,strums.at(-1).time-strums[0].time);
    const chordShare = strums.filter(s=>s.pitches.length>=2).length/strums.length;
    const targetHatCount = Math.min(16,Math.max(4,4*density));
    let bestId, bestScore = -Infinity;
    for (const [id,g] of Object.entries(patterns)) {
      const template = Array.from({length:16},(_,i)=>
        .85*Number(g.k.includes(i))+.68*Number(g.s.includes(i))+.20*Number(g.h.includes(i))+.12*Number(g.ghost?.includes(i) || false));
      const norm = Math.sqrt(template.reduce((s,x)=>s+x*x,0)*profile.reduce((s,x)=>s+x*x,0)) || 1;
      let fit = -Infinity;
      for (const shift of (grid.barKnown?[0]:[0,4,8,12])) {
        fit = Math.max(fit,template.reduce((s,x,i)=>s+x*profile[(i+shift)%16],0)/norm);
      }
      let score = fit-.09*Math.abs(Math.log2(g.h.length/targetHatCount));
      if (g.swing>=25) score += swung ? .20 : -.15;
      if (swung && id==='jazz') score += .08*(1-chordShare);
      if (id==='funk') score += .16*offbeat/strums.length*Math.min(1,density/2);
      if ((id==='bossa'||id==='latin') && !swung) score += .16*chordShare*offbeat/strums.length;
      if (id==='ballad' && density<1.35) score += .10;
      if (score>bestScore) {bestScore=score;bestId=id;}
    }
    return bestId;
  }
  function decide(events, patterns) {
    if (events.strums.length < 6 || events.strums.at(-1).time < 7) return null;
    const grid=fitGrid(events.beats,events.downbeats);
    return grid && {...grid,groove:pickGroove(grid,events.strums,patterns)};
  }
  function entry(grid, origin, earliest, offset, pattern) {
    const bar = origin+grid.barPhase+offset;
    let beat = Math.ceil((earliest-bar)/grid.period);
    if (!grid.barKnown) return {time:bar+beat*grid.period,step:0};
    // Join on an audible beat and preserve the position inside the bar.
    for (let i=0;i<4;i++,beat++) {
      const step=4*mod(beat,4);
      if ([pattern.k,pattern.s,pattern.h].some(voice=>voice.includes(step))) return {time:bar+beat*grid.period,step};
    }
    return {time:bar+beat*grid.period,step:0};
  }
  const api={decide,entry};
  if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.JamGrid=api;
})(globalThis);
