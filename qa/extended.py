import os,threading,http.server,functools,pathlib,json
from playwright.sync_api import sync_playwright
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory='docs'))
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:%s/'%server.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
 errors=[]
 for w,h in [(320,568),(390,844),(1440,900)]:
  ctx=b.new_context(viewport={'width':w,'height':h},permissions=['clipboard-write','clipboard-read'],service_workers='block')
  p=ctx.new_page()
  p.set_default_timeout(10000)
  p.route('https://**',lambda r:r.abort())
  p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto(base+'#/player/76561198849641921')
  p.wait_for_selector('#trend')
  def shot(name):p.screenshot(path=f'screenshots/{w}-{name}.png')
  shot('player')
  for name in ['ADR','K/D','KAST %','Рейтинг','5','10','20','Все']:
   p.locator('.switches button').get_by_text(name,exact=True).click()
  p.locator('.plot button').first.click()
  p.locator('#trend').evaluate('el=>el.scrollIntoView({block:"center"})')
  shot('chart')
  assert p.evaluate("Array.from(document.querySelectorAll('.plot small')).every(e=>e.offsetHeight<22)")
  p.locator('#point a').click()
  p.wait_for_selector('.score')
  p.go_back()
  p.wait_for_selector('#trend')
  for pair in [False,True]:
   if pair:
    p.goto(base+'#/compare/76561198849641921/76561198042805941')
    p.get_by_text('Поменять местами').click()
    p.wait_for_url('**/compare/76561198042805941/**')
    shot('compare')
   with p.expect_download() as save:
    p.get_by_role('button',name='Скачать PNG' if pair else 'Карточка PNG').click()
   dest=pathlib.Path('screenshots')/save.value.suggested_filename
   save.value.save_as(dest)
   assert dest.read_bytes().startswith(b'\x89PNG')
  p.get_by_role('button',name='Скопировать ссылку').click()
  p.wait_for_function('async()=>await navigator.clipboard.readText()===location.href')
  p.goto(base+'#/draft')
  p.get_by_text('Списком',exact=True).click()
  p.locator('#bulk').fill('\n'.join('Demo '+str(i) for i in range(70)))
  p.get_by_text('Добавить',exact=True).click()
  with p.expect_download() as save:p.get_by_text('Экспорт JSON').click()
  p.reload()
  p.wait_for_selector('.member')
  assert p.locator('.member').count()==70
  p.once('dialog',lambda d:d.accept())
  p.get_by_text('Очистить',exact=True).click()
  assert not p.locator('.member').count()
  p.once('dialog',lambda d:d.accept())
  p.locator('#loadLobby').set_input_files(save.value.path())
  p.wait_for_selector('.member')
  assert p.locator('.member').count()==70
  print(w,'charts, downloads, clipboard, lobby OK',flush=True)
  ctx.close()
 ctx=b.new_context()
 p=ctx.new_page()
 p.goto(base)
 p.wait_for_function("async()=>!!(await navigator.serviceWorker.ready).active")
 p.wait_for_function('()=>!!navigator.serviceWorker.controller')
 p.wait_for_selector('.hero')
 ctx.set_offline(True)
 p.reload(wait_until='domcontentloaded')
 p.wait_for_selector('.hero')
 print('offline OK',errors)
 assert not errors
