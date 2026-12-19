// Only public assets and immutable AI thumbnails. No HTML, POST, shop data or uploaded photos.
const assets=['style.css','theme.js','app.js','art.js','mark.svg','grain.svg','market.webp']
const version='r30c2'
const cacheName='lane30-static-'+version
const urls=assets.map(name=>new URL(name+'?'+version,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(
  caches.open(cacheName).then(c=>c.addAll(urls)).then(()=>self.skipWaiting())
))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for (const key of await caches.keys())
    if (key.startsWith('lane30-static-') && key!==cacheName) await caches.delete(key)
  await self.clients.claim()
})()))
const pictureCache='lane30-pictures-v1'
const pictureRoot=new URL('api/picture/',self.registration.scope).href
async function picture(request){
 const cache=await caches.open(pictureCache)
 const hit=await cache.match(request)
 if(hit)return hit
 const response=await fetch(request)
 if(response.ok && response.headers.get('content-type')==='image/webp'){
  try{
   await cache.put(request,response.clone())
   const keys=await cache.keys()
   await Promise.all(keys.slice(0,Math.max(0,keys.length-96)).map(k=>cache.delete(k)))
  }catch{}
 }
 return response
}
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET' && e.request.url.startsWith(pictureRoot) &&
    /^[a-f0-9]{64}-[a-f0-9]{20}\.webp$/.test(e.request.url.slice(pictureRoot.length))){
   e.respondWith(picture(e.request).catch(()=>fetch(e.request)))
   return
 }
  if(e.request.method==='GET' && urls.includes(e.request.url))
    e.respondWith(caches.open(cacheName).then(async c=>(await c.match(e.request))||fetch(e.request)))
})
