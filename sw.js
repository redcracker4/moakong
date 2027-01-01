const CACHE = 'moakong-pwa-builtin-dedupe-v1';
const SHELL = ['./builtin-id-migration.js','./duplicate-words.js','./','./index.html','./manifest.webmanifest','./offline.js','./sw.js','./assets.json','./icons/icon-192.png','./icons/icon-512.png','./사전_버전2.css','./사전_버전2.js'];
const assetURL = p => new URL(p.split('/').map(encodeURIComponent).join('/'), self.registration.scope).href;
const readList = async cache => {
  const response=await cache.match(assetURL('assets.json'));
  if(!response)throw Error('Asset list unavailable');
  return response.json();
};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(url=>new Request(url,{cache: String.fromCharCode(114,101,108,111,97,100)})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('moakong-pwa-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (!event.data || !event.ports[0]) return;
  const port=event.ports[0];
  if(event.data.type === 'STATUS') {
    event.waitUntil((async()=>{
      const cache=await caches.open(CACHE), list=await readList(cache);
      const count=(await Promise.all(list.map(p=>cache.match(assetURL(p))))).filter(Boolean).length;
      port.postMessage({type:'status',count,total:list.length});
    })().catch(e=>port.postMessage({type:'error',message:String(e)})));
  }
  if(event.data.type === 'DOWNLOAD') {
    event.waitUntil((async()=>{
      const cache=await caches.open(CACHE), list=await readList(cache);
      let next=0, count=0;
      async function worker(){
        while(next<list.length){
          const url=assetURL(list[next++]);
          if(!await cache.match(url)){
            const response=await fetch(url);
            if(!response.ok) throw Error('Download failed: '+url);
            await cache.put(url,response);
          }
          count++; if(count%10===0 || count===list.length)port.postMessage({type:'progress',count,total:list.length});
        }
      }
      await Promise.all(Array.from({length:4},worker));
      port.postMessage({type:'done',count,total:list.length});
    })().catch(e=>port.postMessage({type:'error',message:String(e)})));
  }
});
self.addEventListener('fetch', event => {
  const req=event.request, url=new URL(req.url);
  if(req.method!=='GET' || url.origin!==self.location.origin || !url.href.startsWith(self.registration.scope))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const clean=new URL(url); clean.search='';
    let hit=await cache.match(clean.href);
    if(!hit && req.mode==='navigate')hit=await cache.match(assetURL('index.html'));
    if(hit){
      const range=req.headers.get('range');
      if(range){
        const blob=await hit.blob(), match=/^bytes=(\d+)-(\d*)$/.exec(range);
        if(match){
          const start=Number(match[1]), end=match[2]?Math.min(Number(match[2]),blob.size-1):blob.size-1;
          if(start>=blob.size || end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
          return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':blob.type||'audio/wav','Content-Range':'bytes '+start+'-'+end+'/'+blob.size,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
        }
      }
      return hit;
    }
    try {
      const response=await fetch(req);
      if(response.ok && response.status===200 && !req.headers.has('range')) await cache.put(clean.href,response.clone());
      return response;
    } catch(e) {
      if(req.mode==='navigate')return (await cache.match(assetURL('index.html')))||Response.error();
      return Response.error();
    }
  })());
});
