"""Pretrained beat inference on the first 14 seconds of GuitarSet.
No audio is included in results. Published weights are not retrained.
"""
import argparse,collections,collections.abc,csv,hashlib,io,json,pathlib,subprocess,tempfile,time,zipfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from math import gcd
from guitarset import metadata
ROOT=pathlib.Path(__file__).resolve().parent
def verify(p,expected):
    h=hashlib.md5()
    with p.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""):h.update(b)
    assert h.hexdigest()==expected,(p,h.hexdigest())
def match(ref,est,tol=.07):
    i=j=tp=0
    while i<len(ref) and j<len(est):
        d=est[j]-ref[i]
        if abs(d)<=tol:tp+=1;i+=1;j+=1
        elif d<0:j+=1
        else:i+=1
    return tp,len(est)-tp,len(ref)-tp
def estimate(beats):
    if len(beats)<5:return None
    intervals=np.diff(beats)
    p=float(np.median(intervals))
    if not .2<=p<=1.5:return None
    # Robust aggregate period from predicted beat intervals, no reference labels.
    good=intervals[np.abs(intervals-p)<=.20*p]
    if len(good)<3:return None
    return 60/float(np.mean(good))
def pcm(x):
    if np.issubdtype(x.dtype,np.signedinteger):return x.astype(np.float32)/float(2**(x.dtype.itemsize*8-1))
    if np.issubdtype(x.dtype,np.unsignedinteger):return (x.astype(np.float32)-128)/128
    return x.astype(np.float32)
def load(method,model_path):
    if method.startswith("beatnetplus-"):
        from beatnetplus_backend import load_beatnetplus
        return load_beatnetplus(model_path)
    if method.startswith("beatthis-"):
        import torch
        torch.set_num_threads(2)
        from beat_this.inference import Audio2Beats
        model=Audio2Beats(checkpoint_path=method.split("-",1)[1],device="cpu",dbn=False)
        return lambda x,sr:model(x,sr),lambda:None
    if method=="madmom":
        # Legacy API compatibility with Python 3.11 / numpy 1.23.
        for name in ("MutableSequence","Sequence","Mapping","MutableMapping"):
            if not hasattr(collections,name):setattr(collections,name,getattr(collections.abc,name))
        from madmom.features.beats import RNNBeatProcessor,DBNBeatTrackingProcessor
        rnn=RNNBeatProcessor();dbn=DBNBeatTrackingProcessor(fps=100)
        def infer(x,sr):
            from madmom.audio.signal import Signal
            return dbn(rnn(Signal(x,sample_rate=sr))),[]
        return infer,lambda:None
    if method=="beatnet":
        p=subprocess.Popen(["node",str(ROOT/"beatnet-eval.mjs"),str(model_path)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
        ready=json.loads(p.stdout.readline());assert ready.get("ready"),ready
        d=tempfile.TemporaryDirectory();f=pathlib.Path(d.name)/"audio.f32"
        def infer(x,sr):
            g=gcd(sr,22050);x=resample_poly(x,22050//g,sr//g).astype("<f4")
            f.write_bytes(x.tobytes());p.stdin.write(json.dumps({"file":str(f)})+"\n");p.stdin.flush()
            r=json.loads(p.stdout.readline());assert "error" not in r,r
            return r["beats"],r["downbeats"]
        def close():p.stdin.close();p.wait(timeout=30);d.cleanup()
        return infer,close
    raise ValueError(method)
def summarize(rows):
    good=[r for r in rows if r.get("estimated_bpm") is not None]
    def median(k):
        a=[r[k] for r in rows if r.get(k) is not None];return float(np.median(a)) if a else None
    def f1(prefix):
        tp=sum(r.get(prefix+"_tp",0) for r in rows);fp=sum(r.get(prefix+"_fp",0) for r in rows);fn=sum(r.get(prefix+"_fn",0) for r in rows)
        return 2*tp/max(1,2*tp+fp+fn) if tp+fp+fn else None
    return dict(n=len(rows),estimates=len(good),errors=sum(bool(r.get("error")) for r in rows),within_1_pct_all=100*sum(r.get("within_1",False) for r in rows)/len(rows),within_05_pct_all=100*sum(r.get("within_05",False) for r in rows)/len(rows),octave_error_pct_estimated=100*sum(r["octave_error"] for r in good)/len(good) if good else None,median_abs_error_bpm=median("abs_error"),beat_f1=f1("beat"),downbeat_f1=f1("downbeat"),median_future_grid_mae_ms=median("grid_mae_ms"),median_inference_seconds=median("inference_seconds"))
def main():
    p=argparse.ArgumentParser();p.add_argument("archives",type=pathlib.Path);p.add_argument("method");p.add_argument("--model",type=pathlib.Path);a=p.parse_args()
    for name,checksum in {"annotation.zip":"b39b78e63d3446f2e54ddb7a54df9b10","audio_mono-mic.zip":"275966d6610ac34999b58426beb119c3"}.items():verify(a.archives/name,checksum)
    out=pathlib.Path("pretrained-results");out.mkdir(exist_ok=True)
    infer,close=load(a.method,a.model)
    rows=[];events={}
    try:
        with zipfile.ZipFile(a.archives/"annotation.zip") as az,zipfile.ZipFile(a.archives/"audio_mono-mic.zip") as wz:
            anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
            audio={pathlib.PurePosixPath(n).stem.removesuffix("_mic"):n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
            assert len(anns)==360 and anns.keys()==audio.keys()
            for track in sorted(anns):
                if track.split("_")[0] not in {"00","01","02","03"}:continue
                ann=json.loads(az.read(anns[track]));player,style,mode,ref,bt,dt=metadata(track,ann)
                sr,raw=wavfile.read(io.BytesIO(wz.read(audio[track])))
                x=pcm(raw[:14*sr]);duration=len(x)/sr
                row=dict(track=track,style=style,mode=mode,reference_bpm=ref,clip_seconds=duration)
                b_ref=bt[(bt>=0)&(bt<duration)];d_ref=dt[(dt>=0)&(dt<duration)]
                try:
                    t=time.perf_counter();b,d=infer(x,sr);row["inference_seconds"]=time.perf_counter()-t
                    b=np.asarray(b,dtype=float);d=np.asarray(d,dtype=float)
                    b=np.unique(b[np.isfinite(b)&(b>=0)&(b<duration)]);d=np.unique(d[np.isfinite(d)&(d>=0)&(d<duration)])
                    events[track]={"beats":b.tolist(),"downbeats":d.tolist()}
                    est=estimate(b);row["estimated_bpm"]=est
                    for name,ref_events,pred in [("beat",b_ref,b),("downbeat",d_ref,d)]:
                        if name=="downbeat" and a.method=="madmom":continue
                        tp,fp,fn=match(ref_events,pred);row.update({name+"_tp":tp,name+"_fp":fp,name+"_fn":fn})
                    if est is not None:
                        e=abs(est-ref);row.update(abs_error=e,within_1=e<=1,within_05=e<=.5,octave_error=any(abs(est/ref-k)<.05*k for k in (.5,2)))
                        period=60/est;future=bt[(bt>=duration)&(bt<duration+8)]
                        if len(future):row["grid_mae_ms"]=float(np.mean(np.abs((future-b[-1]+period/2)%period-period/2))*1000)
                except Exception as e:
                    row["error"]=repr(e);row["beat_fn"]=len(b_ref)
                    if a.method!="madmom":row["downbeat_fn"]=len(d_ref)
                    if len(rows)<3:print("Inference error",track,repr(e),flush=True)
                rows.append(row)
                if len(rows)%30==0:print("Processed",len(rows),a.method,flush=True)
    finally:close()
    assert len(rows)==240
    summary=dict(method=a.method,dataset="GuitarSet CC BY 4.0 doi:10.5281/zenodo.3371780",training_overlap="known possible overlap" if a.method in ("beatthis-small0","beatthis-final0") else "not independently verified",overall=summarize(rows),by_mode={m:summarize([r for r in rows if r["mode"]==m]) for m in ["comp","solo"]})
    (out/"summary.json").write_text(json.dumps(summary,indent=2));print("SUMMARY",json.dumps(summary,indent=2),flush=True)
    (out/"events.json").write_text(json.dumps(events))
    with (out/"tracks.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=sorted(set().union(*(r.keys() for r in rows))));w.writeheader();w.writerows(rows)
    if all(r.get("error") for r in rows):raise RuntimeError("All inference calls failed")
if __name__=="__main__":main()
