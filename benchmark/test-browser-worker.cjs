const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const work=path.resolve(__dirname,'../..');
async function main(){
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');let file;
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');const boot=process.argv.includes('--serve')?'<script>('+exercise.toString()+')().then(r=>document.getElementById("result").textContent=JSON.stringify(r)).catch(e=>document.getElementById("result").textContent=JSON.stringify({error:e.message}));</script>':'';res.end('<!doctype html><meta charset="utf-8"><title>JamMate worker regression test</title><h1>JamMate worker checks</h1><pre id="result">Running…</pre>'+boot);return;}
  if(url.pathname==='/worker.js')file=path.join(work,'browser-worker-bundle.js');
  if(url.pathname.startsWith('/model/'))file=path.join(__dirname,'strum-model',path.basename(url.pathname));
  if(url.pathname.startsWith('/wasm/'))file=path.join(__dirname,'strum-deps/node_modules/@tensorflow/tfjs-backend-wasm/dist',path.basename(url.pathname));
  if(url.pathname.startsWith('/pcm/'))file=path.join(work,'browser-pilot',decodeURIComponent(path.basename(url.pathname)));
  if(!file||!fs.existsSync(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',file.endsWith('.wasm')?'application/wasm':file.endsWith('.js')?'application/javascript':'application/octet-stream');res.end(fs.readFileSync(file));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 if(process.argv.includes('--serve')){console.log(`http://127.0.0.1:${server.address().port}`);await new Promise(()=>{});return;}
 try{
  const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'./strum-deps/node_modules/playwright');
  browser=await chromium.launch({headless:true,...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{})});
  const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}`);
  const results=await page.evaluate(exercise);
  const node=JSON.parse(fs.readFileSync(path.join(work,'browser-strum-results/results.json')));
  for(const result of [...results.output,results.afterCancel]){assert.equal(result.type,'result',JSON.stringify(result));assert.equal(result.tensorsBefore,result.tensorsAfter,'worker tensor leak');}
  assert.equal(results.cancelled.name,'AbortError');
  for(const result of results.output){const reference=node.rows.find(r=>r.track===result.clip);assert.equal(result.strums.length,reference.strums.length);result.strums.forEach((s,i)=>assert.ok(Math.abs(s.time-reference.strums[i].time)<1e-6));}
  const summary={browser:await browser.version(),userAgent:results.userAgent,clips:results.output.map(r=>({clip:r.clip,strums:r.strums.length,seconds:r.seconds,tensorsBefore:r.tensorsBefore,tensorsAfter:r.tensorsAfter})),cancelled:results.cancelled.name,recoveryAfterCancellation:true,matchesNodeOnsetTimes:true,limitation:'Desktop Chrome on Mac; not an iPhone Safari test'};
  fs.writeFileSync(path.join(work,'browser-strum-results/actual-browser.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function exercise(){
   const worker=new Worker('/worker.js'),pending=new Map();let id=0;
   worker.onmessage=({data})=>{const p=pending.get(data.id);if(!p)return;if(data.type==='progress'){if(p.cancel)worker.postMessage({type:'cancel',id:data.id});}else{pending.delete(data.id);p.resolve(data);}};
   const run=async(name,cancel=false)=>{const pcm=await (await fetch('/pcm/'+encodeURIComponent(name)+'.f32')).arrayBuffer();return new Promise(resolve=>{const n=++id;pending.set(n,{resolve,cancel});worker.postMessage({type:'analyze',id:n,pcm},[pcm]);});};
   const clips=['00_BN1-129-Eb_comp','00_Funk1-114-Ab_solo','03_SS1-100-C#_comp'];
   const output=[];for(const clip of clips){output.push({clip,...await run(clip)});}
   output.push({clip:clips[0],...await run(clips[0])});
   const cancelled=await run(clips[0],true),afterCancel=await run(clips[0]);worker.terminate();
   return {output,cancelled,afterCancel,userAgent:navigator.userAgent};
}
main().catch(e=>{console.error(e);process.exitCode=1;});
