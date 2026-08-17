const CACHE='ripple-v3-good-game-offline';
const SCOPE=self.registration.scope;

const INDEX=new URL('index.html',SCOPE).href;
const ROOT=new URL('',SCOPE).href;
const ASSETS=[
  INDEX,
  ROOT,
  new URL('app.js',SCOPE).href,
  new URL('style.css',SCOPE).href,
  new URL('manifest.webmanifest',SCOPE).href,
  new URL('icon-192.png',SCOPE).href,
  new URL('icon-512.png',SCOPE).href
];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    for(const url of ASSETS){
      try{
        const response=await fetch(url,{cache:'reload'});
        if(response&&response.ok)await cache.put(url,response.clone());
      }catch(_){}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;

  if(event.request.mode==='navigate'){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);

      // Network first for updates; cached index when offline.
      try{
        const response=await fetch(event.request);
        if(response&&response.ok){
          await cache.put(INDEX,response.clone());
          return response;
        }
      }catch(_){}

      return (await cache.match(INDEX,{ignoreSearch:true}))
        || (await cache.match(ROOT,{ignoreSearch:true}))
        || new Response(
          '<!doctype html><meta name="viewport" content="width=device-width"><body style="background:#090d18;color:white;font-family:system-ui;padding:30px"><h1>Ripple</h1><p>Reconnect once, open the game, and wait for Offline Ready ✓.</p></body>',
          {headers:{'Content-Type':'text/html; charset=utf-8'}}
        );
    })());
    return;
  }

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const hit=await cache.match(event.request,{ignoreSearch:true});
    if(hit)return hit;

    try{
      const response=await fetch(event.request);
      if(response&&response.ok)await cache.put(event.request,response.clone());
      return response;
    }catch(_){
      return new Response('',{status:504,statusText:'Offline'});
    }
  })());
});

self.addEventListener('message',event=>{
  if(event.data==='SKIP_WAITING')self.skipWaiting();
});