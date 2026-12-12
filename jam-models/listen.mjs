import {RhythmClient} from './client.mjs';
import {resample} from './resample.mjs';
export async function listen(ctx,source,signal,onResult) {
  let capture, mute;
  const client=new RhythmClient();
  function disconnect() {
    if(capture) {try {source.disconnect(capture);} catch {} capture.disconnect();}
    mute?.disconnect();
  }
  const close=()=>{disconnect();client.stop();};
  if(signal.aborted) return;
  signal.addEventListener('abort',close,{once:true});
  try {
    const ready=client.prepare();
    // Attach a rejection handler immediately, including for a cancelled load.
    let failed=false;
    ready.catch(()=>{failed=true;close();});
    await ctx.audioWorklet.addModule(new URL('./capture.js',import.meta.url));
    if(signal.aborted || failed) return;
    capture=new AudioWorkletNode(ctx,'jam-capture');
    mute=ctx.createGain();mute.gain.value=0;
    capture.port.onmessage=async ({data})=>{
      disconnect();
      try {
        await ready;
        if(signal.aborted) return;
        const pcm=await resample(new Float32Array(data.pcm),ctx.sampleRate);
        if(signal.aborted) return;
        const response=await client.analyze(pcm);
        if(!signal.aborted) onResult(data.origin,response.result);
      } catch { /* The existing live tracker can still join. */ }
      finally {close();}
    };
    capture.onprocessorerror=close;
    source.connect(capture).connect(mute).connect(ctx.destination);
  } catch {close();}
}
