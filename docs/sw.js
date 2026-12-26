const prefix='geimeri:'+self.registration.scope+':';
const cacheName=prefix+'3.6.1';
const assets=['./','index.html','app.js','repository.js','ui.js','players.js','form.js','cards.js','posters.js','season.css','matches.js','teams.js','router.js','feedback.js','winners.js','winners-admin.js','style.css','mobile.css','winners.css','faq.html','manifest.json','img/g192.png','img/g512.png','img/maps.webp','data/stats.pack','data/winners.json',...['Regular','Semibold','Bold','ExtraBold'].map(f=>'fonts/'+f+'.woff')];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(assets.map(path=>new Request(path,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
 const path=req.url.slice(self.registration.scope.length).split(/[?#]/)[0]||'./';
 if(!assets.includes(path))return;
 e.respondWith((async()=>{
 const cache=await caches.open(cacheName);
 const old=await cache.match(path);
 if(old&&!path.startsWith('data/'))return old;
 try{
 const res=await fetch(req,{cache:'no-cache'});
 if(res.ok)await cache.put(path,res.clone());
 return res.ok?res:old||res;
 }catch(err){if(old)return old;throw err}
 })());
});
