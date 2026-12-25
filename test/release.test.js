import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=file=>fs.readFileSync('docs/'+file,'utf8');
test('PWA — файлы кэша доступны, внешние видео не кэшируются, версия совпадает',async()=>{
 const handlers={},scope='https://example.org/stats/';
 const context=vm.createContext({self:{registration:{scope},addEventListener:(k,fn)=>handlers[k]=fn}});
 vm.runInContext(read('sw.js'),context);
 const assets=vm.runInContext('assets',context);
 assert.ok(vm.runInContext('cacheName',context).endsWith(JSON.parse(fs.readFileSync('package.json')).version));
 const shell=[...read('index.html').matchAll(/(?:src|href)="([^"]+)"/g)].map(x=>x[1]);
 for(const file of shell)assert.ok(assets.includes(file),file);
 for(const file of assets)assert.ok(fs.existsSync('docs/'+file),file);
 for(const url of ['https://cdn-highlights-3.cybershoke.net/video.mp4',scope+'not-cached.mp4']){
  handlers.fetch({request:{method:'GET',url},respondWith:()=>assert.fail('unexpected cache')});
 }
});
test('Контраст основных пар текста и фона не менее 4,5 к 1',()=>{
 const css=read('style.css');
 const color=k=>css.match(new RegExp('--'+k+':\\s*#([0-9a-f]{6})','i'))[1];
 function luminance(s){
  const rgb=s.match(/../g).map(c=>parseInt(c,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
 }
 for(const [text,bg] of [['ffffff',color('blue')],[color('accent'),'1b3050'],...['text-main','text-muted','good','bad'].map(k=>[color(k),color('bg-card')])]){
  assert.ok((luminance(text)+.05)/(luminance(bg)+.05)>=4.5,text+' '+bg);
 }
});
