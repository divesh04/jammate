"""GuitarSet development-only harmonic periodicity A/B test."""
import csv,json,pathlib,sys,zipfile,io,tempfile,subprocess,collections
import numpy as np
from scipy.io import wavfile
from guitarset import verify,EXPECTED,frames,metadata,score,summarize
ROOT=pathlib.Path(__file__).resolve().parent
OUT=pathlib.Path("harmony-results")
def refs(ann):
    tiers=[a for a in ann["annotations"] if a["namespace"]=="chord"]
    assert len(tiers)==2
    out=[];prev=None
    for v in sorted(tiers[1]["data"],key=lambda v:v["time"]):
        t=float(v["time"])
        if prev is not None and v["value"]!=prev and 2<=t<=14:out.append(t)
        prev=v["value"]
    return out
def match(ref,est,tol):
    i=j=tp=0;err=[]
    while i<len(ref) and j<len(est):
        d=est[j]-ref[i]
        if abs(d)<=tol:tp+=1;err.append(abs(d));i+=1;j+=1
        elif d<0:j+=1
        else:i+=1
    return tp,len(est)-tp,len(ref)-tp,sum(err)*1000
def savecsv(p,rows):
    with p.open("w",newline="") as f:
        w=csv.DictWriter(f,fieldnames=sorted(set().union(*(r.keys() for r in rows))));w.writeheader();w.writerows(rows)
def main():
    archives=pathlib.Path(sys.argv[1]);OUT.mkdir(exist_ok=True);clips=OUT/"clips";clips.mkdir(exist_ok=True)
    for name in EXPECTED:verify(archives/name)
    proc=subprocess.Popen(["node",str(ROOT/"periodicity-eval.cjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
    rows=[];bounds=[];selection=collections.defaultdict(list)
    try:
        with tempfile.TemporaryDirectory() as d,zipfile.ZipFile(archives/"annotation.zip") as az,zipfile.ZipFile(archives/"audio_mono-mic.zip") as wz:
            pcm=pathlib.Path(d)/"clip.f32"
            anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
            audio={pathlib.PurePosixPath(n).stem.removesuffix("_mic"):n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
            assert len(anns)==360 and anns.keys()==audio.keys()
            tracks=[t for t in sorted(anns) if t.split("_")[0] in {"00","01","02","03"}]
            for idx,track in enumerate(tracks):
                ann=json.loads(az.read(anns[track]));player,style,mode,bpm,*_=metadata(track,ann)
                selection[style,mode].append((bpm,player,track))
                rate,raw=wavfile.read(io.BytesIO(wz.read(audio[track])));x=raw[:25*rate]
                if np.issubdtype(x.dtype,np.signedinteger):x=x.astype(np.float32)/float(2**(8*x.dtype.itemsize-1))
                elif np.issubdtype(x.dtype,np.unsignedinteger):x=(x.astype(np.float32)-128)/128
                else:x=x.astype(np.float32)
                pcm.write_bytes(x.astype("<f4").tobytes())
                proc.stdin.write(json.dumps({"file":str(pcm),"input":frames(rate,raw)})+"\n");proc.stdin.flush()
                result=json.loads(proc.stdout.readline());assert "error" not in result,(track,result)
                for method,r in result["r"].items():
                    row=score(track,ann,r);row["method"]=method;rows.append(row)
                ref=refs(ann)
                for method,ev in result["events"].items():
                    est=[e["emitted"] for e in ev if 2<=e["emitted"]<=14]
                    for tol in (.15,.30,.60):
                        tp,fp,fn,err=match(ref,est,tol)
                        bounds.append(dict(track=track,style=style,mode=mode,method=method,tolerance_ms=int(tol*1000),tp=tp,fp=fp,fn=fn,matched_error_ms=err))
                if (idx+1)%30==0:print("Processed",idx+1,flush=True)
            manifest=[]
            for (style,mode),items in sorted(selection.items()):
                slow=min(items);fast=max((x for x in items if x[1]!=slow[1]),default=max(items))
                for bpm,player,track in [slow,fast]:
                    rate,x=wavfile.read(io.BytesIO(wz.read(audio[track])))
                    wavfile.write(clips/(track+".wav"),rate,x[:14*rate])
                    manifest.append(dict(track=track,style=style,mode=mode,bpm=bpm,file=track+".wav"))
            (clips/"manifest.json").write_text(json.dumps(manifest))
    finally:
        proc.stdin.close();proc.wait(timeout=20)
    assert len(rows)==240*5
    methods=sorted({r["method"] for r in rows})
    metrics={m:{mode:summarize([r for r in rows if r["method"]==m and (mode=="all" or r["mode"]==mode)]) for mode in ["all","comp","solo"]} for m in methods}
    def aggregate(rr):
        tp=sum(r["tp"] for r in rr);fp=sum(r["fp"] for r in rr);fn=sum(r["fn"] for r in rr)
        return dict(tp=tp,fp=fp,fn=fn,precision=tp/max(1,tp+fp),recall=tp/max(1,tp+fn),f1=2*tp/max(1,2*tp+fp+fn),matched_mae_ms=sum(r["matched_error_ms"] for r in rr)/max(1,tp))
    boundary={f"{m}_{mode}_{tol}ms":aggregate([r for r in bounds if r["method"]==m and r["tolerance_ms"]==tol and (mode=="all" or r["mode"]==mode)]) for m in ["chroma","tonnetz"] for mode in ["all","comp","solo"] for tol in [150,300,600]}
    base={r["track"]:r for r in rows if r["method"]=="baseline"}
    delta={}
    for m in methods:
        rr=[r for r in rows if r["method"]==m]
        a=[(bool(base[r["track"]].get("within_1")),bool(r.get("within_1"))) for r in rr]
        delta[m]=dict(newly_within_1=sum(y and not x for x,y in a),lost_within_1=sum(x and not y for x,y in a),unchanged=sum(x==y for x,y in a))
    summary=dict(dataset="GuitarSet v1.1.0 CC BY 4.0 doi:10.5281/zenodo.3371780",tempo=metrics,boundaries=boundary,paired=delta)
    (OUT/"periodicity-summary.json").write_text(json.dumps(summary,indent=2));savecsv(OUT/"periodicity-tracks.csv",rows);savecsv(OUT/"tonnetz-boundaries.csv",bounds)
    print("TEMPO OVERALL",json.dumps({m:v["all"] for m,v in metrics.items()},indent=2),flush=True)
    print("PAIRED",json.dumps(delta),flush=True)
    print("CHORDAL BOUNDARIES",json.dumps({k:v for k,v in boundary.items() if "_comp_" in k},indent=2),flush=True)
if __name__=="__main__":main()
