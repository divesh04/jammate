# JamMate — v0.2 development preview

Offline-first adaptive drum accompaniment for guitar. No paid API or audio upload. Original dependency-free implementation, not a fork of BTrack or GuitarScope.

## Deploy
In Settings → Pages select GitHub Actions. The Deploy JamMate workflow publishes on pushes to main. Open https://divesh04.github.io/jammate/ in iPhone Safari after publication and choose Share → Add to Home Screen. Load once online before offline use. Use headphones, allow microphone access, and keep the app foregrounded.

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

## v0.2.3 — reliable updates
Network-first document navigation, versioned JS/CSS, offline shell fallback, uncached release metadata, update checks on launch/foreground/online and every minute while idle, and explicit reload control. Active jams are not automatically interrupted. Existing v0.2.2 clients may need one final cache-busting load to migrate. Audio and tracking algorithms are unchanged.

## v0.2.4 — groove expansion
18 original 4/4 grooves, including ghost snares and open hats.

## v0.2.5 — simplified app
Removes the recording and calibration interface. Guitar audio samples are provided separately for offline research and estimator validation, not collected by the app. All 18 grooves and existing live microphone rhythm tracking remain unchanged. Do not commit personal recordings to the public repository.

## v0.2.6 — multi-scale rhythm and groove suggestions
Auto mode uses a rolling 12-second onset-strength autocorrelation, comparing subdivision, beat, half-measure and measure lags, with a weighted phase estimate and conservative half-time tie breaking. Three sufficiently strong attacks establish the learning start; the existing 12–14 s join/fallback remains. Quarter/eighth modes retain the previous interval tracker. The recommendation uses estimated BPM, attacks per beat and weighted off-beat accents; it does not classify musical genre and never overrides the selected groove. Headphone-only adaptation remains bounded; speaker tempo remains fixed. Personal audio files are not included in the public repository. Offline replay of four recordings informed the design; intended BPM labels and actual iPhone testing are still needed.

## v0.2.7 — automatic groove and microphone cutoff
When the automatic tempo estimate is reliable, the suggested groove is applied before the first drum hit. Existing 12–14 second join/fallback timing is unchanged. Microphone tracks are stopped 25 seconds after listening begins (or a deliberate Relearn), even if no guitar is detected; drums already playing continue at their current tempo and groove. The 25-second limit includes any initial silence. Speaker mode still freezes tempo after joining; optional headphone adaptation ends at microphone cutoff. User may change groove manually after join. No recording or uploading.

## v0.2.8 — faster pulse recognition
Auto tempo range extends to 180 BPM with a mild high-tempo prior. Prefer the faster octave only when both beat-level and four-beat correlation are stronger, and the overall scores are close. Dense fast guitar playing gets a full-time pop or funk groove rather than half-time rock. Add manual Double tempo (clamped to existing 200 BPM maximum). Regression tests cover the octave selection rule and dense-guitar groove selection. No personal recordings are stored in this repository. Real-device tests remain pending.

## v0.3.0 — experimental chord detection and adaptive bass
Meyda 5.6.3 (MIT, https://github.com/meyda/meyda) computes chroma and RMS; Tonal 6.4.2 (MIT, https://github.com/tonaljs/tonal) supplies chord templates, note names and frequencies. GitHub Actions installs the exact direct dependency versions and packages the browser bundles and license notices for offline use. The chord tracker uses 8192-sample windows, template matching, three-frame confirmation and stale-chord rejection. Bass is optional, headphones-only, and scheduled on the existing drum clock. Choose root, root/fifth, or kick-linked patterns; silence or uncertain chords mute new bass notes. Default 25-second microphone cutoff remains; continuous chord tracking is explicit opt-in before a headphone session. Speaker chord tracking pauses during drum playback to avoid feedback. No audio leaves the device. Real guitar accuracy and iPhone audio need testing. Local development: npm install, npm test, then copy browser bundles into vendor/ as in the Pages workflow before serving locally.

## v0.3.1 — automatic continuous listening for adaptive bass
Enabling adaptive bass is explicit consent for continuous microphone listening in headphone mode. The bass toggle automatically cancels the 25-second cutoff during a session; disabling bass restores the original session deadline unless continuous chord listening is independently enabled. If the microphone is already off, Start jam or Relearn is required to reopen it. Stop listening always releases the microphone and mutes bass. Drum-only default remains 25 seconds. Rhythm estimation and chord recognition algorithms are unchanged.

## v0.3.2 — accessible harmony controls
Harmony and bass controls are enabled in either audio setup when libraries initialize. Speaker mode is experimental, uses the existing microphone echo cancellation, lower bass gain, and fixed drum tempo during playback; headphones remain recommended. Enabling bass or continuous chords during drum playback resumes microphone capture without resetting the drum scheduler. Resume chord listening is an explicit microphone action. Stop listening always turns off capture and pauses bass; default drum-only cutoff remains 25 seconds. Real acoustic echo rejection and chord accuracy on iPhone remain unverified.

## v0.3.3 — live beat phase adjustment
The Beat phase slider in Tempo control shifts the shared drum/bass scheduler by −250 to +250 ms in 5 ms increments. Negative advances, positive delays. Changes slew into the schedule (at most 20 ms per subdivision and 25% of that subdivision interval) without restarting playback or altering the selected BPM. The offset applies at beat-aligned startup and remains through Relearn; reset returns it to zero. Automatic phase correction subtracts the applied manual offset before evaluating timing error, so it does not cancel the manual adjustment. Phase corrects fixed timing offset, not cumulative drift from a mismatched tempo.

## v0.4.0 — rhythm-first backing arrangements
Removes experimental chord recognition, pitched adaptive bass and the associated dependencies/UI. Retains the proven tempo tracker, 18 grooves, automatic preset selection, 25-second microphone cutoff and phase slider. Adaptive arrangements use detected attack density, syncopation, tempo and groove to select minimal, acoustic, rock/pop, funk/Latin or electronic percussion. Original synthesized shaker, tambourine, clap, rim, fill and crash textures create four/eight-bar variations; no pitch guesses or audio uploads. Manual arrangement, intensity and drums-only controls remain available. The arrangement is generated from rhythmic features and does not infer musical key or harmony.

## v0.4.1 — melodic backing (replaces extra percussion)
Original synthesized pad, electric-piano-like keys, arpeggio and synth pulse play chord tones in a manually chosen key and progression. No chord or bass recognition. Choose from all 12 tonics, open tonic/fifth, major/minor and jazz progressions, and one/two bars per chord. Adaptive mode chooses texture from learned tempo, density and groove. Melodic volume is independent of drum volume. No key selected means melody is silent; select a matching key/progression before playing. Changing musical settings stops old voices immediately, and subsequent scheduled notes use the current bar. Drum tempo, phase and 25-second mic cutoff remain unchanged. No extra percussion. This is not automatic harmonic matching; a different guitar progression can clash.

## v0.4.2 — sampled instruments and continuous phrasing
Four CC0 sample banks (electric piano, harp, vibraphone and pizzicato strings) from VCSL / VSCO 2 CE by Versilian Studios, converted by MIDI Field Guide. The 16 MP3s and original license notices are committed unchanged from https://github.com/wustep/midi/tree/4e082ee225ae4ce237f1d3462cc3cc4d6b783413/public/sounds. Source and destination Git blob hashes matched. No build-time downloader or third-party runtime requests. Offline cache includes all samples. Four-bar phrases vary timing, articulation and velocity; pads hold common tones and fade changed notes. Manual key/progression and drum phase retained. Synth fallback if decoding fails. Actual sound quality not yet tested on iPhone.

## v0.4.3 — restore drums-only baseline
Remove all melodic arrangements, bundled instrument samples, associated controls and extra percussion experiments from the current release. Retain 18 grooves, hybrid tempo estimation, auto groove selection, phase adjustment, half/double tempo and 25-second microphone cutoff. Earlier experimental commits remain in history. Evaluate existing trained music models and established arrangers separately before integrating any new accompaniment engine.

## v0.4.4 — isolated MusicVAE experiment
An independent `vae.html` lab uses the pinned Apache-2.0 @magenta/music 1.23.1 browser package and the official `multitrack_chords` checkpoint (26.9 MB), plus Magenta's hosted SGM Plus instrument samples. First use requires internet; model inference runs in the browser; no audio or microphone capture in the lab. Generates a seed measure, encodes it and reuses its latent vector when decoding a four-chord progression. The original note timing, programs and velocities are preserved, with optional drum filtering. Four generated bars repeat eight times within a single playback sequence. Tempo transfers from the drummer, but the lab uses a separate playback clock and does not run the original drum engine simultaneously. This is an audition prototype, not a long-form model or automatic key recognition. No custom external downloader; CI installs the pinned npm package with scripts disabled. Official assets are retrieved from Magenta only during explicit generation. See https://magenta.withgoogle.com/multitrack and https://github.com/magenta/magenta-js. The code is tested against mock inference outputs; actual model inference, sample loading and iPhone performance need validation.

## v0.4.5 — JJazzLab lab
Separate button and page for real JJazzLab Toolkit 5.2.1-generated MIDI (LGPL-2.1 upstream, https://github.com/jjazzboss/JJazzLabToolkit). Java 25/Maven generation in CI uses original 8-bar chord charts repeated with a variation for 16-bar tracks. Catalog includes only successful exports with pitched notes; optional build step fails independently of drummer/MusicVAE. Initial target styles: Cool 8-beat, bossa nova, blues rock, major/minor progressions. Import a desktop JJazzLab MIDI export if catalog unavailable. Browser uses Magenta SoundFontPlayer and rescales unquantized timestamps to preserve phrasing, transposes pitched notes only, optionally filters drums. No live Java inference on phone or new server. Source key must be set for imports; does not change chord quality. No mic/upload. Generated tracks and iPhone playback not verified until CI and real-device tests.

## v0.4.6 — fix empty JJazzLab catalog
Implements the missing SharedRdbInstanceProvider method, resolves styles against the actual 4/4 rhythm database and requires successful export plus nonempty valid MIDI catalog before publishing. Catalog requests are network-first and versioned. The browser reports catalog errors explicitly. Actual generator execution must pass CI before release.

## v0.4.7 — native JJazzLab playback
Replaces the JJazzLab Tone.js transport with Web Audio buffer scheduling; MIDI parsing still uses Magenta. Uses the same official SGM Plus sample files, with explicit sample decoding and errors, bounded fetch concurrency, live output meter, volume, test tone and explicit audio unlock on user gestures. MIDI timing and transposition remain unchanged. Samples are loaded during Prepare; no audio upload. Model-generated MusicVAE playback and drum engine unchanged. Mock scheduler tests cover sample selection, scheduling, output meter and stop; device audio remains unverified.

## v0.4.8 — categorized JJazzLab backing catalog
Generate genuine JJazzLab 4/4 arrangements for Blues, Jazz, Rock, Pop, Latin/Bossa, Funk/Soul and Ballad when compatible styles exist in the installed rhythm database. Each genre has three progression choices, up to three source styles and two starting variations where available (maximum 126 exports; actual count depends on successful generation). Standard, quick-change and minor 12-bar blues use 24-bar exports; other progressions use 16 bars. Select Genre, Chord progression, Track number; display the actual chord chart transposed to the selected tonic. Catalog validation checks group metadata, track numbers and MIDI headers. Only successful files appear. Native Web Audio player unchanged. Actual generated counts and device playback require verification.
