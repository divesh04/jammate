# Beat This! + Basic Pitch browser port — December 10, 2026

**Working prototype:** Beat This! small0 and Basic Pitch run sequentially in a
dedicated browser worker. The new `neural/` page records 14 seconds or accepts an
audio file, displays the detected beat grid and strums, suggests one of the
existing grooves, and can play drums alongside the take or on their own.
The live JamMate v0.4.14 app is unchanged; this is an optional research build.

## What was verified

- Exported official Beat This! small0 to float32 ONNX, opset 17, dynamic time
  dimension. No quantization or retraining. Exported model: 9,491,771 bytes.
- Preserved upstream centered/reflected STFT, periodic Hann, magnitude
  normalization, Slaney mel bank, log scaling, six-frame borders and minimal
  peak decoding. First-clip JavaScript/Python mel error: 0.0000293 maximum.
- Python ONNX vs PyTorch on 40 public 14-second guitar clips: maximum logit
  error 0.0000707. Additional dynamic-length parity checks passed.
- **Actual browser execution**, Chromium 158 on Mac: all 40 clips produced
  exactly the same beat and downbeat timestamps as Python. Maximum raw logit
  error 0.000100375 (test limit 0.001).
- Median Beat This! inference including JS frontend: **0.483 s**.
  Median Basic Pitch inference: **0.737 s**. Median combined analysis: **1.224 s**.
  Initial local-asset model loading: 0.641 s, not an internet-download measure.
- Basic Pitch tensor count stayed at 245 before/after inference. Repeated
  output, cancellation during Beat This!, fresh-worker recovery, invalid input,
  and silence rejection passed. A main-thread heartbeat continued throughout.
- Audio-file decoding/resampling, results rendering, take+drums playback, Stop,
  and the narrow layout were exercised in the app. No browser console errors
  appeared during playback. This verifies scheduling/UI behavior, not a
  subjective assessment of groove quality.
- Unit checks cover peak ties, strict logit threshold, downbeat snapping,
  grid/strum alignment, insufficient evidence, triple-meter rejection,
  44.1/48 kHz recording length and stereo averaging, worker busy handling,
  cancellation, stale replies, timeout and worker-error cleanup.

## Timing and groove behavior

On this 40-clip pilot, small0 estimates are within 1 BPM of the filename tempo
on 29/40 clips. The existing production replay scored 16/40 and the earlier
full final0 run scored 27/40 on this subset. This does **not** establish small0
as the more accurate model: the larger 240-clip experiment favored final0,
and GuitarSet overlaps Beat This! training data.

The prototype's conservative rhythm gate permits automatic accompaniment on
33/40 clips. It can reject a correct estimate or accept an incorrect one; it
is a heuristic rather than a calibrated confidence model. Tempo half/double
controls and manual groove choice remain available for usable takes.

Beat This! supplies tempo and phase. Basic Pitch strums supply attack density,
off-beat emphasis and measured PCM accent strength. The existing JamMate
groove heuristic chooses a starting preset. No trained groove-ranking model
or new proof of musical suitability is claimed.

## Remaining validation

This is tested in desktop Chromium, not on an iPhone. Safari automation access
was unavailable, so no Safari result is claimed. Actual microphone recording
was not exercised with a user's device; the capture processor itself was
tested with simulated audio blocks. No personal recordings were available.

Single-threaded WASM avoids a COOP/COEP requirement, but mobile memory and
thermal limits still need measurement. A Node WASM smoke run used about
466 MB process RSS; that includes the process/runtime and is not an iPhone
memory measurement. The prototype caps input at 14 seconds, runs inference
sequentially, stops the microphone before analysis, and terminates workers on
cancel/timeout. It does not continuously follow a live guitar performance.

## Reproduction and provenance

Build instructions: [neural/README.md](../neural/README.md).
Machine-readable [summary](results/beatthis-browser-2026-12-10/summary.json) and
[per-clip results](results/beatthis-browser-2026-12-10/cases.json).

- [Beat This! upstream](https://github.com/CPJKU/beat_this), MIT, `beat-this==1.0`.
- small0 checkpoint SHA256:
  `6074be2c4d490c5f6101fcc374a1ec72ae93456e23bb6019783b849f5dc7d47b`.
- Exported ONNX SHA256:
  `78eaac5e10ed2eb30fcba6cab0ac97f2ec202f0897252b2cca3bcdeb7b238627`.
- [Basic Pitch TypeScript](https://github.com/spotify/basic-pitch-ts), 1.0.1,
  model pinned to commit `2d498f82b61c71898edf0e8dd661b99076676c8b`.
- ONNX Runtime Web 1.31.1; TensorFlow.js/WASM 3.21.0, isolated from Magenta.
- [GuitarSet 1.1.0](https://doi.org/10.5281/zenodo.3371780), Xi et al., CC BY 4.0.
  Same balanced 40-clip player 00–03 pilot as the previous strum experiment.
