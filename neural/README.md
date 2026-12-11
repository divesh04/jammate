# Beat This! + Basic Pitch browser prototype

An optional JamMate experiment: record 14 seconds or choose an audio file,
estimate beats/downbeats with **Beat This! small0**, extract polyphonic note
attacks with **Basic Pitch**, group the attacks into strums, then suggest a
JamMate drum groove on that beat grid. All audio processing stays on-device.

This is a working browser prototype on the research branch. The main Drummer,
MusicVAE, JJazzLab and Tuner pages and the live v0.4.14 deployment are unchanged.
It is not a continuously adapting live follower: analyze a take, then compare
the recording with drums or start a fresh jam. Suggestions use the existing
strum-density/off-beat heuristic, not a learned groove-selection model.

## Build

From the repository root, using Node 22+ and Python 3.13:

```sh
python3 -m venv .venv-neural
.venv-neural/bin/python -m pip install -r benchmark/beatthis-export-requirements.txt
npm ci --prefix benchmark/strum-deps
python3 benchmark/setup-browser-strums.py
.venv-neural/bin/python benchmark/setup-beatthis.py
node benchmark/test-neural-core.mjs
node benchmark/build-neural.mjs
python3 -m http.server 8080 --directory dist
```

Open `http://localhost:8080/neural/`. Do not open index.html with `file://`;
workers and audio recording require HTTP localhost or HTTPS. The generated
`dist/neural` folder is self-contained and can be deployed under `/jammate/neural/`.
No backend or paid API is needed. The export/build steps use the network; the
finished app serves models and runtimes from its own origin, about 27 MB total.
The exported ONNX weights alone are 9,491,771 bytes. Do not commit node_modules,
the downloaded checkpoint, or generated runtime files.

To use already-exported assets:

```sh
node benchmark/build-neural.mjs /path/to/site/neural /path/to/beatthis-assets
```

## Integration

`client.mjs` provides `prepare()`, `analyze(Float32Array)` and `stop()`.
Input must be mono, 22,050 Hz, finite PCM, between 4 and 14 seconds.
`analyze()` returns beats, downbeats, strums with grid positions, BPM, beat/bar
phase, rhythm regularity, and a suggested existing groove. Times are seconds
from the start of the supplied audio. `usable` gates automatic accompaniment;
silence, insufficient rhythm evidence and apparent triple meter are rejected.
That gate is a conservative heuristic, not a calibrated correctness score.

The worker isolates TensorFlow 3 from JamMate's existing Magenta/TensorFlow 2.
Single-threaded ONNX Runtime Web and TensorFlow WASM do not require cross-origin
isolation headers. Analysis is sequential to limit peak memory. Cancel and
timeout terminate the worker immediately; the next request reloads the models.
The client preserves the caller's audio for playback and ignores stale replies.

`capture-worklet.js` collects exactly 14 seconds, averages input channels,
and transfers the recording once. OfflineAudioContext resamples file/mic audio.
Microphone tracks are stopped before inference, on cancel, on navigation, and
when the page goes into the background. Recording also has a 20-second timeout.

## Validation and limits

See [the browser-port results](../benchmark/BEAT-THIS-BROWSER-RESULTS.md).
All 40 public pilot clips have identical browser/Python beat and downbeat
timestamps; worst logit error is 0.000101. Median combined analysis is 1.224 s
for 14 s audio in Chromium 158 on this Mac (excluding initial download).
Cancellation, retry, silent/invalid input, repeated runs, file input and playback
were checked. Basic Pitch tensors remain at 245 between runs. The recording
worklet's sample bounds and stereo averaging were tested at 44.1 and 48 kHz.

The full `final0` checkpoint is not included. This uses the smaller `small0`
checkpoint to reduce download and memory cost. GuitarSet overlaps upstream
training data, so pilot accuracy is not evidence of performance on new players.
No personal recording or actual iPhone/Safari microphone run was validated.
Safari automation was unavailable. Runtime memory/performance on iPhone remains
to be measured before promoting this to the default Drummer path.

The known model weights are downloaded with SHA256 verification. Export runs
ONNX validation and checks numerical parity at several input lengths. For the
40-clip check, prepare the existing public pilot and pass `--pilot` to
`benchmark/export-beatthis.py`; `serve-neural.cjs` exposes the in-browser checks.

Licenses and upstream credits are in [licenses/NOTICE.txt](licenses/NOTICE.txt).
