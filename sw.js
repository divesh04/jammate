'use strict';
const VERSION='0.4.2',CACHE='jammate-v'+VERSION;
const SCOPE=self.registration.scope;
const url=p=>new URL(p,SCOPE).href;
const FILES=['./index.html','./style.css?v='+VERSION,'./tracker.js?v='+VERSION,'./rhythm.js?v='+VERSION,'./app.js?v='+VERSION,'./grooves.js?v='+VERSION,'./backing.js?v='+VERSION,'./samples.js?v='+VERSION,'./sounds/vcsl-fm-piano/52.mp3','./sounds/vcsl-fm-piano/60.mp3','./sounds/vcsl-fm-piano/64.mp3','./sounds/vcsl-fm-piano/72.mp3','./sounds/vcsl-concert-harp/55.mp3','./sounds/vcsl-concert-harp/62.mp3','./sounds/vcsl-concert-harp/69.mp3','./sounds/vcsl-concert-harp/76.mp3','./sounds/vcsl-vibraphone/53.mp3','./sounds/vcsl-vibraphone/60.mp3','./sounds/vcsl-vibraphone/67.mp3','./sounds/vcsl-vibraphone/74.mp3','./sounds/vsco2-pizzicato-strings/55.mp3','./sounds/vsco2-pizzicato-strings/62.mp3','./sounds/vsco2-pizzicato-strings/69.mp3','./sounds/vsco2-pizzicato-strings/76.mp3','./manifest.webmanifest','./icon.svg'];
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
 return await c.match(url('./index.html'))||Response.error();
}
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||!req.url.startsWith(SCOPE))return;
 const u=new URL(req.url);
 if(u.pathname===new URL('version.json',SCOPE).pathname){
  // Never serve stale version metadata, even when offline.
  e.respondWith(online(req).catch(()=>new Response('Offline',{status:503})));return;
 }
 if(req.mode==='navigate'){e.respondWith(navigation(req));return;}
 e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  const hit=await c.match(req);
  if(hit)return hit;
  // Unknown/new-version assets must come from the network, not another release.
  try{return await fetch(req);}catch{return await caches.match(req)||Response.error();}
 })());
});
