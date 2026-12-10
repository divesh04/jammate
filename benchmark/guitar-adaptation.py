"""Frozen-backbone guitar-specific head fine-tuning of Beat This! (MIT).
180 training tracks (players 00-02), 60 validation tracks (03).
Players 04-05 are never read. Initial weights may already contain GuitarSet.
"""
import argparse,copy,csv,hashlib,io,json,pathlib,random,time,zipfile
import numpy as np
import torch
from torch.nn import functional as F
from scipy.io import wavfile
from beat_this.inference import Audio2Beats,load_checkpoint
import importlib.util
spec=importlib.util.spec_from_file_location("metrics",pathlib.Path(__file__).with_name("pretrained-eval.py"))
metrics=importlib.util.module_from_spec(spec);spec.loader.exec_module(metrics)
from guitarset import metadata
def targets(n,times):
    y=torch.zeros(n)
    for t in times:
        k=round(float(t)*50)
        if 0<=k<n:y[k]=1
    return y
def batch_loss(logits,y):
    # Tolerance-aware max pooling on positives and exclusion zone for negatives.
    pred=F.max_pool1d(logits.reshape(1,1,-1),3,1,1).reshape(-1)
    near=F.max_pool1d(y.reshape(1,1,-1),5,1,2).reshape(-1)
    positive=y>0;negative=near==0
    loss=F.softplus(-pred[positive]).mean() if positive.any() else logits.sum()*0
    if negative.any():loss=loss+F.softplus(logits[negative]).mean()
    return loss
def predict(head,feature,post,duration):
    with torch.no_grad():
        p=head(feature)
        b,d=post(p["beat"][0],p["downbeat"][0])
    return np.asarray(b)[np.asarray(b)<duration],np.asarray(d)[np.asarray(d)<duration]
def evaluate(head,items,post):
    rows=[]
    for item in items:
        b,d=predict(head,item["feature"],post,item["duration"])
        row=dict(track=item["track"],style=item["style"],mode=item["mode"],reference_bpm=item["ref"])
        for name,ref,pred in [("beat",item["beats"],b),("downbeat",item["down"],d)]:
            tp,fp,fn=metrics.match(ref,pred);row.update({name+"_tp":tp,name+"_fp":fp,name+"_fn":fn})
        est=metrics.estimate(b);row["estimated_bpm"]=est
        if est is not None:
            err=abs(est-item["ref"]);row.update(abs_error=err,within_1=err<=1,within_05=err<=.5,octave_error=any(abs(est/item["ref"]-k)<.05*k for k in (.5,2)))
            p=60/est;future=item["future"]
            if len(future):row["grid_mae_ms"]=float(np.mean(np.abs((future-b[-1]+p/2)%p-p/2))*1000)
        rows.append(row)
    return metrics.summarize(rows),rows
def main():
    p=argparse.ArgumentParser();p.add_argument("archives",type=pathlib.Path);p.add_argument("checkpoint");p.add_argument("--epochs",type=int,default=12);a=p.parse_args()
    torch.manual_seed(2026);random.seed(2026);torch.set_num_threads(2)
    for name,checksum in {"annotation.zip":"b39b78e63d3446f2e54ddb7a54df9b10","audio_mono-mic.zip":"275966d6610ac34999b58426beb119c3"}.items():metrics.verify(a.archives/name,checksum)
    detector=Audio2Beats(checkpoint_path=a.checkpoint,device="cpu",dbn=False);model=detector.model.eval()
    for param in model.parameters():param.requires_grad_(False)
    head=model.task_heads
    for param in head.parameters():param.requires_grad_(True)
    train=[];val=[]
    with zipfile.ZipFile(a.archives/"annotation.zip") as az,zipfile.ZipFile(a.archives/"audio_mono-mic.zip") as wz:
        anns={pathlib.PurePosixPath(n).stem:n for n in az.namelist() if n.endswith(".jams") and not pathlib.PurePosixPath(n).name.startswith("._")}
        audio={pathlib.PurePosixPath(n).stem.removesuffix("_mic"):n for n in wz.namelist() if n.endswith("_mic.wav") and not pathlib.PurePosixPath(n).name.startswith("._")}
        assert len(anns)==360 and anns.keys()==audio.keys()
        for track in sorted(anns):
            if track.split("_")[0] not in {"00","01","02","03"}:continue
            ann=json.loads(az.read(anns[track]));player,style,mode,ref,bt,dt=metadata(track,ann)
            sr,raw=wavfile.read(io.BytesIO(wz.read(audio[track])))
            x=metrics.pcm(raw[:14*sr]);duration=len(x)/sr
            with torch.no_grad():
                spect=detector.signal2spect(x,sr)
                # Same six-frame edge padding used by upstream inference for short clips.
                padded=F.pad(spect,(0,0,6,6)).unsqueeze(0)
                feature=model.transformer_blocks(model.frontend(padded))[:,6:-6,:].detach().cpu()
            assert feature.shape[1]==spect.shape[0] and torch.isfinite(feature).all()
            b=bt[(bt>=0)&(bt<duration)];d=dt[(dt>=0)&(dt<duration)]
            item=dict(track=track,style=style,mode=mode,ref=ref,duration=duration,feature=feature,beats=b,down=d,future=bt[(bt>=duration)&(bt<duration+8)])
            if player=="03":val.append(item)
            else:
                item["yb"]=targets(feature.shape[1],b);item["yd"]=targets(feature.shape[1],d);train.append(item)
            if (len(train)+len(val))%30==0:print("Cached",len(train)+len(val),flush=True)
    assert len(train)==180 and len(val)==60
    assert not set(t["track"] for t in train)&set(t["track"] for t in val)
    baseline,base_rows=evaluate(head,val,detector.frames2beats)
    # Reproduce the baseline API on the cached representation, then adapt head only.
    def objective(m):return .5*m["within_1_pct_all"]/100+.25*m["beat_f1"]+.25*m["downbeat_f1"]
    best=objective(baseline);best_epoch=0;best_weights=copy.deepcopy(head.state_dict());history=[dict(epoch=0,validation=baseline,objective=best)]
    optimizer=torch.optim.AdamW(head.parameters(),lr=2e-4,weight_decay=1e-3)
    initial=copy.deepcopy(head.state_dict())
    for epoch in range(1,a.epochs+1):
        random.shuffle(train);head.train();optimizer.zero_grad();losses=[]
        for i,t in enumerate(train):
            pred=head(t["feature"])
            loss=batch_loss(pred["beat"][0],t["yb"])+batch_loss(pred["downbeat"][0],t["yd"])
            # Small trust-region penalty against drifting from pretrained head.
            loss=loss+.01*sum((v-initial[k]).square().mean() for k,v in head.named_parameters())
            (loss/6).backward();losses.append(float(loss.detach()))
            if (i+1)%6==0 or i+1==len(train):
                torch.nn.utils.clip_grad_norm_(head.parameters(),1.0);optimizer.step();optimizer.zero_grad()
        head.eval();m,_=evaluate(head,val,detector.frames2beats);obj=objective(m)
        history.append(dict(epoch=epoch,train_loss=float(np.mean(losses)),validation=m,objective=obj))
        print("EPOCH",json.dumps(history[-1]),flush=True)
        if obj>best+1e-8:best=obj;best_epoch=epoch;best_weights=copy.deepcopy(head.state_dict())
    head.load_state_dict(best_weights);head.eval();adapted,rows=evaluate(head,val,detector.frames2beats)
    out=pathlib.Path("guitar-training-results");out.mkdir(exist_ok=True)
    checkpoint=load_checkpoint(a.checkpoint,"cpu")
    # Save upstream-compatible model state only, keeping required architecture hyperparameters.
    torch.save({"hyper_parameters":checkpoint["hyper_parameters"],"state_dict":{"model."+k:v.cpu() for k,v in model.state_dict().items()}},out/"guitar-adapted.ckpt")
    # Round-trip verification, no held-out audio touched.
    from beat_this.inference import load_model
    restored=load_model(str(out/"guitar-adapted.ckpt"),"cpu")
    with torch.no_grad():
        assert torch.allclose(restored.task_heads(val[0]["feature"])["beat"],head(val[0]["feature"])["beat"])
    summary=dict(checkpoint=a.checkpoint,train_tracks=len(train),validation_tracks=len(val),train_players=["00","01","02"],validation_players=["03"],reserved_players=["04","05"],trainable_parameters=sum(p.numel() for p in head.parameters()),best_epoch=best_epoch,baseline=baseline,adapted=adapted,history=history,warning="GuitarSet exposure in original checkpoint is possible; validation is not independent of pretraining")
    (out/"summary.json").write_text(json.dumps(summary,indent=2));print("TRAINING SUMMARY",json.dumps({k:v for k,v in summary.items() if k!="history"},indent=2),flush=True)
    for name,rr in [("baseline",base_rows),("adapted",rows)]:
        with (out/(name+".csv")).open("w",newline="") as f:
            w=csv.DictWriter(f,fieldnames=sorted(set().union(*(r.keys() for r in rr))));w.writeheader();w.writerows(rr)
if __name__=="__main__":main()

