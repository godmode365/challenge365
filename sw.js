const CACHE_NAME="challenge365-v72";
const APP_SHELL=["./index.html","./v2.html","./v2.css?v=72","./v2.js?v=72","./images/beast-moods.webp"];
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"||/\.(html|js|css)$/.test(url.pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);try{const response=await fetch(request,{cache:"no-store"});if(response.ok){const key=request.mode==="navigate"?new URL("./index.html",self.location.href).href:request.url;await cache.put(key,response.clone());}return response;}catch(_){return await cache.match(request)||(request.mode==="navigate"?await cache.match("./index.html"):null)||Response.error();}})());return;
 }
 if(APP_SHELL.some(path=>new URL(path,self.location.href).href===url.href))event.respondWith(caches.match(request).then(hit=>hit||fetch(request).then(response=>{if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));return response;})));
});
