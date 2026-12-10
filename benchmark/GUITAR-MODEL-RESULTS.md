# Guitar model comparison — 10 December 2026

Keep Beat This! as the timing research baseline. Basic Pitch is worth developing as an onset/strum extractor. The tested BeatNet+ models and this Tap2Drum-to-preset pipeline do not justify replacing JamMate's live behavior. The live app remains v0.4.14.

## Timing: 240 GuitarSet prefixes

- Beat This! final0: **67.08% within 1 BPM** (161/240); strumming 85.00%, solo 49.17%. Beat F1 0.788, downbeat F1 0.620, median future beat-grid error 36.8 ms. Median CPU inference 0.336 seconds.
- BeatNet+ non-percussive: **28.75% within 1 BPM** (69/240); strumming 38.33%, solo 19.17%. Beat F1 0.590, downbeat F1 0.222, future-grid error 70.7 ms. Median CPU inference 0.944 seconds.
- BeatNet+ generic-main: **15.83% within 1 BPM** (38/240); strumming 18.33%, solo 13.33%. Beat F1 0.545, downbeat F1 0.180, future-grid error 74.4 ms. Median CPU inference 1.023 seconds.

All three jobs completed with zero inference errors. The fresh Beat This! accuracy and event metrics exactly reproduced the earlier benchmark. Different runners mean speed ratios are approximate. Grid-error medians include only clips where a tempo and future annotations were available; missing estimates count against overall tempo accuracy.

Because BeatNet+ was unexpectedly poor, a separate check compared the adapter's beat and downbeat timestamps with the author's inference class on three clips, using identical resampled audio and random seeds. **All event timestamps matched exactly.** This checks integration, not whether a different decoder or later tuning could improve BeatNet+.

The non-percussive model succeeds on 24 clips where Beat This! misses the one-BPM threshold, but loses on 116 clips where Beat This! succeeds. That suggests possible complementary information; it does not establish a usable way to choose the correct model at runtime.

## Basic Pitch: 40-clip balanced pilot

Against grouped note annotations, Basic Pitch onset F1 was **0.884**, versus **0.816** for the classical onset detector. It produced 300 false positives versus 725, while missing 170 reference events versus 109. This tradeoff favors cleaner inputs, with some loss of recall.

- Strumming only: Basic Pitch F1 **0.859**, classical **0.831**.
- Solo only: Basic Pitch F1 **0.913**, classical **0.799**.

Most of the improvement is on solo playing. Median Basic Pitch inference was 0.394 seconds for a 14-second prefix on the CI CPU, excluding model load. This is not beat detection and does not establish mobile runtime performance.

## Tap2Drum: generation works, automatic preset choice is not ready

Using detected beat grids, **36/40 clips produced a nonempty two-bar drum pattern**. Three produced empty patterns, and one had no usable grid. Two of the 36 nonempty outputs contained only 1 or 3 drum hits across two bars.

Using annotated grids, 36/40 produced nonempty patterns and four were empty. Across both conditions, 72 of 80 cases were nonempty. Median generation time was 0.278 seconds on CI CPU. The downloaded checkpoint files totaled 16,341,818 bytes including configuration and manifest; their hashes are saved with the results.

Among the 32 clips with nonempty output under both grids, the nearest JamMate preset agreed in only **9/32 cases (28.1%)**. The grid conditions can select different two-bar windows, so this is combined sensitivity to timing and window selection. It is not genre accuracy. Median top-two ranking margin was only 0.029, and the ranking currently uses drum timing/density rather than velocity or guitar style.

All 80 case outcomes and every generated note reproduced exactly on the local CPU and the CI CPU. The initial interrupted run was a benchmark-handling issue: it stopped at the first empty output. The completed run counts these model failures without changing inputs or decoding parameters.

## Decision and practical next step

Keep Beat This! for timing experiments; do not substitute the tested BeatNet+ checkpoints/default particle filter. Retain Basic Pitch as a candidate for cleaner strum extraction, then evaluate swing, density, accents, and confidence against the existing presets. Keep automatic changes conservative when the beat grid or preset ranking is uncertain. Treat Tap2Drum as an experimental pattern generator for listening tests, rather than an automatic genre selector.

These data are diagnostic: Beat This! and Basic Pitch were trained on GuitarSet, BeatNet+ training overlap is unverified, and GuitarSet has no target drum accompaniments. No model has been validated here on the user's actual phone microphone or in iPhone Safari. No private recordings were uploaded. BeatNet+ distribution permission remains unresolved, and no upstream code or weights were bundled into the app.

Protocol and implementation details: [GUITAR-GROOVE-MODELS.md](GUITAR-GROOVE-MODELS.md). Machine-readable results: [summary.json](results/guitar-models-2026-12-10/summary.json).

Completed runs: [timing comparison](https://github.com/divesh04/jammate/actions/runs/48499129281), [groove pilot](https://github.com/divesh04/jammate/actions/runs/48500960287), [adapter cross-check](https://github.com/divesh04/jammate/actions/runs/48501511443). Detailed per-clip results, events, generated drum MIDI, dependency versions, and checkpoint hashes are in the run artifacts (30-day retention) and the downloaded results archive.
