// Public, release-pinned HTML only. The Test launcher's normal version
// check runs on every visit, including when this response comes from disk.
const home=self.registration.scope,html=home+'index.html';
const expected='7a278de105f9c452c0fed09f36d445493777db635c81faec2450ba1a2e039629',key=html+'?sha256='+expected;
const store=()=>caches.open('island-333-test-shell-v1');
async function verified(response){
  if(response?.status!==200||response.redirected)return;
  const bytes=await response.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===expected)
    return new Response(bytes,{headers:{'Content-Type':'text/html; charset=utf-8'}});
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  if(new URL(home).pathname!=='/test/')throw Error('Invalid Test scope');
  const cache=await store();
  // Reuse the first navigation when possible. Never replace the working
  // worker with an incomplete or stale HTML response during a deployment.
  for(const [url,mode] of [[home,'only-if-cached'],[html,'only-if-cached'],[html,'no-store']]){
    const page=await fetch(url,{mode:'same-origin',cache:mode,credentials:'omit',redirect:'error',
      referrerPolicy:'no-referrer'}).then(verified).catch(()=>null);
    if(page){
      await cache.put(key,page);
      return self.skipWaiting();
    }
  }
  throw Error('Test launcher is still arriving');
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const cache=await store();
  for(const item of await cache.keys())if(item.url!==key)await cache.delete(item);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||r.mode!=='navigate')return;
  const u=new URL(r.url),path=u.origin+u.pathname;
  if(path!==home&&path!==html)return;
  // An explicit recovery must reach the newly published page even while
  // a worker from the previous release still controls this tab.
  if(u.searchParams.get('update333')==='1'||r.cache==='reload'){
    event.respondWith(fetch(r,{cache:'reload'}));
    return;
  }
  event.respondWith((async()=>{
    const local=store().then(c=>c.match(key)).then(verified).catch(()=>null);
    return await Promise.race([local,new Promise(ok=>setTimeout(ok,180))])||fetch(r);
  })());
});
