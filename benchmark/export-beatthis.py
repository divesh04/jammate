"""Export the official small0 checkpoint, its mel bank, and parity fixtures.

Run with beat-this==1.0, torch, onnx, onnxruntime and numpy installed.
The graph accepts 1 x time x 128 log-mel frames (6 border frames each side).
"""
import argparse
import hashlib
import json
from pathlib import Path
import time

import numpy as np
import onnx
import onnxruntime as ort
import torch
from beat_this.inference import load_model, Audio2Beats
from beat_this.preprocessing import LogMelSpect


class ExportModel(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, spect):
        result = self.model(spect)
        return result['beat'], result['downbeat']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--checkpoint', required=True)
    ap.add_argument('--output', required=True)
    ap.add_argument('--pilot', help='Optional prepared GuitarSet pilot for parity checks')
    args = ap.parse_args()
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    checkpoint_digest = hashlib.sha256(Path(args.checkpoint).read_bytes()).hexdigest()
    if checkpoint_digest != '6074be2c4d490c5f6101fcc374a1ec72ae93456e23bb6019783b849f5dc7d47b':
        raise ValueError('This browser export requires the verified official small0 checkpoint.')
    torch.set_num_threads(2)
    model = load_model(args.checkpoint)
    # Do not freeze a length-specific rotary cache into the exported graph.
    for module in model.modules():
        if hasattr(module, 'cache_if_possible'):
            module.cache_if_possible = False
    export = ExportModel(model).eval()
    target = output / 'beat-this-small0.onnx'
    with torch.inference_mode():
        torch.onnx.export(export, (torch.zeros(1, 713, 128),), str(target),
                          input_names=['spect'], output_names=['beat', 'downbeat'],
                          dynamic_axes={'spect': {1: 'time'}, 'beat': {1: 'time'}, 'downbeat': {1: 'time'}},
                          opset_version=17, dynamo=False)
    onnx.checker.check_model(str(target))
    spect = LogMelSpect()
    bank = spect.spect_class.mel_scale.fb.numpy().astype('<f4')
    bank.tofile(output / 'mel-bank.f32')
    spect.spect_class.spectrogram.window.numpy().astype('<f4').tofile(output / 'hann-window.f32')
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    session = ort.InferenceSession(str(target), sess_options=opts, providers=['CPUExecutionProvider'])
    reference = Audio2Beats(args.checkpoint)
    pilot = Path(args.pilot) if args.pilot else None
    clips = json.loads((pilot / 'index.json').read_text())['clips'] if pilot else []
    # Check dynamic lengths even without the optional public dataset.
    dynamic_errors = []
    with torch.inference_mode():
        for frames in (213, 414, 713):
            generator = torch.Generator().manual_seed(frames)
            x = torch.rand(1, frames, 128, generator=generator) * 6
            expected = export(x)
            actual = session.run(None, {'spect': x.numpy()})
            error = max(np.max(np.abs(a - e.numpy())).item() for a, e in zip(actual, expected))
            assert error < .001, (frames, error)
            dynamic_errors.append(error)
    rows = []
    for i, clip in enumerate(clips):
        pcm = np.fromfile(pilot / (clip['track'] + '.f32'), dtype='<f4')
        with torch.inference_mode():
            features = spect(torch.from_numpy(pcm))
            padded = torch.nn.functional.pad(features, (0, 0, 6, 6))[None]
            expected = export(padded)
            actual = session.run(None, {'spect': padded.numpy()})
            delta = max(np.max(np.abs(a - e.numpy())).item() for a, e in zip(actual, expected))
            assert delta < .001, (clip['track'], delta)
            beats, downbeats = reference.frames2beats(expected[0][0, 6:-6], expected[1][0, 6:-6])
        # First and last fixtures cover different content; all logits stay small.
        if i == 0:
            features.numpy().astype('<f4').tofile(output / 'reference-mel.f32')
        rows.append({'track': clip['track'], 'referenceBpm': clip['bpm'], 'mode': clip['mode'],
                     'beats': beats.tolist(), 'downbeats': downbeats.tolist(),
                     'beatLogits': expected[0][0, 6:-6].tolist(),
                     'downbeatLogits': expected[1][0, 6:-6].tolist(), 'onnxMaxAbsoluteError': delta})
        print(json.dumps({'clip': i + 1, 'error': delta}), flush=True)
    if rows:
        (output / 'reference.json').write_text(json.dumps(rows))
    manifest = {'checkpoint': 'small0', 'sampleRate': 22050, 'fps': 50, 'nFFT': 1024,
                'hopLength': 441, 'melBins': 128, 'borderFrames': 6, 'maxSeconds': 14,
                'checkpointSha256': checkpoint_digest,
                'onnxSha256': hashlib.sha256(target.read_bytes()).hexdigest(),
                'modelBytes': target.stat().st_size, 'opset': 17,
                'parityClipCount': len(rows), 'dynamicFrameLengths': [213, 414, 713],
                'maxPythonOnnxError': max([row['onnxMaxAbsoluteError'] for row in rows] + dynamic_errors)}
    (output / 'manifest.json').write_text(json.dumps(manifest, indent=2))
    print(json.dumps(manifest), flush=True)


if __name__ == '__main__':
    main()
