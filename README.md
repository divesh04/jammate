# JamMate — v0.2 development preview

Offline-first adaptive drum accompaniment for guitar. No paid API or audio upload. Original dependency-free implementation, not a fork of BTrack or GuitarScope.

## Deploy
In Settings → Pages select Deploy from a branch, main, /(root). Open https://divesh04.github.io/jammate/ in iPhone Safari after publication and choose Share → Add to Home Screen. Load once online before offline use. Use headphones, allow microphone access, and keep the app foregrounded.

## Test
Run node test-tracker.js and node --check app.js. Serve locally with python -m http.server 8000 for desktop browser tests. iPhone microphone, audio latency, SVG icon and offline installation require real-device verification.

## Roadmap
- v0.1 adaptive drum baseline (previous downloadable ZIP)
- v0.2 recency-weighted tempo and phase tracker (experimental)
- v0.3 chord recognition
- v0.4 adaptive bass
- v0.5 virtual backing band
- v0.6 neural chord recognition
- v0.7 improvisation

Beat subdivision and downbeat ambiguities remain. The consistency score is heuristic. Third-party licenses must be reviewed before integrating any code. This preview has a simplified interface and does not persist preferences yet.

## v0.2.1 — iPhone feedback
Louder compressed drum mix with audible kick harmonics, speaker/echo cancellation and headphone modes, onset peak picking, explicit subdivisions, tempo lock and bounded phase correction. Real-device verification pending. Start at low hardware volume. Speaker echo cancellation and audio routing depend on iOS.

## v0.2.2 — automatic join
Start jam opens the microphone; after detected guitar sound the app learns for 12 seconds, starts on a predicted beat when confident, or falls back to the preset at 14 seconds. Silence does not start playback. Auto tempo searches 55–140 BPM and favors subdivisions. Speaker playback holds the learned tempo; optional headphone-only slow live adaptation is bounded to ±15% of learned tempo and 1 BPM/s. Half tempo and Relearn provide manual corrections. Device testing pending.
