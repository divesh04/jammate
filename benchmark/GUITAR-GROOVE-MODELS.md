# Guitar timing and groove model comparison

Research only: the production app is unchanged. No private recordings are used.

## Timing

Compare Beat This! final0 with BeatNet+ auxiliary-freezing non-percussive and generic-main weights. Use the existing 240-clip GuitarSet protocol: players 00-03, first 14 seconds, filename tempo, beat/downbeat one-to-one F1 at 70 ms, and the next eight seconds' grid error. `within_1_pct_all` is the percentage within **one BPM**, not within one percent. Fail the run if any inference errors occur.

BeatNet+ source and weights come from upstream commit `bb90eb0a9065b101a4b4c4cb2b2061950266cb4b`. Load weights strictly; reset the feature extractor, network state, and particle filter per recording. Seed both NumPy generators with 12345 for each clip. Keep upstream particle-filter defaults (55-215 BPM, inferred 2-4 beats per bar). Published checkpoint tensors are loaded with PyTorch's weights-only loader.

This remains prefix/batch inference. BeatNet+'s online feature extractor centers frames, so it is not a zero-lookahead or actual microphone latency measurement. Runtime includes per-clip state initialization and resampling, but excludes loading checkpoint weights. CI hardware can differ between jobs. GuitarSet is present in Beat This! training; upstream BeatNet+ training overlap has not been independently ruled out. These are diagnostic comparisons, not an unseen-data generalization claim.

## Groove pilot

Select the alphabetically first clip in each player/style/mode group: four development players, five styles, comp/solo = 40 clips. Do not touch players 04-05. Feed only the first 14 seconds to Basic Pitch 0.4.0 (official TFLite model) and Beat This! final0.

Keep Basic Pitch default onset/frame thresholds (0.5/0.3), use a 50 ms minimum note length, and disable Melodia's inferred-note fallback. Group note onsets within 50 ms of the first onset into one strum; do not merge by transitive chains. Compare grouped onsets to similarly grouped GuitarSet note annotations at a 70 ms tolerance. Also report a classical librosa onset detector. This onset score is a proxy for strum detection; hammer-ons, slides, and string timing complicate the interpretation. Basic Pitch was trained on GuitarSet too.

Use the last complete two-bar window that fits inside each prefix, separately on annotated and predicted grids. Predicted grids require a detected downbeat and a valid tempo; never substitute annotations when prediction fails. The two windows may differ in absolute start time, so preset disagreement combines timing and window-selection effects.

Tap2Drum checkpoint: `https://storage.googleapis.com/magentadata/js/checkpoints/groovae/tap2drum_2bar`. Use Magenta JS 1.23.1, TensorFlow.js 2.8.6 CPU backend, deterministic zero-temperature decoding, 32 sixteenth-note steps, constant tap velocity, and within-step onset timing. Clip the last rounding bin rather than passing a 33rd step. Check for invalid output and tensor leaks.

The first execution stopped at the first empty generated pattern. The completed benchmark counts empty patterns as model failures and continues, without changing model inputs or decoding settings. Hash and record every checkpoint response, then serve those same bytes on runner-local HTTP to both Magenta and TensorFlow.js.

Rank JamMate's existing 18 presets by a deliberately simple drum-pattern similarity: match kick, snare, and cymbal hit positions within half a sixteenth step, weight kick/snare twice the cymbals, and penalize timing differences. Include the application's actual swing scheduling and ghost-hit positions. Velocity/accents, drum timbre, and guitar style are not used in this first ranking. Ties and narrow margins should remain visible. Generated MIDI and event JSON are experimental outputs, not a measure of musical quality.

GuitarSet has no paired target drum accompaniments, so this experiment cannot report groove-selection accuracy. Evaluate generation completion, onset detection, grid availability, preset collapse/ties, and sensitivity to the beat grid. Listening and fresh user recordings are required before deployment. CI CPU times do not predict Safari performance.

## Licensing and artifacts

GuitarSet 1.1.0: Xi et al., CC BY 4.0, DOI 10.5281/zenodo.3371780. Verify both official archives by MD5 on every run. No source audio is included in artifacts. Basic Pitch is Apache-2.0; Magenta JS is Apache-2.0; Beat This! code and weights are MIT. No explicit BeatNet+ license was found in the pinned upstream repository: do not bundle its source or weights into the app without resolving distribution permission. CI downloads it only for this research comparison.

Workflows upload per-track timing metrics, predicted event timestamps, groove inputs/outputs, generated drum MIDI, and dependency versions for 30 days. No training or parameter tuning is performed. Preserve results in a separate results commit after checking run completion.
