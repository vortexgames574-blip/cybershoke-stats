import fs from 'fs-extra';
import {chromium} from 'playwright';
import {inspectMatch} from './highlights.js';

const dir='data/matches';
const selected=process.argv.slice(2);
const matches=[];
for(const file of await fs.readdir(dir)) {
  if(!/^\d+\.json$/.test(file)) continue;
  const m=await fs.readJson(dir+'/'+file);
  if(selected.length ? selected.includes(String(m.matchId)) : m.tournament==='Онлайн') matches.push(m);
}
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({locale:'ru-RU'});
  await page.route('**/*',r=>['media','font','image'].includes(r.request().resourceType())?r.abort():r.continue());
  let found=0;
  for(const match of matches){
    const id=String(match.matchId);
    if(!/^\d+$/.test(id)) continue;
    try {
      const response=await page.goto('https://cybershoke.net/ru/match/'+id,{waitUntil:'domcontentloaded',timeout:25000});
      if([401,403,429].includes(response?.status())) {console.warn('Доступ ограничен. Сбор остановлен.');break;}
      if(!response?.ok()) continue;
      await page.getByText(/хайлайт матча|match highlight/i).first().waitFor({timeout:7000}).catch(()=>{});
      const info=await inspectMatch(page,id,match.maps);
      if(!info.length) {console.log(id,'Нет видимого блока');continue;}
      const path='data/highlights/'+id+'.json';
      const previous=await fs.pathExists(path)?await fs.readJson(path):[];
      const merged=new Map([...previous,...info].map(card=>[card.map,card]));
      await fs.outputJson(path,[...merged.values()],{spaces:2});
      found++;
      console.log(id,'Видео',info.length);
    } catch(e){console.warn(id,e.message);}
    finally {await page.waitForTimeout(1200);}
  }
  console.log('Обновлено карточек:',found,'из',matches.length);
} finally {await browser.close();}
