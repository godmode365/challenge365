const CACHE_NAME="v48-unread-notifications-autofill";
const CRITICAL=["./index.html","./v2.css","./v2.js"];
self.addEventListener("install",event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)));await self.clients.claim();})());});
self.addEventListener("fetch",event=>{
  const request=event.request;if(request.method!=="GET")return;
  const url=new URL(request.url);if(url.origin!==self.location.origin)return;
  const critical=CRITICAL.some(path=>url.pathname.endsWith(path.replace("./","/"))||url.pathname==="/"+path.replace("./",""));
  if(request.mode==="navigate"||critical){event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);try{const response=await fetch(request,{cache:"no-store"});if(response.ok){const target=request.mode==="navigate"?request:new URL(url.pathname.split("/").pop(),self.location.href).href;await cache.put(target,response.clone());}return response;}catch(_){return(await cache.match(request))||(request.mode==="navigate"?(await cache.match("./index.html")):null)||Response.error();}})());return;}
});
