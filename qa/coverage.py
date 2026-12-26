import os,threading,http.server,functools
from playwright.sync_api import sync_playwright
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory='docs'))
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:%s/'%server.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
 errors=[]
 p=b.new_page(viewport={'width':390,'height':844},service_workers='block',reduced_motion='reduce')
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.route('https://**',lambda r:r.abort())
 p.goto(base)
 p.wait_for_selector('.hero')
 print(p.evaluate("""async()=>{
 const go=async(r,t='Все матчи')=>{
  let dest=url(r,t);
  if(location.hash!==dest)await new Promise(resolve=>{window.addEventListener('hashchange',resolve,{once:true});location.hash=dest});
  if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow '+r);
 };
 let tabs=0,maps=0,clipsTested=0;
 for(const [t,pool] of Object.entries(db.tournaments)){
  for(const p of pool.players)for(const tab of ['overview','details','matches','maps','videos','teams']){
   await go('player/'+p.id+'/'+tab,t);
   if(!document.querySelector('.identity')||/NaN|undefined|Infinity/.test(view.innerText))throw Error(p.id+tab);
   tabs++;
  }
 }
 for(const m of db.allMatches){
  for(const a of m.maps){
   await go('match/'+m.matchId+'/'+a.map);
   if(document.querySelectorAll('a.score').length!==a.players.length)throw Error(m.matchId);
   maps++;
  }
  for(const [i,c] of (m.clips||[]).entries()){
   await go('clip/'+m.matchId+'/'+i);
   if(document.querySelector('video').src!==c.url)throw Error(c.url);
   clipsTested++;
  }
 }
 await go('players');
 if(document.querySelector('video'))throw Error('player retained');
 for(const k of [...Object.keys(stats),'name']){
  sorting(k);sorting(k);
  if(document.querySelectorAll('tbody tr').length!==players.length)throw Error(k);
 }
 const p=players[0];p.displayName='<b>verylong</b>'.repeat(12);
 await go('player/'+p.id);
 if(document.querySelector('.identity h1 b'))throw Error('markup');
 return {tabs,maps,clipsTested,orders:(Object.keys(stats).length+1)*2};
}"""),flush=True)
 p.evaluate("localStorage.setItem('g35:lobby:draftВсе матчи','{bad')")
 p.goto(base+'#/draft')
 p.wait_for_selector('#registered')
 p.route('**/stats.pack',lambda r:r.fulfill(body='bad'))
 p.reload()
 p.wait_for_selector('#registered')
 p.route('**/stats.json',lambda r:r.fulfill(status=503))
 p.reload()
 p.get_by_text('Повторить').wait_for()
 assert not errors,errors
 print('storage, JSON fallback, 503 OK')
