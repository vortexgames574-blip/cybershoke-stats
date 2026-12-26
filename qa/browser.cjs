// Run from the repository root with npm run test:ui.
const {chromium,request}=require('playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const http=require('node:http');
const docs=path.resolve('docs');
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png',woff:'font/woff'};
const server=http.createServer(async(req,res)=>{
 try{
 const rel=new URL(req.url,'http://localhost').pathname;
 if(!rel.startsWith('/geimeri/'))throw Error();
 const file=path.resolve(docs,rel.slice(9)||'index.html');
 if(!file.startsWith(docs+path.sep))throw Error();
 const body=await fs.readFile(file);
 res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end()}
});
const sizes=[[320,568],[360,800],[375,812],[390,844],[393,852],[412,915],[844,390],[1280,720],[1440,900],[1536,864],[3440,1440],[430,932],[768,1024],[1366,768],[1920,1080],[2560,1440]];
async function verify(base){
 const client=await request.newContext({baseURL:base});
 try{
 const index=await (await client.get('./')).text();
 assert.ok(index.includes('GEIMERI Stats'));
 const manifest=await (await client.get('manifest.json')).json();
 const files=[...index.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
 files.push(...manifest.icons.map(i=>i.src),'sw.js','img/maps.webp','data/stats.json','data/stats.pack','data/winners.json','faq.html','match-editor.html',...['Regular','Semibold','Bold','ExtraBold'].map(f=>'fonts/'+f+'.woff'));
 for(const f of new Set(files)){
 const res=await client.get(f);
 assert.ok(res.ok()&&(await res.body()).length>0,f);
 }
 console.log('Playwright HTTP OK',new Set(files).size+1,'resources');
 }finally{await client.dispose()}
}
async function run(base){
 await verify(base);
 if(process.argv.includes('--http'))return;
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 const errors=[];
 try{
 await fs.mkdir('screenshots',{recursive:true});
 for(const [width,height] of sizes){
 if(process.env.WIDTH && width!==Number(process.env.WIDTH))continue;
 const mobile=width<=960;
 const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
 p.on('pageerror',err=>errors.push(err.message));
 p.setDefaultTimeout(15000);
 if(!process.env.LIVE_MEDIA)await p.route('https://**',r=>r.abort());
 const go=async route=>{
 await p.goto(base+'#/'+route+'?t='+encodeURIComponent('Онлайн'),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(r=>typeof route!=='undefined'&&route?.join('/')===r&&document.querySelector('#view section,#view .table-scroll,#view .empty'),route);
 await p.evaluate(()=>document.fonts.ready);
 };
 const check=async label=>{
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 assert.equal(overflow,false,width+' '+label+' page overflow');
 await p.screenshot({path:'screenshots/'+width+'-'+label+'.png'});
 };
 const button=name=>p.getByRole('button',{name,exact:true});
 const click=async name=>button(name).first().click();
 const pages=['home','players','player/76561198849641921','matches','match/14908556','videos','balance','draft','maps','compare/76561198849641921/76561198042805941','help','winners','clip/14908556/0'];
 for(const key of pages){await go(key);await check(key.split('/')[0])}
 assert.equal(await p.locator('video').count(),1);
 await p.locator('#swipe a').last().click();
 await p.waitForURL(/clip\/14908556\/1/);
 await go('videos');assert.equal(await p.locator('video').count(),0);
 await click('События без видео');await p.locator('#results h2').waitFor();
 await go('matches');await p.getByPlaceholder('Номер матча').fill('14908556');
 assert.equal(await p.locator('#results a.match').count(),1);
 await p.locator('#results a.match').click();await p.locator('.score').first().waitFor();
 await p.locator('.tabs a').last().click();await p.waitForURL(/de_mirage/);
 await go('players');await click('Фильтры');
 await p.locator('dialog[open] input[type=number]').first().fill('1');await click('Готово');
 await p.getByPlaceholder('Ник или Steam ID').fill('76561199109745015');
 const selector=mobile?'a.compact':'tbody td:first-child a';
 assert.equal(await p.locator(selector).count(),1);
 await p.locator(selector).first().click();await p.locator('.identity').waitFor();
 await click('Избранное');
 for(const a of await p.locator('.tabs a').all()){await a.click();await p.locator('.profile').waitFor()}
 await p.keyboard.press('Control+k');await p.locator('#hits').waitFor();await p.keyboard.press('Escape');
 if(mobile){await click('Ещё');await p.locator('dialog[open] nav').waitFor();await p.keyboard.press('Escape')}
 else{
 await go('players');await click('Расширенная');await p.locator('th button').nth(3).click();
 await click('Размер меню');
 }
 await go('balance');
 for(let i=0;i<10;i++)await p.locator('#results input').nth(i).check();
 await p.locator('.member select').first().selectOption('B');
 await click('Создать команды');await check('balanced');
 const change=async()=>{
 await p.locator('.team').first().locator('button').first().click();
 if(mobile)await p.locator('.mobile.tabs button').nth(1).click();
 await p.locator('.team').nth(1).locator('button').first().click();
 await click('Отменить');
 };
 await change();
 await click('Карта по балансу');await p.locator('#suggestion').waitFor();
 await go('draft');await click('Списком');
 await p.locator('#bulk').fill(Array.from({length:70},(_,i)=>'Test '+i).concat('TEST 0').join('\n'));
 await click('Добавить');assert.equal(await p.locator('.member').count(),70);
 await click('К капитанам →');
 for(let i=0;i<4;i++)await p.locator('#results button').nth(i).click();
 await click('К настройкам →');await click('Применить веса');await click('Далее →');await click('Сформировать команды');
 assert.equal(await p.locator('.team').count(),4);await check('draft-result');await change();
 const download=p.waitForEvent('download');await click('Скачать PNG');assert.equal((await download).suggestedFilename(),'GEIMERI.png');
 await click('Следующий раунд →');await click('Отменить');
 await p.locator('.steps button').first().click();
 p.once('dialog',d=>d.accept());await click('Очистить');
 assert.equal(await p.locator('.member').count(),0);
 await p.close();console.log(width,height,'OK');
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
server.listen(0,'127.0.0.1',()=>{
 run('http://127.0.0.1:'+server.address().port+'/geimeri/').catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
});
