"""GuitarSet CC BY 4.0, 240 development performances; causal 14-second audio clips.
Reference: inferred performed-chord labels, second JAMS chord tier, same segmentation
as leadsheet. This is a proxy for audible harmonic changes, not hand-labeled boundaries.
"""
import pathlib,sys,zipfile,io,json,csv,tempfile,subprocess,collections
import numpy as np
from scipy.io import wavfile
from guitarset import verify,EXPECTED,metadata
ROOT=pathlib.Path(__file__).resolve().parent
def reference(ann):
    tiers=[a for a in ann["annotations"] if a["namespace"]=="chord"]
    assert len(tiers)==2
    prev=None;out=[]
    for v in sorted(tiers[1]["data"],key=lambda v:v["time"]):
        label=v["value"]; t=float(v["time"])
        if prev is not None and label!=prev and 2<=t<=14: out.append(t)
        prev=label
    return out
def score(ref,est,tol):
    ref=sorted(ref);est=sorted(est);i=j=tp=0;errors=[]
    while i<len(ref) and j<len(est):
        d=est[j]-ref[i]
        if abs(d)<=tol:tp+=1;errors.append(abs(d));i+=1;j+=1
        elif d<0:j+=1
        else:i+=1
    return tp,len(est)-tp,len(ref)-tp,errors
def main():
    archives=pathlib.Path(sys.argv[1]); out=pathlib.Path("harmony-results");out.mkdir(exist_ok=True)
    for name in EXPECTED:verify(archives/name)
    proc=subprocess.Popen(["node",str(ROOT/"harmony-eval.cjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
    rows=[];events=[];clips=out/"clips";clips.mkdir(exist_ok=True);sample_count=collections.Counter();selected=[]
    try:
        with tempfile.TemporaryDirectory() as d,zipfile.ZipFile(archives/"annotation.zip") as az,zipfile.ZipFile(archives/"audio_mono-mic.zip") as wz:
            pcm=pathlib.Path(d)/"sample.f32"
            anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
            audio={pathlib.PurePosixPath(n).stem.removesuffix("_mic"):n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
            assert len(anns)==360 and anns.keys()==audio.keys()
            for track in sorted(anns):
                if track.split("_")[0] not in {"00","01","02","03"}:continue
                ann=json.loads(az.read(anns[track]));player,style,mode,bpm,*_=metadata(track,ann)
                rate,x=wavfile.read(io.BytesIO(wz.read(audio[track])));x=x[:14*rate]
                if np.issubdtype(x.dtype,np.signedinteger):x=x.astype(np.float32)/float(2**(8*x.dtype.itemsize-1))
                else:x=x.astype(np.float32)
                pcm.write_bytes(x.astype("<f4").tobytes());proc.stdin.write(json.dumps({"file":str(pcm),"rate":int(rate)})+"\n");proc.stdin.flush()
                result=json.loads(proc.stdout.readline());assert "error" not in result,(track,result)
                ref=reference(ann);events.append({"track":track,"reference":ref,"detectors":result})
                for n,detectors in result.items():
                    for name,ev in detectors.items():
                        # Fair timestamp metric: when the detector can actually emit, not backdated guesses.
                        est=[e.get("emitted",e["time"]) for e in ev if 2<=e.get("emitted",e["time"])<=14]
                        for tol in (.15,.30,.60):
                            tp,fp,fn,err=score(ref,est,tol)
                            rows.append(dict(track=track,style=style,mode=mode,fft=int(n),detector=name,tolerance_ms=int(tol*1000),tp=tp,fp=fp,fn=fn,matched_error_ms=sum(err)*1000,events=len(est),reference=len(ref)))
                key=(style,mode)
                if sample_count[key]<2:
                    wavfile.write(clips/(track+".wav"),rate,np.clip(x*32767,-32768,32767).astype(np.int16))
                    selected.append({"track":track,"style":style,"mode":mode,"bpm":bpm,"file":track+".wav"});sample_count[key]+=1
                if len(events)%30==0:print("Processed",len(events),flush=True)
    finally:
        proc.stdin.close();proc.wait(timeout=20)
    assert len(events)==240
    def aggregate(sub):
        tp=sum(r["tp"] for r in sub);fp=sum(r["fp"] for r in sub);fn=sum(r["fn"] for r in sub)
        return dict(tp=tp,fp=fp,fn=fn,precision=tp/max(1,tp+fp),recall=tp/max(1,tp+fn),f1=2*tp/max(1,2*tp+fp+fn),matched_mae_ms=sum(r["matched_error_ms"] for r in sub)/max(1,tp))
    summary={}
    for n in [2048,4096,8192]:
        for det in ["beatfinder","sustained"]:
            for mode in ["all","comp","solo"]:
                for tol in [150,300,600]:
                    sub=[r for r in rows if r["fft"]==n and r["detector"]==det and r["tolerance_ms"]==tol and (mode=="all" or r["mode"]==mode)]
                    summary[f"{det}_{n}_{mode}_{tol}ms"]=aggregate(sub)
    (out/"summary.json").write_text(json.dumps(summary,indent=2));(out/"events.json").write_text(json.dumps(events));(clips/"manifest.json").write_text(json.dumps(selected))
    with (out/"tracks.csv").open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    print(json.dumps({k:v for k,v in summary.items() if k.endswith("_comp_300ms") or k.endswith("_comp_600ms")},indent=2))
if __name__=="__main__":main()
