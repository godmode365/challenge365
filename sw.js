const CACHE_NAME="v50-leaderboard-fail-closed";
const CRITICAL=["/index.html","/v2.css","/v2.js"];
self.addEventListener("install",event=>{event.waitUntil(self.skipWaiting());});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.map(key=>caches.delete(key)));
  await self.clients.claim();
})());});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  const isCritical=CRITICAL.some(path=>url.pathname===path||url.pathname.endsWith(path));
  if(!isCritical&&request.mode!=="navigate")return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    try{
      const response=await fetch(request,{cache:"no-store"});
      if(response&&response.ok){
        const key=request.mode==="navigate"?new URL("/index.html",self.location.origin).href:request.url;
        await cache.put(key,response.clone());
      }
      return response;
    }catch(_){
      const cached=await cache.match(request)||
        (request.mode==="navigate"?await cache.match(new URL("/index.html",self.location.origin).href):null);
      return cached||Response.error();
    }
  })());
});
