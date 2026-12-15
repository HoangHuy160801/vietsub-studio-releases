'use strict';
const CACHE='huy-affiliate-iphone-v2.2.0';
const ASSETS=['./','./index.html','./styles.css','./core.js','./gemini.js','./projects.js','./winwin.js','./winwin-ui.js','./tiktok-ui.js','./hf.js','./app.js','./manifest.webmanifest','./icons/icon-180.png','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  // Không cache Gemini/Hugging Face, key/token, video hay API PC (chỉ cache same-origin GET).
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const res=await fetch(event.request);
      if(res.ok)cache.put(event.request,res.clone());
      return res;
    }catch{
      return cache.match(event.request,{ignoreSearch:true});
    }
  })());
});
