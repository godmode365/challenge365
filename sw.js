const CACHE_NAME="v24-glasses-graph-final";
const APP_SHELL=[
  "./",
  "./index.html",
  "./v2.html",
  "./v2.css",
  "./v2.js",
  "./manifest.webmanifest",
  "./icon.svg"
];
const LEGACY_CACHES=[
  "v23-glasses-graph-final",
  "my-life-system-365-v23-glasses-graph-final",
  "v22-error-fix-final",
  "my-life-system-365-v22-error-fix-final",
  "v20-mobile-zoom-final",
  "v21-phone-test-fixes",
  "v21-phone-fix-final",
  "my-life-system-365-v21-phone-fix-final",
  "my-life-system-365-v20-mobile-zoom-final",
  "my-life-system-365-v21-phone-test-fixes",
  "my-life-system-365-v20",
  "my-life-system-365"
];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key!==CACHE_NAME&&(key.startsWith("my-life-system-365-")||LEGACY_CACHES.includes(key))).map(key=>caches.delete(key))
  )).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(request.destination==="video"||request.destination==="image")return;
  if(request.mode==="navigate"){
    event.respondWith((async()=>{
      try{
        const response=await fetch(request);
        if(response.ok){
          const copy=response.clone();
          const cache=await caches.open(CACHE_NAME);
          await cache.put(request,copy);
        }
        return response;
      }catch(error){
        return (await caches.match(request))||
          (await caches.match("./index.html"))||
          (await caches.match("./v2.html"))||
          Response.error();
      }
    })());
    return;
  }
  if(url.pathname.endsWith("/v2.js")||url.pathname==="/v2.js"||
     url.pathname.endsWith("/v2.css")||url.pathname==="/v2.css"){
    event.respondWith((async()=>{
      try{
        const response=await fetch(request,{cache:"no-store"});
        if(response.ok){
          const copy=response.clone();
          const cache=await caches.open(CACHE_NAME);
          await cache.put(new URL(url.pathname.endsWith("/v2.js")?"./v2.js":"./v2.css",self.location.href).href,copy);
        }
        return response;
      }catch(error){
        return (await caches.match(new URL(url.pathname.endsWith("/v2.js")?"./v2.js":"./v2.css",self.location.href).href))||Response.error();
      }
    })());
    return;
  }
  if(APP_SHELL.some(path=>new URL(path,self.location.href).href===url.href)){
    event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));}
      return response;
    })));
  }
});
