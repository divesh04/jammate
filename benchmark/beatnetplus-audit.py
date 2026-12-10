"""Check our adapter against the pinned author's inference implementation."""
import io
import json
import pathlib
import sys
import zipfile
import importlib
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from math import gcd
from beatnetplus_backend import load_beatnetplus

archives, model = map(pathlib.Path, sys.argv[1:])
infer, close = load_beatnetplus(model)
from BeatNetPlus.inference import BeatNetPlusInference
pf = importlib.import_module('BeatNetPlus.particle_filtering_cascade')
targets = ['00_BN1-129-Eb_comp', '00_Funk1-114-Ab_comp', '00_Rock1-130-A_solo']
rows = []
with zipfile.ZipFile(archives / 'audio_mono-mic.zip') as z:
    paths = {pathlib.PurePosixPath(n).stem.removesuffix('_mic'): n for n in z.namelist() if n.endswith('_mic.wav') and not pathlib.PurePosixPath(n).name.startswith('._')}
    for name in targets:
        sr, raw = wavfile.read(io.BytesIO(z.read(paths[name])))
        x = raw[:14*sr].astype(np.float32)
        if np.issubdtype(raw.dtype, np.integer): x /= 2**(raw.dtype.itemsize*8-1)
        b, d = infer(x, sr)
        g = gcd(sr, 22050)
        y = resample_poly(x, 22050//g, sr//g).astype(np.float32)
        np.random.seed(12345); pf.rng = np.random.default_rng(12345)
        official = BeatNetPlusInference(str(model), mode='online', inference_model='PF', device='cpu')
        events = official.process(y)
        assert np.array_equal(b, events[:, 0]), (name, 'beat timestamps differ')
        assert np.array_equal(d, events[events[:, 1] == 1, 0]), (name, 'downbeat timestamps differ')
        rows.append({'track': name, 'beats': len(b), 'downbeats': len(d), 'exact_match': True})
close()
out = pathlib.Path('audit-results'); out.mkdir(exist_ok=True)
(out/'parity.json').write_text(json.dumps({'upstream_commit':'bb90eb0a9065b101a4b4c4cb2b2061950266cb4b','common_resampler':True,'rows':rows},indent=2))
print('PARITY', json.dumps(rows))
