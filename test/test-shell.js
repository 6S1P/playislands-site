// Public, release-pinned HTML only. The Test launcher's normal version
// check runs on every visit, including when this response comes from disk.
const home=self.registration.scope,html=home+'index.html';
const expected='f2c8b26fe8cd2f2b582e8428fb6c8ccc347339734bd2b3144c7a48b231350762',key=html+'?sha256='+expected;
const store=()=>caches.open('island-333-test-shell-v1');
const mirrors=['https://raw.githubusercontent.com/6S1P/playislands-site/main/test/',
  'https://cdn.jsdelivr.net/gh/6S1P/playislands-site@main/test/'];
// Race only these two fixed public files. Do not copy a navigation's
// URL, headers, query string, referrer or credentials to another host.
async function publicFile(file,check){
  const controller=new AbortController();
  let start;
  const delay=new Promise(ok=>{start=ok;});
  const backup=setTimeout(start,650);
  const timeout=setTimeout(()=>controller.abort(),file==='index.html'?12000:4500);
  async function read(root){
    const response=await fetch(root+file,{cache:'no-store',credentials:'omit',redirect:'error',
      referrerPolicy:'no-referrer',signal:controller.signal});
    const value=response.ok&&await check(response,root===home);
    if(!value)throw Error('Invalid Test file');
    return value;
  }
  try{
    const primary=read(home).catch(error=>{start();throw error;});
    return await Promise.any([primary,...mirrors.map(root=>delay.then(()=>read(root)))]);
  }finally{
    clearTimeout(backup);clearTimeout(timeout);controller.abort();
  }
}
async function release(response,primary){
  const data=await response.json();
  if(data?.schema!==1||!/^0\.1\.\d+$/.test(data.release))return;
  // Only the origin can supply gameplay tuning. A mirror can signal the
  // need for a fresh launcher, never change shared settings or save data.
  return Response.json(primary?data:{schema:1,release:data.release},{headers:{'Cache-Control':'no-store'}});
}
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
  const local=url=>fetch(url,{mode:'same-origin',cache:'only-if-cached',credentials:'omit',
    redirect:'error',referrerPolicy:'no-referrer'}).then(verified).catch(()=>null);
  const page=await local(home)||await local(html)||await publicFile('index.html',verified).catch(()=>null);
  if(!page)throw Error('Test launcher is still arriving');
  await cache.put(key,page);
  return self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const cache=await store();
  for(const item of await cache.keys())if(item.url!==key)await cache.delete(item);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET')return;
  if(r.url===home+'island-live.json'&&r.mode!=='navigate'&&r.credentials==='omit'&&r.cache==='no-store'){
    event.respondWith(publicFile('island-live.json',release));
    return;
  }
  if(r.mode!=='navigate')return;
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
