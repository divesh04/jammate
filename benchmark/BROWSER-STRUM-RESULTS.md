# Basic Pitch browser integration — 10 December 2026

Implemented a reusable Basic Pitch strum extractor and an isolated Web Worker. It works in a desktop browser, releases temporary tensors after every analysis window, and supports cancellation followed by another analysis. It is research code; JamMate's live app remains v0.4.14.

## What passed

- The extracted frame/onset probabilities match Spotify's JavaScript implementation exactly on the CPU regression sample. The WebAssembly output matches within a maximum absolute difference of 0.0000877.
- The upstream JavaScript analysis retained 38 temporary tensors on the 3.83-second regression sample. The new extractor retained zero across repeated analysis and mid-analysis cancellation.
- A separate browser worker passed three real guitar clips, a repeat, cancellation, and recovery. Retained tensor count stayed at 245 (the loaded model) before and after each complete analysis. Rounded onset-time hashes matched the Node/WebAssembly results.
- Desktop browser inference took 0.743–0.818 seconds for 14-second clips, excluding initial model loading. Median Node/WebAssembly inference on 40 clips was 0.730 seconds. These are Mac results, not iPhone performance measurements.
- Model assets total 916,929 bytes, before the TensorFlow.js/WebAssembly runtime. Source and asset hashes are pinned in `setup-browser-strums.py`.

The worker keeps TensorFlow.js 3 separate from the existing Magenta dependency. It accepts mono 22,050 Hz PCM, groups notes beginning within 50 ms into one strum, and measures accent strength from audio amplitude rather than treating the model's note activation as loudness. It does not request microphone access or upload audio.

The original library's padded framing also hit a TensorFlow.js 3 WebAssembly `Fill` dtype error during testing. Explicit typed-array window preparation avoids that path. CPU parity checks verify that the replacement preserves the model input/output alignment.

## Musical results on the existing 40-clip pilot

Browser-compatible onset detection achieved **F1 0.886**, close to the earlier Python/TFLite result of 0.884. Browser-versus-Python onset matching reached F1 0.997 at a 30 ms tolerance. By playing type, browser onset F1 was 0.861 for strumming and 0.915 for solos.

Replacing the current estimator's spectral novelty signal with a weighted train of these cleaner strum events did **not** improve tempo selection:

- Current v0.4.14 drummer replay: **16/40 within one BPM**, with 37 tempo joins.
- Basic Pitch events fed into the same rhythm estimator: **15/40 within one BPM**, with 40 estimates.
- Beat This! final0 reference on these same clips: **27/40 within one BPM**.

This is a screening comparison: production joins causally within the clipped recording, while the event replacement sees the full 14-second prefix. The event train uses fixed 25 ms Gaussian pulses and the existing estimator unchanged; there was no tuning on labels. All unavailable estimates count as misses. It does not establish that every possible use of neural onsets would fail.

At a Beat This! tempo/phase, the existing groove heuristic suggested funk on 20 clips, half-time on 7, ballad on 6, pop on 4, and rock on 3. These counts are not musical-fit scores; the dataset has no target drum accompaniments. Cleaner strums do not by themselves turn this heuristic into an 18-style classifier.

## Decision

Retain the tested browser extractor for rhythm-feature experiments. Do not replace the live tempo estimator with the tested event-only pipeline. The next engineering target is browser beat/downbeat tracking based on the stronger Beat This! family, followed by groove suggestions conditioned on a reliable beat grid. Automatic style choice still needs separate validation.

GuitarSet appears in Basic Pitch and Beat This! training, so these are diagnostic results with training overlap. The old phone recordings' temporary files were no longer available in this session; their message history was recovered, but their audio was not reanalysed. Fresh attachments are required for that check. No private recordings were uploaded or included in results.

## Reproduction

From the repository root:

```sh
npm install --prefix benchmark/strum-deps --ignore-scripts --no-audit --no-fund
python benchmark/setup-browser-strums.py
python benchmark/prepare-browser-pilot.py /path/to/guitarset ../results/groove-final/inputs.json ../browser-pilot
node benchmark/browser-strum-eval.mjs ../browser-pilot ../browser-strum-cpu-results --cpu --smoke
node benchmark/browser-strum-eval.mjs ../browser-pilot ../browser-strum-results
node benchmark/strum-deps/node_modules/esbuild/bin/esbuild benchmark/basic-pitch-worker.mjs --bundle --platform=browser --format=iife --outfile=../browser-worker-bundle.js
node benchmark/test-browser-worker.cjs --serve
```

The runner also reads `../results/beatthis/events.json` and the prior Python pilot's `../results/groove-final/inputs.json`. Those inputs are included in the downloaded results archive. The preparation script verifies official GuitarSet archives and creates local-only PCM clips; do not commit those clips. Python requires NumPy and SciPy.

Open the printed localhost URL for the actual worker test. The headless option requires Playwright 1.62.1 and a browser installation, with `PLAYWRIGHT_PACKAGE` and optional `CHROME_EXECUTABLE` overrides. Direct Chrome launch failed under this Mac execution environment; the completed browser check used the authorized in-app Chromium 158 browser instead. No iPhone Safari test has been performed.

Production replay is pinned to commit `f75e8c92b52591c3036fe3ebbaaf48a453a2bbaa`. The replay helper supports an optional `JAMMATE_REPLAY_ROOT`, preserving its previous default behavior. Spotify Basic Pitch source is Apache-2.0; attribution and license are included.
