'use strict';
const VERSION='0.4.15',CACHE='jammate-v'+VERSION;
const SCOPE=self.registration.scope;
const url=p=>new URL(p,SCOPE).href;
const FILES=['./jam-grid.js?v='+VERSION,'./index.html','./tuner.html','./tuner.mjs?v='+VERSION,'./tuner-core.mjs','./vendor/pitchy.mjs','./vendor/fft.mjs','./vae.html','./jjazz.html','./jjazz-core.js?v='+VERSION,'./jjazz-player.js?v='+VERSION,'./jjazz-lab.js?v='+VERSION,'./vae-core.js?v='+VERSION,'./vae-lab.js?v='+VERSION,'./style.css?v='+VERSION,'./navigation.js?v='+VERSION,'./tracker.js?v='+VERSION,'./rhythm.js?v='+VERSION,'./app.js?v='+VERSION,'./grooves.js?v='+VERSION,'./manifest.webmanifest','./icon.svg','./icon.svg?v='+VERSION];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.addAll(FILES.map(p=>new Request(url(p),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 // Retain one previous release for tabs still running its code.
 const previous=keys.filter(k=>k.startsWith('jammate-')&&k!==CACHE).slice(-1);
 await Promise.all(keys.filter(k=>k.startsWith('jammate-')&&k!==CACHE&&!previous.includes(k)).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
async function online(req,timeout=4000){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{return await fetch(req,{cache:'no-store',signal:controller.signal});}finally{clearTimeout(timer);}
}
async function navigation(req){
 try{const r=await online(req);if(r.ok)return r;}catch{}
 const c=await caches.open(CACHE);
 const path=new URL(req.url).pathname;return await c.match(url(path.endsWith('/tuner.html')?'./tuner.html':path.endsWith('/jjazz.html')?'./jjazz.html':path.endsWith('/vae.html')?'./vae.html':'./index.html'))||Response.error();
}
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||!req.url.startsWith(SCOPE))return;
 const u=new URL(req.url);
 if(u.pathname===new URL('version.json',SCOPE).pathname){
  // Never serve stale version metadata, even when offline.
  e.respondWith(online(req).catch(()=>new Response('Offline',{status:503})));return;
 }
 if(u.pathname.includes('/jjazz-tracks/')){e.respondWith(online(req).catch(()=>Response.error()));return;}
 if(req.mode==='navigate'){e.respondWith(navigation(req));return;}
 e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  const hit=await c.match(req);
  if(hit)return hit;
  // Unknown/new-version assets must come from the network, not another release.
  if (u.pathname.startsWith(new URL('jam-models/',SCOPE).pathname)) {
    const response=await fetch(req);
    if(response.ok) {try {await c.put(req,response.clone());} catch {}}
    return response;
  }
  try{return await fetch(req);}catch{return await caches.match(req)||Response.error();}
 })());
});
