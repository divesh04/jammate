"""Pinned upstream BeatNet+ inference; reset every clip, deterministic PF.

Prefix batch mode matches the existing benchmark, not a Safari streaming test.
No upstream source or weights are redistributed in JamMate.
"""
import collections
import collections.abc
import importlib
from math import gcd
import numpy as np
from scipy.signal import resample_poly


def load_beatnetplus(model_path):
    for name in ("MutableSequence", "Sequence", "Mapping", "MutableMapping"):
        if not hasattr(collections, name):
            setattr(collections, name, getattr(collections.abc, name))
    import torch
    from BeatNetPlus.model import BeatNetPlusBranch
    from BeatNetPlus.log_spect import LOG_SPECT
    pf = importlib.import_module("BeatNetPlus.particle_filtering_cascade")
    torch.set_num_threads(2)
    model = BeatNetPlusBranch(device="cpu")
    # Fail loudly if checkpoint keys do not match. Upstream uses strict=False.
    model.load_state_dict(torch.load(model_path, map_location="cpu", weights_only=True), strict=True)
    model.eval()

    def infer(audio, sr):
        np.random.seed(12345)
        pf.rng = np.random.default_rng(12345)
        model.reset_hidden()
        g = gcd(sr, 22050)
        audio = resample_poly(audio, 22050 // g, sr // g).astype(np.float32)
        features = LOG_SPECT(sample_rate=22050, win_length=1764, hop_size=441,
                             n_bands=[24], mode="online").process_audio(audio).T
        with torch.inference_mode():
            logits = model.inference_forward(torch.from_numpy(features).unsqueeze(0))[0]
            activations = torch.softmax(logits, dim=0)[:2].numpy().T
        decoder = pf.particle_filter_cascade(beats_per_bar=[], fps=50, plot=[], mode="online")
        events = decoder.process(activations)
        return events[:, 0], events[events[:, 1] == 1, 0]

    return infer, lambda: None
