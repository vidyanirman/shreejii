const CACHE_NAME="shreeji-pwa-v2";
const APP_SHELL=["/","/manifest.webmanifest","/logo.png"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("shreeji-pwa-")&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  // Never cache admin pages, admin assets, or order-management pages; always fetch them from the server.
  // The admin PWA must always receive current Firebase-authenticated app files.
  if(/(^|\/)(admin(?:\.html|\.js|\.css)?|order(?:\.html)?|checkout)(\/|$)/i.test(url.pathname))return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put("/",copy));}
      return response;
    }).catch(()=>caches.match("/")));
    return;
  }
  if(APP_SHELL.includes(url.pathname)){
    event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
  }
});
