const CACHE_NAME="challenge365-v65";
const APP_SHELL=["./index.html","./v2.html","./v2.css?v=65","./v2.js?v=65"];
self.addEventListener("install",function(event){event.waitUntil(self.skipWaiting());});
self.addEventListener("activate",function(event){
 event.waitUntil((async function(){
  const keys=await caches.keys();
  await Promise.all(keys.filter(function(key){return key!==CACHE_NAME;}).map(function(key){return caches.delete(key);}));
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",function(event){
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 const critical=request.mode==="navigate"||/\.(html|js|css)$/.test(url.pathname);
 if(critical){
  event.respondWith((async function(){
   const cache=await caches.open(CACHE_NAME);
   try{
    const response=await fetch(request,{cache:"no-store"});
    if(response.ok){
     const key=request.mode==="navigate"?new URL("./index.html",self.location.href).href:request.url;
     await cache.put(key,response.clone());
    }
    return response;
   }catch(error){
    return await cache.match(request)||(request.mode==="navigate"?await cache.match("./index.html"):null)||Response.error();
   }
  })());
  return;
 }
 if(APP_SHELL.some(function(path){return new URL(path,self.location.href).href===url.href;})){
  event.respondWith(caches.match(request).then(function(hit){
   if(hit)return hit;
   return fetch(request).then(function(response){
    if(response.ok)caches.open(CACHE_NAME).then(function(cache){return cache.put(request,response.clone());});
    return response;
   });
  }));
 }
});
