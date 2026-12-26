'use strict';
history.scrollRestoration='manual';
const pages={home,players:ranking,player:profile,matches:matchesPage,match:matchPage,maps:mapsPage,videos:gallery,clip:cinema,compare:comparePage,balance:organizer,draft:organizer,
 winners:()=>heading('Победители')+'<section id="tab-home" class="pad"><div id="home-winners-root"></div></section>',
 help:()=>heading('Справка',action("$('#feedback').showModal()",'Обратная связь'))+block('Частые вопросы','<div id="faq" class="pad">Загрузка…</div>')+glossary()
};
const logo=`<img width="34" height="34" src="img/g192.png" alt="GEIMERI · Главная"><span>GEIMERI <em>STATS</em></span>`;
function navItem(k){
 const selected=({player:'players',match:'matches',clip:'videos'})[route[0]]||route[0];
 return `<a href="${url(k)}" title="${names[k]}" aria-label="${names[k]}" ${k===selected?'aria-current="page"':''}>${icon(k)}<span>${names[k]}</span></a>`;
}
function shell(){
 const keys=Object.keys(names);
 document.body.classList.toggle('slim',storage.get('slim',false));
 $('#rail').innerHTML=link('home',logo,'brand')+keys.map((k,i)=>([0,6,8].includes(i)?`<small>${({0:'Статистика',6:'Организация',8:'Сообщество'})[i]}</small>`:'')+navItem(k)).join('')+
 action("storage.set('slim',!storage.get('slim',false));shell()",icon('menu')+'<span>Свернуть</span>','fold','Размер меню');
 $('#dock').innerHTML=keys.slice(0,4).map(navItem).join('')+action('more()',icon('menu')+'Ещё');
 $('#bar').innerHTML=link('home',logo,'brand')+`<div class="tourney">${icon('winners')}<small>Турнир</small>${select('Турнир',Object.keys(db.tournaments).map(k=>[k,k]),tournament,'changeTournament(this.value)')}</div>${action("searchDialog()",icon('search')+'<span>Поиск игрока</span><kbd>Ctrl K</kbd>','search','Поиск игрока')}${action("searchDialog(true)",icon('star'),'square','Избранные игроки')}`;
}
function more(){modal('Ещё','<nav>'+Object.keys(names).slice(4).map(navItem).join('')+'</nav>')}
function changeTournament(t){
 const k=route[0];
 location.hash=url(({player:'players',match:'matches',clip:'videos'})[k]||k,t);
}
function searchDialog(fav=false){
 modal(fav?'Избранные':'Найти игрока',`<input autofocus type="search" aria-label="Ник или Steam ID" placeholder="Ник или Steam ID" oninput="searchResults(this.value,${fav})"><div id="hits"></div>`);
 searchResults('',fav);
}
function searchResults(q,fav){
 const all=db.tournaments['Все матчи'].players;
 const items=all.filter(p=>found(p,q)&&(!fav||storage.get('fav',[]).includes(p.id)));
 const row=p=>`<a class="row line" href="${url('player/'+p.id,byId(p.id)?tournament:'Все матчи')}">${person(p)}<small>${byId(p.id)?'#'+(players.indexOf(byId(p.id))+1):'Все матчи'}</small></a>`;
 const recent=storage.get('recent',[]).map(id=>all.find(p=>p.id===id)).filter(Boolean);
 $('#hits').innerHTML=(!fav&&!q&&recent.length?'<h3>Недавно смотрели</h3>'+recent.map(row).join('')+'<h3>Все игроки</h3>':'')+(items.map(row).join('')||empty(fav?'Добавьте игроков звёздочкой в профиле.':'Игрок не найден'));
}
function home(){
 const moreLink=(k,title)=>link(k,title+icon('right'),'more');
 return `<section class="hero">${art('arena')}<div><div class="row"><small>GEIMERI &nbsp; / &nbsp; COUNTER-STRIKE 2</small>${share()}</div>
 <h1>${esc(tournament)}</h1><div class="numbers">${metric('Игроки',players.length)}${metric('Матчи',games.length)}${metric('Карты',sum(games.map(m=>m.maps.length)))}</div></div></section>
 <small class="stamp">Обновлено ${new Date(db.generatedAt).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'})}</small><div class="quick">${link('players',icon('players')+'Рейтинг','primary')}${link('balance',icon('balance')+'Баланс 5×5','btn')}${link('draft',icon('draft')+'Драфт 4×','btn')}${link('compare',icon('compare')+'Сравнить','btn')}</div>
 <div class="split">${block('Топ игроков',compact(players.slice(0,5)),moreLink('players','Все игроки'))}
 ${block('Последние матчи',games.slice(0,5).map(matchRow).join('')||empty('Нет матчей'),moreLink('matches','Все матчи'))}</div>
 <div class="row heading"><h2>Последние хайлайты</h2>${moreLink('videos','Все видео')}</div>${cards(clips.slice(0,3))}`;
}
function render(){
 const k=route[0];
 document.title=(names[k]||({player:displayName(byId(route[1])),match:'Матч '+route[1],clip:'Хайлайт'})[k]||'Главная')+' · GEIMERI Stats';
 const video=$('video');
 if(video?.pause){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
 view.innerHTML=Object.hasOwn(pages,k)?pages[k]():missing();
 if(k==='winners')window.renderWinners();
 if(k==='help')fetch('faq.html').then(r=>r.text()).then(s=>{if($('#faq'))$('#faq').innerHTML=s}).catch(()=>showToast('Справка недоступна'));
}
function missing(){return empty('Раздел или запись не найдены. '+link('home','На главную','more'))}
function refreshList(){
 const fn={players:rankRows,matches:matchRows,videos:mediaRows,balance:poolRows,draft:poolRows}[route[0]];
 if(fn&&$('#results'))$('#results').innerHTML=fn();
}
function goBack(){if(history.state?.inside)history.back();else location.hash=url(({player:'players',match:'matches',clip:'videos'})[route[0]]||'home')}
let position=history.state||{}, activeURL;
function navigate(){
 clearTimeout(saveTimer);
 for(const d of document.querySelectorAll('dialog[open]'))d.close();
 const [path,params]=location.hash.slice(2).split('?');
 route=(path||'home').split('/');
 let t=new URLSearchParams(params).get('t')||storage.get('t',null);
 if(!t)try{t=localStorage.getItem('geimeri:lastTournament')}catch{}
 tournament=Object.hasOwn(db.tournaments,t)?t:db.tournaments['25.12.2026']?'25.12.2026':db.tournaments.Онлайн?'Онлайн':'Все матчи';
 if(!new URLSearchParams(params).has('t')){
  if(['clip','match'].includes(route[0])&&tournament!=='Все матчи'){
   const source=db.allMatches.find(m=>m.matchId===route[1]);
   if(source&&Object.hasOwn(db.tournaments,source.tournament))tournament=source.tournament;
  }
  if(route[0]==='player'&&!db.tournaments[tournament].players.some(p=>p.id===route[1]))tournament='Все матчи';
 }
 storage.set('t',tournament);
 currentStats=db.tournaments[tournament];
 players=currentStats.players;
 games=db.allMatches.filter(m=>tournament==='Все матчи'||(m.tournament||'Без турнира')===tournament).sort((a,b)=>b.matchId-a.matchId);
 clips=games.flatMap(m=>(m.clips||[]).map((c,i)=>({...c,m,id:m.matchId+'/'+i,p:byId(c.playerId)}))).filter(c=>c.p);
 filters=storage.get(route[0]+tournament,{});
 position=history.state||{inside:!!activeURL};
 history.replaceState(position,'',url(route.join('/')));
 activeURL=location.href;
 shell();render();
 view.focus({preventScroll:true});
 scrollTo(0,position.y||0);
 const table=$('.table-scroll');
 if(table){table.scrollTop=position.top||0;table.scrollLeft=position.left||0}
}
function savePosition(){
 if(activeURL!==location.href)return;
 const table=$('.table-scroll');
 history.replaceState({...position,y:scrollY,top:table?.scrollTop,left:table?.scrollLeft},'');
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#/"]');
 if(a){savePosition();if(popup.open)popup.close()}
},true);
let saveTimer;
document.addEventListener('scroll',()=>{
 $('#up').hidden=scrollY<550;
 clearTimeout(saveTimer);saveTimer=setTimeout(savePosition,140)
},true);
$('#up').onclick=()=>scrollTo(0,0);
document.addEventListener('keydown',e=>{
 if(db&&!$('dialog[open]')&&(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!e.target.matches('input,textarea,select')))){
 e.preventDefault();searchDialog()
 }
});
async function start(){
 try{
 db=await repository.load();navigate();
 window.addEventListener('hashchange',navigate);
 }catch(e){console.error(e);view.innerHTML=empty('Не удалось открыть статистику. '+action('location.reload()','Повторить'))}
}
start();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(console.warn);
