"""Benchmark GuitarSet v1.1.0; read only verified local ZIP archives, no audio extraction.
Causal Blackman FFT (1024), 60-Hz frames, production JavaScript detect()/maybeJoin().
No microphone DSP simulation; no annotation-derived inputs to the estimator.
"""
import argparse, csv, hashlib, io, json, pathlib, re, subprocess, zipfile
import numpy as np
from scipy.io import wavfile

EXPECTED={"annotation.zip":"b39b78e63d3446f2e54ddb7a54df9b10","audio_mono-mic.zip":"275966d6610ac34999b58426beb119c3"}
ROOT=pathlib.Path(__file__).resolve().parent
STYLE={"Rock":{"rock","hardrock","pop","halftime","punk"},"Funk":{"funk"},"Jazz":{"jazz","shuffle","blues"},"BN":{"bossa","latin"},"SS":{"ballad","country","pop"}}
def verify(path):
    with path.open("rb") as f: digest=hashlib.file_digest(f,"md5").hexdigest()
    if digest!=EXPECTED[path.name]: raise ValueError("Checksum mismatch: "+path.name)
def frames(rate,x):
    if x.ndim!=1: raise ValueError("Expected mono microphone audio")
    if np.issubdtype(x.dtype,np.signedinteger): x=x.astype(np.float64)/float(2**(8*x.dtype.itemsize-1))
    elif np.issubdtype(x.dtype,np.unsignedinteger): x=(x.astype(float)-128)/128
    else: x=x.astype(float)
    n=1024; i=np.arange(n); win=.42-.5*np.cos(2*np.pi*i/n)+.08*np.cos(4*np.pi*i/n)
    lo=max(1,int(np.ceil(100*n/rate))); hi=min(511,int(np.floor(4500*n/rate)))
    out=[]
    for k in range(1,int(min(25,len(x)/rate)*60)+1):
        end=round(k*rate/60); segment=x[max(0,end-n):end]; segment=np.pad(segment,(n-len(segment),0))
        db=20*np.log10(np.maximum(1e-12,np.abs(np.fft.rfft(segment*win))/n))
        out.append({"t":end/rate,"rms":float(np.sqrt(np.mean(segment**2))),"db":db[lo:hi+1].round(4).tolist()})
    return {"rate":int(rate),"lo":lo,"frames":out}
def metadata(track,annotation):
    player,styletempo,mode=track.split("_")[:3]
    style,bpm,_=styletempo.split("-",2); style=style[:-1]
    beats=next(a["data"] for a in annotation["annotations"] if a["namespace"]=="beat_position")
    times=np.array([float(b["time"]) for b in beats]); down=np.array([float(b["time"]) for b in beats if int(b["value"]["position"])==1])
    return player,style,mode,float(bpm),times,down
def score(track,ann,r):
    player,style,mode,ref,beats,down=metadata(track,ann)
    row={"track":track,"split":"development" if player in {"00","01","02","03"} else "held-out","player":player,"style":style,"mode":mode,"reference_bpm":ref}
    j=r.get("joined")
    if not j: return dict(row,joined=False,error=r.get("error","no automatic join"))
    est=j["bpm"]; err=abs(est-ref); octave=any(abs(est/ref-k)<.05*k for k in (.5,2))
    start=j["firstBeat"]; period=60/est
    future=beats[(beats>=start)&(beats<start+8)]
    # Distances to the predicted beat grid; excludes annotated beats before first drum hit.
    phase_error=np.abs((future-start+period/2)%period-period/2) if len(future) else []
    eligible_down=down[(down>=start)&(down<start+8)]
    down_err=np.abs((eligible_down-start+2*period)%(4*period)-2*period) if len(eligible_down) else []
    return dict(row,joined=True,reliable=j["reliable"],estimated_bpm=est,absolute_error_bpm=err,within_1=err<=1,within_05=err<=.5,octave_error=octave,
        join_seconds=j["time"],learning_seconds=j["time"]-j["learnAt"],groove=j["groove"],genre_compatible=j["groove"] in STYLE[style] if style in STYLE else None,
        beat_grid_mae_ms=float(np.mean(phase_error)*1000) if len(phase_error) else None,downbeat_mae_ms=float(np.mean(down_err)*1000) if len(down_err) else None,
        drift_30s_ms=30000*abs(est/ref-1))
def summarize(rows):
    joined=[r for r in rows if r["joined"]]; reliable=[r for r in joined if r["reliable"]]
    def median(k,rs): 
        a=[r[k] for r in rs if r.get(k) is not None]; return float(np.median(a)) if a else None
    return {"n":len(rows),"joined":len(joined),"reliable":len(reliable),"within_1_pct_all":100*sum(r["within_1"] for r in joined)/len(rows),"within_05_pct_all":100*sum(r["within_05"] for r in joined)/len(rows),
      "octave_error_pct_joined":100*sum(r["octave_error"] for r in joined)/len(joined) if joined else None,"median_abs_error_bpm":median("absolute_error_bpm",joined),
      "median_beat_grid_mae_ms":median("beat_grid_mae_ms",joined),"median_downbeat_mae_ms":median("downbeat_mae_ms",joined),"median_drift_30s_ms":median("drift_30s_ms",joined),
      "median_learning_seconds":median("learning_seconds",joined),"compatible_groove_pct_joined":100*np.mean([r["genre_compatible"] for r in joined if r["genre_compatible"] is not None]) if any(r.get("genre_compatible") is not None for r in joined) else None}
def main():
    p=argparse.ArgumentParser();p.add_argument("archives",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path,default=pathlib.Path("benchmark-results"));p.add_argument("--split",choices=["development","held-out","all"],default="development");a=p.parse_args()
    for name in EXPECTED: verify(a.archives/name)
    proc=subprocess.Popen(["node",str(ROOT/"replay.cjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
    rows=[]
    try:
        with zipfile.ZipFile(a.archives/"annotation.zip") as az,zipfile.ZipFile(a.archives/"audio_mono-mic.zip") as wz:
            anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
            audio={pathlib.PurePosixPath(n).stem.removesuffix("_mic"):n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
            assert len(anns)==360 and len(audio)==360 and anns.keys()==audio.keys(),(len(anns),len(audio),list(anns.keys()-audio.keys())[:5])
            for track in sorted(anns):
                player=track.split("_")[0]; split="development" if player in {"00","01","02","03"} else "held-out"
                if a.split!="all" and split!=a.split: continue
                ann=json.loads(az.read(anns[track])); rate,x=wavfile.read(io.BytesIO(wz.read(audio[track])))
                proc.stdin.write(json.dumps(frames(rate,x))+"\n");proc.stdin.flush()
                r=json.loads(proc.stdout.readline())
                if r.get("error"): raise RuntimeError(track+": "+r["error"])
                rows.append(score(track,ann,r))
                if len(rows)%30==0: print("Processed",len(rows),flush=True)
    finally:
        proc.stdin.close(); proc.wait(timeout=20)
    assert len(rows)=={"development":240,"held-out":120,"all":360}[a.split]
    a.out.mkdir(parents=True,exist_ok=True)
    fields=sorted(set().union(*(r.keys() for r in rows)))
    with (a.out/"tracks.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)
    summary={"dataset":"GuitarSet 1.1.0 CC BY 4.0 (Xi et al. 2018), DOI 10.5281/zenodo.3371780","split":a.split,"overall":summarize(rows),"by_style":{s:summarize([r for r in rows if r["style"]==s]) for s in sorted({r["style"] for r in rows})},"by_mode":{s:summarize([r for r in rows if r["mode"]==s]) for s in sorted({r["mode"] for r in rows})}}
    (a.out/"summary.json").write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if __name__=="__main__": main()
