# JamMate

Free guitar practice companion for iPhone Safari and desktop browsers. Four independent modes:

- **JJazzLab**: multitrack backing arrangements organized by genre, chord progression and track number. Select key and BPM, prepare and play. Optional MIDI import, drums and looping.
- **Adaptive drummer**: 18 grooves, automatic tempo and groove selection, manual tempo and phase adjustment. Drums join after roughly 12–14 seconds of detected playing; microphone turns off after 25 seconds.
- **MusicVAE** (experimental): pretrained chord-conditioned generation in the browser.

- **Guitar tuner**: local monophonic pitch detection using Pitchy 4.1.0 and fft.js 4.0.4; auto/manual string selection, alternate tunings, chromatic mode, cents and adjustable A4 reference.

## Use
Open https://divesh04.github.io/jammate/ in Safari. Add to Home Screen if desired. The drum engine works offline once cached; backing-track modes need internet for instrument samples and MusicVAE weights. Keep the app in the foreground. The backing modes use independent playback clocks and do not listen to your guitar.

## Development
Use Node.js and npm. Run `npm install --ignore-scripts` and `npm test`. The GitHub Pages workflow packages the pinned Magenta browser bundle and generates the JJazzLab MIDI catalog using Java 25 and Maven. It validates the catalog before deployment. For local preview, serve the packaged `_site` directory over HTTP on localhost; microphone access on other hosts requires HTTPS.

## Architecture
- `app.js`, `tracker.js`, `rhythm.js`, `grooves.js`: native Web Audio drum playback and rhythm detection.
- `jjazz-generator/`: JJazzLab Toolkit 5.2.1 export (up to 126 validated MIDI arrangements across seven genres).
- `jjazz-core.js`, `jjazz-player.js`, `jjazz-lab.js`: catalog, transposition, tempo scaling and native sample playback.
- `vae-core.js`, `vae-lab.js`: MusicVAE experimentation.
- `style.css`, `icon.svg`, `sw.js`: shared theme, icon and versioned offline shell.

## Dependencies and privacy
JJazzLab Toolkit: https://github.com/jjazzboss/JJazzLabToolkit (LGPL-2.1 upstream). Magenta Music 1.23.1: https://github.com/magenta/magenta-js (Apache-2.0). Official Magenta SGM Plus instrument samples are loaded during backing preparation; the MusicVAE lab additionally downloads the official checkpoint. No custom external downloader, paid API, audio upload or personal guitar recordings in the repository. Imported MIDI stays local.

## Current release
v0.4.10: orange theme, persistent top-level Drummer / JJazzLab / MusicVAE navigation, compact statuses and expandable advanced controls. Native Safari range thumb styling ensures orange even without accent-color support. Switching modes stops the previous audio session. All four modes, tests, playback engines and track generation are retained. The previous v0.4.8 build verified 126 MIDI files. Detailed earlier development notes remain in [Git history](https://github.com/divesh04/jammate/blob/6807f24a86dd1fa3e8a7b23bc08f77c76375cf9b/README.md).

## v0.4.11 — guitar tuner
Fourth top-level tab, with the existing orange theme. Vendored upstream Pitchy v4.1.0 (MIT, https://github.com/ianprime0509/pitchy/tree/v4.1.0) and fft.js v4.0.4 (MIT, https://github.com/indutny/fft.js/tree/v4.0.4), adapted only at module import/export boundaries. Original license notices are included. No additional package downloads or CDN dependencies for the tuner. Cached for offline use after installation. The microphone is opened only when requested and released when stopping or leaving the page. One string at a time. Synthetic tests use the actual pitch library across two sample rates; physical guitar/iPhone accuracy remains unverified.

## v0.4.12 — drummer microphone handoff
Stop microphone capture and disconnect input at the existing 25-second cutoff, but retain the current audio-session category until drum playback stops. Avoids explicitly reconfiguring the iOS output route during the jam. During the five seconds following capture release, attempt to resume an interrupted audio context at most once per 300 ms. If the scheduler falls behind, skip missed subdivisions while preserving the measure phase rather than resetting to the downbeat. No gain boost, no microphone kept alive, and no changes to tempo estimation. Simulated capture release, session transition, recovery and phase tests passed; physical iPhone routing and audible playback are not verified.

## v0.4.13 — priority 1: tempo range and octave selection
Experimental automatic range 50–220 BPM; manual drummer range 35–220 BPM. Removes unconditional half-time override and high-tempo penalty. Interpolated overlap-normalized periodicity scores emphasize direct beat evidence and intervals between all and strong attacks. Reports plausible octave alternatives. Synthetic periodic and accented subdivision tests passed. GuitarSet and physical phone tests pending. Groove rules, learning duration, microphone cutoff and other modes are unchanged.

## v0.4.14 — experimental chord-aware tempo
Dual 1024/8192 FFT analysis, bass and full-spectrum pitch-class vectors, and sustained harmonic-change detection at approximately 10 Hz. Optional (enabled by default) four-beats-per-change prior only when at least three strong, evenly spaced changes 2.4–4.8 seconds apart are detected and the rhythmic evidence supports the candidate. Can be disabled independently. Chord names are not inferred. A genuine two-bar chord progression can be ambiguous: use the checkbox or Half/Double controls. Synthetic tests distinguish alternating harmony from a steady chord; device testing and corpus evaluation of this option remain pending. No changes to other modes, groove selection, mic limit or beat-phase controls.
