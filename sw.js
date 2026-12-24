const CACHE_NAME="my-life-system-365-v10";
const APP_SHELL=["./","./index.html","./manifest.webmanifest","./icon.svg","./polish.css?v=6","./polish.js?v=8","./additions.css?v=6"];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"){
  const updatePromise=fetch(request).then(response=>{
   if(response&&response.ok){const copy=response.clone();return caches.open(CACHE_NAME).then(cache=>cache.put("./index.html",copy)).then(()=>response);}
   return response;
  }).catch(()=>null);
  event.waitUntil(updatePromise.then(()=>undefined));
  event.respondWith(caches.match("./index.html").then(cached=>cached||updatePromise.then(response=>response||caches.match("./index.html"))));
  return;
 }
 if(APP_SHELL.some(path=>new URL(path,self.location.href).href===url.href)){
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
   const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));return response;
  })));
 }
});
