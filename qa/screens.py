import threading,http.server,functools
server=http.server.ThreadingHTTPServer(('127.0.0.1',8071),functools.partial(http.server.SimpleHTTPRequestHandler,directory='docs'))
threading.Thread(target=server.serve_forever,daemon=True).start()
from playwright.sync_api import sync_playwright
import sys,os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 p=b.new_page(service_workers='block',reduced_motion='reduce')
 p.on('pageerror',lambda e: print('ERROR',e))
 p.route('https://**',lambda r:r.abort())
 base='http://127.0.0.1:8071/'
 p.goto(base+'#/home?t=Онлайн')
 p.wait_for_selector('#view section')
 a,c=p.evaluate('players.slice(0,2).map(p=>p.id)')
 for w,h in [(390,844),(1440,900),(320,568),(360,800),(375,812),(393,852),(412,915),(430,932),(768,1024),(844,390),(1280,720),(1366,768),(1536,864),(1920,1080),(2560,1440),(3440,1440)]:
  if sys.argv[1]=='before' and w not in [390,1440]:continue
  p.set_viewport_size(dict(width=w,height=h))
  for r in ['home','players','player/'+a,*['player/'+a+'/'+t for t in ['details','maps','matches','videos','teams']],'matches','match/14908556','videos','clip/14908556/0','maps','compare/'+a+'/'+c,'balance','draft','winners','help']:
   p.goto(base+'#/'+r+'?t=Онлайн',wait_until='domcontentloaded')
   p.wait_for_function('r=>route.join("/")===r',arg=r)
   p.wait_for_timeout(70)
   if p.evaluate('document.documentElement.scrollWidth>innerWidth'): print('overflow',w,r)
   if w in (390,1440,320):p.screenshot(path=f'../{sys.argv[1]}/{w}-{r.replace("/","_")}.png')
  print(w,'OK',flush=True)
 for f in ['faq','match-editor']:
  p.goto(base+f+'.html')
  p.screenshot(path=f'../{sys.argv[1]}/{f}.png')
