import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const data=JSON.parse(fs.readFileSync('docs/data/stats.json'));
const online=data.tournaments.Онлайн;
function harness(){
 const nodes={},store=new Map();
 const el=k=>nodes[k]??={innerHTML:'',focus(){},scrollTop:0,close(){},showModal(){}};
 const location={hash:'#/home',href:'http://localhost/'};
 const ctx=vm.createContext({
  data,crypto:webcrypto,structuredClone,URLSearchParams,console,
  document:{querySelector:el,querySelectorAll:()=>[],body:{classList:{toggle(){}}},addEventListener(){}},
  history:{replaceState(s,_,hash){this.state=s;location.hash=hash}},
  location,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  fetch:async()=>({text:async()=>''}),navigator:{},window:{renderWinners(){}},scrollTo(){},scrollY:0,
  setTimeout(){},clearTimeout(){},confirm:()=>true
 });
 const run=s=>vm.runInContext(s,ctx);
 for(const file of ['app','repository','ui','players','form','cards','posters','matches','teams','router']){
 const source=fs.readFileSync('docs/'+file+'.js','utf8');
 run(source.split('\nstart();')[0]);
 }
 run('db=data');
 const go=(path,t='Онлайн')=>{
 location.hash='#/'+path+'?t='+encodeURIComponent(t);run('navigate()');return el('#view').innerHTML;
 };
 return {run,go,el};
}
test('Таблица, сортировка, поиск, профиль и переключение турнира',()=>{
 const {run,go}=harness();
 assert.ok(go('home').includes(online.players[0].id));
 go('players');
 const rows=()=>run('rankRows()').split('<tbody>')[1].split('</tbody>')[0];
 assert.equal(rows().match(/<tr>/g).length,online.players.length);
 run('filters.ext=true');
 assert.match(run('rankRows()'),/FK/);
 assert.equal(rows().match(/<td>/g).length+ (rows().match(/<td class/g)||[]).length,run('advanced.length+2')*online.players.length);
 run("sorting('kpr')");
 assert.ok(rows().split('</tr>')[0].includes([...online.players].sort((a,b)=>b.extended.kpr-a.extended.kpr)[0].id));
 run("filters.ext=false;sorting('rating');sorting('matches');filterBy('q',' q1nce_ ')");
 assert.equal(rows().match(/<tr>/g).length,1);
 assert.match(rows(),/Замена за demych/);
 const index=online.players.findIndex(p=>p.id==='76561199109745015');
 assert.ok(rows().includes('<small>'+(index+1)+'</small>'));
 assert.match(go('player/76561198332241457/matches'),/Возвращение/);
 assert.match(go('player/76561199109745015'),/Сильные стороны/);
 const line=run('chart(byId("76561199109745015"))').split('<polyline points="')[2].split('"')[0];
 assert.equal(line.trim().split(' ').length,online.players[index].matchHistory.length-4);
 go('players','Все матчи');assert.ok(!run('currentStats.onlineRating'));
});
test('Лобби 70 игроков, пересборка и смена раунда через обработчики интерфейса',()=>{
 const {run,go}=harness();
 go('draft');
 run("addNames(Array.from({length:70},(_,i)=>'User'+i).join(',')+',user1,User0')");
 assert.equal(run('lobby.ids.length'),70);
 const first=run('lobby.ids.join()');
 run('step(2);lobby.ids.slice(0,4).forEach(captain);step(3);step(4);createTeams();createTeams(true)');
 assert.equal(run('group().reserve.length'),50);
 assert.equal(run('lobby.ids.join()'),first);
 assert.equal(run('new Set(lobby.teams.flat()).size'),20);
 assert.doesNotMatch(run('resultView()').replace(/<[^>]+>/g,''),/NaN|undefined|Infinity|\d+\.\d{3}/);
 run('createTeams(false,true)');
 const second=run('lobby.ids.join()');
 assert.notEqual(first,second);
 go('draft','Все матчи');assert.equal(run('lobby.ids.length'),0);
 go('draft');assert.equal(run('lobby.ids.join()'),second);
 run('exchange(lobby.teams[0][1]);exchange(lobby.teams[1][1]);undo()');
 assert.equal(run('lobby.teams.every((t,i)=>t[0]===lobby.caps[i])'),true);
 run('clearLobby();undo()');assert.equal(run('lobby.ids.length'),70);
});
const check=s=>assert.doesNotMatch(s.replace(/<[^>]+>/g,' ').replace(/\b\d{2}\.\d{2}\.\d{4}\b/g,''),/NaN|undefined|Infinity|\d+\.\d{3,}/);
test('Таблица и профили без длинных дробей',()=>{
 const {run,go}=harness();
 check(go('players'));check(run('filters.ext=true;ranking()'));
 for(const p of online.players)check(go('player/'+p.id));
});
test('Профили, таблица и моменты работают при каждом выборе турнира',()=>{
 const {go,run}=harness();
 for(const [t,obj] of Object.entries(data.tournaments)){
 go('players',t);assert.match(run('filters.ext=true;rankRows()'),/%/);
 for(const p of obj.players){
 const path='player/'+p.id;
 assert.match(go(path,t),/Сильные стороны/);
 for(const tab of ['details','matches','maps','videos','teams']){
 const s=go(path+'/'+tab,t);check(s);
 if(tab==='videos'&&p.matchHistory.some(h=>h.clip))assert.match(s,/clip\//);
 if(tab==='teams')assert.match(s,/С кем играл/);
 }
 }
 const videos=go('videos',t);
 assert.equal((videos.match(/href="#\/clip\//g)||[]).length,obj.players.flatMap(p=>p.matchHistory.filter(h=>h.clip)).length);
 assert.ok(!videos.includes('<video'));
 }
});
test('Все матчи и карты, все ролики, переходы и пустые состояния',()=>{
 const {go,run}=harness();
 for(const m of data.allMatches){
 for(const a of m.maps){
 const html=go('match/'+m.matchId+'/'+a.map,'Все матчи');check(html);
 for(const p of a.players)assert.ok(html.includes(p.id));
 }
 for(const [i,c] of (m.clips||[]).entries()){
 const html=go('clip/'+m.matchId+'/'+i,m.tournament);
 assert.ok(html.includes(c.url));assert.equal(html.match(/<video/g).length,1);
 }
 }
 for(const page of ['matches','maps','balance','compare','help','winners','videos'])check(go(page));
 assert.match(run("filters.demo=true;mediaRows()"),/События/);
 assert.match(go('player/no-id'),/не найдены/);
 assert.match(run("duel('DPR',0.32,0.44,true)"),/good">0.32/);
});
test('5×5 с закреплением за B, независимый перебор и невозможные условия',()=>{
 const {run,go}=harness();
 go('balance');run('players.slice(0,10).forEach(p=>toggleMember(p.id));lobby.ids.sort();lock(lobby.ids[0],"B");lock(lobby.ids[6],"A");createTeams()');
 assert.ok(run('lobby.teams[1].includes(lobby.ids[0])'));
 const pool=run('evaluated().flatMap(t=>t.rows)');
 let best=Infinity;
 for(let mask=0;mask<1024;mask++){
 const side=pool.filter((_,i)=>mask&(1<<i));
 if(side.length!==5||side.some(p=>p.id===pool.map(x=>x.id).sort()[0])||!side.some(p=>p.id===pool.map(x=>x.id).sort()[6]))continue;
 best=Math.min(best,Math.abs(pool.reduce((s,p)=>s+(side.includes(p)?p.score:-p.score),0)));
 }
 assert.ok(Math.abs(run('Math.abs(evaluated()[0].total-evaluated()[1].total)')-best)<1e-10);
 run('lobby.ids.slice(0,6).forEach(id=>lock(id,"A"));createTeams()');
 assert.equal(run('lobby.teams.length'),0);
});

test('Разметка экранов, ссылки, синтаксис обработчиков и диалогов',()=>{
 const {go,run,el}=harness();
 const checked=new Set();
 function checkHTML(s){
  for(const [,value] of s.matchAll(/\bon\w+="([^"]*)"/g)){
   const handler=value.replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
   if(!checked.has(handler)){new vm.Script('(function(event){'+handler+'})');checked.add(handler)}
  }
  for(const [,k] of s.matchAll(/href="#\/([^/?]+)/g))assert.ok(run('Object.hasOwn(pages,'+JSON.stringify(k)+')'),k);
 }
 for(const route of ['players','home','matches','videos','balance','draft','maps','compare','help','winners','clip/14908556/0','match/14908556','player/76561198849641921']){
  checkHTML(go(route));
  for(const node of ['#bar','#rail','#dock'])checkHTML(el(node).innerHTML);
 }
 for(const call of ['more','settings','searchDialog','bulk']){
  run(call+'()');checkHTML(el('#popup').innerHTML);
 }
 assert.ok(checked.size>30);
});
test('Раздельные фильтры, избранное, карта и сравнение',()=>{
 const {go,run}=harness();
 go('players');run('favorite(players[0].id);filterBy("fav",true)');
 assert.equal(run("rankRows().split('<tbody>')[1].match(/<tr>/g).length"),1);
 go('matches');run("filterBy('number','14908556')");
 assert.equal(run('matchRows().match(/class="match line"/g).length'),1);
 go('matches','Все матчи');assert.equal(run('filters.number'),undefined);
 go('players');assert.ok(run('filters.fav'));
 go('videos');run("filterBy('map','de_mirage');filterBy('kind','4')");
 assert.ok(run("filteredClips(filters).every(c=>c.map==='de_mirage'&&c.kills===4)"));
 assert.match(go('compare/'+online.players.slice(0,2).map(p=>p.id).join('/')),/Общие карты/);
});
test('70 участников с реальной выборкой и гостями, ротация и отмена',()=>{
 const {go,run}=harness();
 go('draft');
 run("addNames(players.map(p=>p.id).concat(Array.from({length:70-players.length},(_,i)=>'Guest '+i)).join(','))");
 run('step(2);lobby.ids.slice(0,4).forEach(captain);step(3);step(4);createTeams()');
 assert.equal(run('lobby.ids.length'),70);
 const first=run('JSON.stringify(lobby.teams)');
 const reserve=run('group().reserve.slice(0,16).map(p=>p.id).join()');
 run('createTeams(false,true)');
 assert.equal(run('group().main.slice(4).map(p=>p.id).join()'),reserve);
 run('undo()');assert.equal(run('JSON.stringify(lobby.teams)'),first);
 assert.equal(run('group().reserve.length'),50);
});
test('Пересчёт 5×5 после обмена, восстановление и блокировка гостевых дубликатов',()=>{
 const {go,run}=harness();go('balance');
 run('players.slice(0,10).forEach(p=>toggleMember(p.id));createTeams()');
 const before=run('evaluated()[0].total');
 const delta=run('evaluated()[1].rows[0].score-evaluated()[0].rows[0].score');
 run('exchange(lobby.teams[0][0]);exchange(lobby.teams[1][0])');
 assert.ok(Math.abs(run('evaluated()[0].total')-before-delta)<1e-10);
 run('restore(1)');assert.equal(run('evaluated()[0].total'),before);
 run("clearLobby();addNames('Vega, Vega, vega, <img onerror=alert(1)>')");
 assert.equal(run('lobby.ids.length'),2);
 assert.ok(!run('registration()').includes('<img onerror'));
});
test('Профиль 3.6 — периоды, взвешивание, K/D и малая выборка',()=>{
 const {go,run}=harness();
 go('player/'+online.players[0].id);
 for(const axis of ['rating','kd','adr','kast'])for(const n of [5,10,20,0]){
 const a=run(`graphSeries(players[0],"${axis}",${n})`);
 assert.equal(a.length,Math.min(n||1000,online.players[0].matchHistory.length));
 assert.ok(Number.isFinite(a.at(-1).rolling));
 }
 assert.equal(run("periodValue([{kills:4,deaths:0}],'kd')"),null);
 assert.equal(run("periodValue([{rounds:1,adr:10},{rounds:3,adr:30}],'adr')"),25);
 assert.equal(run("lower('dpr')"),true);
 assert.match(run('overview({...players[0],matchHistory:players[0].matchHistory.slice(0,1)})'),/Пока рано/);
 assert.equal(run("periodValue([{rating:null}],'rating')"),null);
});
test('Очередь 20–100, обмен, выход, добавление и полный откат',()=>{
 for(const n of [20,21,24,30,40,50,60,70,71,100]){
 const {go,run}=harness();go('draft');
 run(`addNames(Array.from({length:${n}},(_,i)=>'Guest'+i).join(','));lobby.caps=lobby.ids.slice(0,4);createTeams()`);
 assert.equal(run('validLobby(lobby)'),true);
 assert.equal(run('group().reserve.length'),n-20);
 const before=run('JSON.stringify(lobby)');
 run('createTeams(false,true)');
 assert.equal(run('lobby.rounds.length'),1);
 assert.equal(run('lobby.rounds[0].active.length'),20);
 run('undo()');assert.equal(run('JSON.stringify(lobby)'),before);
 run("toggleMember(lobby.ids.at(-1));addNames('newMember');createTeams()");
 assert.equal(run('lobby.ids.length'),n);assert.equal(run('validLobby(lobby)'),true);
 assert.equal(run("validLobby({...lobby,ids:[\"guest_');alert(1)//\"]})"),false);
 }
});
test('Клатчи, мультикиллы и превью согласуются с исходными данными',()=>{
 for(const p of data.tournaments['Все матчи'].players){
 if(!p.extra||!p.extended)continue;
 const x=p.extra,e=p.extended;
 assert.equal(x.double+x.triple+e.quad+e.ace,e.multi);
 assert.equal(x.v1+x.v2+e.v3+e.v4+e.v5,e.won);
 }
 const {run}=harness();
 for(const name of run('[...posters]'))assert.ok(fs.existsSync('docs/img/clips/'+name+'.webp'));
});
