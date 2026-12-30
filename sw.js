const CACHE_NAME="challenge365-v98";
const APP_SHELL=["./index.html","./install.html","./v2.html","./v2.css?v=98","./v2.js?v=98","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./favicon.png","./bro-word.webp","./my-life-system-word.webp","./water-tracker-button.webp","./next-task-button.webp","./skill-channels-button.webp","./change-task-button.webp"];
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
 const request=event.request;if(request.method!=="GET")return;
 const url=new URL(request.url);if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"||/\.(html|js|css|webmanifest)$/.test(url.pathname)){
  event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);try{const response=await fetch(request,{cache:"no-store"});if(response.ok){await cache.put(url.href,response.clone());}return response;}catch(_){return await cache.match(request)||(request.mode==="navigate"?await cache.match("./index.html"):null)||Response.error();}})());return;
 }
 if(APP_SHELL.some(path=>new URL(path,self.location.href).href===url.href))event.respondWith(caches.match(request).then(hit=>hit||fetch(request).then(response=>{if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));return response;})));
});
