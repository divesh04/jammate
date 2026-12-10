"""Local-only 14s PCM clips and references for the existing 40-track pilot."""
import argparse,hashlib,io,json,pathlib,sys,zipfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from math import gcd
from guitarset import metadata,frames

p=argparse.ArgumentParser();p.add_argument('archives',type=pathlib.Path);p.add_argument('selection',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);a=p.parse_args()
expected={'annotation.zip':'b39b78e63d3446f2e54ddb7a54df9b10','audio_mono-mic.zip':'275966d6610ac34999b58426beb119c3'}
for name,md5 in expected.items():
    with (a.archives/name).open('rb') as f: assert hashlib.file_digest(f,'md5').hexdigest()==md5,name
tracks={c['track'] for c in json.loads(a.selection.read_text())['clips']}
a.out.mkdir(exist_ok=True,parents=True);rows=[]
with zipfile.ZipFile(a.archives/'annotation.zip') as az,zipfile.ZipFile(a.archives/'audio_mono-mic.zip') as wz:
    anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith('.jams') and not pathlib.PurePosixPath(n).name.startswith('._')}
    audio={pathlib.PurePosixPath(n).stem.removesuffix('_mic'):n for n in wz.namelist() if n.endswith('_mic.wav') and not pathlib.PurePosixPath(n).name.startswith('._')}
    for track in sorted(tracks):
        ann=json.loads(az.read(anns[track]));sr,raw=wavfile.read(io.BytesIO(wz.read(audio[track])))
        raw=raw[:14*sr];x=raw.astype(np.float32)
        if np.issubdtype(raw.dtype,np.signedinteger):x/=2**(raw.dtype.itemsize*8-1)
        g=gcd(sr,22050);y=resample_poly(x,22050//g,sr//g).astype('<f4')
        (a.out/(track+'.f32')).write_bytes(y.tobytes())
        replay=frames(sr,raw);(a.out/(track+'-replay.json')).write_text(json.dumps(replay))
        player,style,mode,bpm,beats,downs=metadata(track,ann)
        notes=[float(d['time']) for an in ann['annotations'] if an['namespace']=='note_midi' for d in an['data'] if 0<=d['time']<len(x)/sr]
        groups=[]
        for t in sorted(notes):
            if not groups or t-groups[-1]>.05:groups.append(t)
        rows.append(dict(track=track,mode=mode,style=style,bpm=bpm,seconds=len(y)/22050,onsets=groups,beats=beats.tolist(),downbeats=downs.tolist()))
        print('Prepared',len(rows),track,flush=True)
(a.out/'index.json').write_text(json.dumps({'dataset':'GuitarSet 1.1.0 CC BY 4.0 Xi et al. doi:10.5281/zenodo.3371780','clips':rows},indent=2))
