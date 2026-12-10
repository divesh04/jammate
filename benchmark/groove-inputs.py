"""Prepare a fixed, balanced 40-clip pilot. No private audio or audio artifacts.

One alphabetically first clip per player/style/mode, players 00-03 only.
Onset F1 is a note-annotation proxy, NOT a measure of accompaniment quality.
"""
import argparse
import importlib.util
import io
import json
import pathlib
import tempfile
import time
import zipfile
import numpy as np
from scipy.io import wavfile
from guitarset import metadata

ROOT = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("pretrained", ROOT / "pretrained-eval.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def group_onsets(times, window=0.05):
    """Collapse strings into strums; window anchored at first note, not chained."""
    grouped = []
    for t in sorted(float(t) for t in times):
        if not grouped or t - grouped[-1] > window:
            grouped.append(t)
    return grouped


def grid(bpm, downs, duration):
    if bpm is None or not 35 <= bpm <= 220:
        return None
    bar_seconds = 240 / bpm
    starts = [float(d) for d in downs if d >= 0 and d + 2 * bar_seconds <= duration]
    return {"bpm": float(bpm), "start": starts[-1], "seconds": 2 * bar_seconds} if starts else None


def main():
    import librosa
    import torch
    from beat_this.inference import Audio2Beats
    from basic_pitch.inference import Model, predict
    from basic_pitch import build_icassp_2022_model_path, FilenameSuffix
    p = argparse.ArgumentParser()
    p.add_argument("archives", type=pathlib.Path)
    a = p.parse_args()
    for name, checksum in {"annotation.zip": "b39b78e63d3446f2e54ddb7a54df9b10", "audio_mono-mic.zip": "275966d6610ac34999b58426beb119c3"}.items():
        base.verify(a.archives / name, checksum)
    torch.set_num_threads(2)
    beat_model = Audio2Beats(checkpoint_path="final0", device="cpu", dbn=False)
    pitch_model = Model(build_icassp_2022_model_path(FilenameSuffix.tflite))
    out = pathlib.Path("groove-results")
    out.mkdir(exist_ok=True)
    rows, seen = [], set()
    with zipfile.ZipFile(a.archives / "annotation.zip") as az, zipfile.ZipFile(a.archives / "audio_mono-mic.zip") as wz, tempfile.TemporaryDirectory() as td:
        anns = {pathlib.PurePosixPath(n).stem: n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
        audio = {pathlib.PurePosixPath(n).stem.removesuffix("_mic"): n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
        assert len(anns) == 360 and anns.keys() == audio.keys()
        for track in sorted(anns):
            ann = json.loads(az.read(anns[track]))
            player, style, mode, ref_bpm, bt, dt = metadata(track, ann)
            key = (player, style, mode)
            if player not in {"00", "01", "02", "03"} or key in seen:
                continue
            seen.add(key)
            sr, raw = wavfile.read(io.BytesIO(wz.read(audio[track])))
            x = base.pcm(raw[:14 * sr])
            duration = len(x) / sr
            path = pathlib.Path(td) / "clip.wav"
            wavfile.write(path, sr, x)
            t = time.perf_counter()
            _, _, notes = predict(path, pitch_model, minimum_note_length=50, melodia_trick=False)
            pitch_seconds = time.perf_counter() - t
            onsets = group_onsets(n[0] for n in notes if 0 <= n[0] < duration)
            reference = group_onsets(d["time"] for an in ann["annotations"] if an["namespace"] == "note_midi" for d in an["data"] if 0 <= d["time"] < duration)
            assert reference, "Missing note annotations: " + track
            # Classical onset detector is a cheap comparator; same audio prefix.
            flux = librosa.onset.onset_detect(y=x, sr=sr, hop_length=256, units="time")
            spectral = group_onsets(flux)
            b, d = beat_model(x, sr)
            b = np.asarray(b); d = np.asarray(d)
            b = b[(b >= 0) & (b < duration)]
            d = d[(d >= 0) & (d < duration)]
            rows.append(dict(track=track, player=player, style=style, mode=mode, duration=duration,
                             pitch_seconds=pitch_seconds, note_count=len(notes), onsets=onsets,
                             onset_score=dict(basic_pitch=base.match(reference, onsets, .07), spectral=base.match(reference, spectral, .07)),
                             grids=dict(oracle=grid(ref_bpm, dt, duration), predicted=grid(base.estimate(b), d, duration))))
            print("PREPARED", len(rows), track, "strums", len(onsets), flush=True)
    assert len(rows) == 40, len(rows)
    result = dict(protocol="40 clips: first alphabetically per player(00-03)/style/mode; first14s; grouping50ms; onset tolerance70ms",
                  warning="GuitarSet training overlap in Basic Pitch and Beat This; onset score is a proxy; no paired drum labels", clips=rows)
    (out / "inputs.json").write_text(json.dumps(result, indent=2))
    scores = {}
    for detector in ("basic_pitch", "spectral"):
        tp, fp, fn = np.sum([r["onset_score"][detector] for r in rows], axis=0)
        scores[detector] = dict(tp=int(tp), fp=int(fp), fn=int(fn), f1=float(2*tp/max(1,2*tp+fp+fn)))
    print("ONSET_SUMMARY", json.dumps(dict(n=len(rows), scores=scores, median_pitch_seconds=float(np.median([r["pitch_seconds"] for r in rows])))), flush=True)


if __name__ == "__main__":
    main()
