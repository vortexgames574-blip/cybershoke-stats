'use strict';
function matchMeta(m){
 return [m.tournament,/^BO[135]$/i.test(m.format)?m.format:'',m.confirmedScore].filter(Boolean).map(esc).join(' · ');
}
function matchRow(m){
 const map=m.maps.find(a=>route[0]==='matches'&&a.map===filters.map)||m.maps[0];
 return link('match/'+m.matchId+'/'+map.map,`<span class="thumb">${art(map.map)}</span><span class="grow">№ ${m.matchId}<small>${matchMeta(m)}</small></span><span class="mapnames">${m.maps.map(a=>mapName(a.map)).join(' · ')}</span>${icon('right')}`,'match line');
}
function mapSelect(){
 return select('Карта',[['','Все карты'],...currentStats.mapStats.map(m=>[m.map,mapName(m.map)])],filters.map,"filterBy('map',this.value)");
}
function controls(){
 return mapSelect()+playerSelect('Все игроки',filters.player,"filterBy('player',this.value)");
}
function matchesPage(){
 if(route[1]){filters={map:route[1],player:route[2]||''};storage.set('matches'+tournament,filters)}
 return heading('Матчи',share())+`<div class="tools">${field('number','Номер матча')}${controls()}${action("location.hash=url('matches');resetFilters()",'Сбросить')}</div><section id="results">${matchRows()}</section>`;
}
function matchRows(){
 return games.filter(m=>m.matchId.includes((filters.number||'').replace(/[№# ]/g,''))&&m.maps.some(a=>(!filters.map||filters.map===a.map)&&(!filters.player||a.players.some(p=>p.id===filters.player)))).map(matchRow).join('')||empty();
}
function filterMapRows(input){
 for(const row of input.parentNode.querySelectorAll("a"))row.hidden=!row.textContent.toLowerCase().includes(input.value.trim().toLowerCase());
}
function mapsPage(){
 const sort=filters.order||'matches';
 return heading('Карты',select('Сортировка',[['matches','По числу игр'],['avgKd','По K/D'],['avgRating','По рейтингу']],sort,"filterBy('order',this.value);render()"))+
 `<div class="gallery">${[...currentStats.mapStats].sort((a,b)=>b[sort]-a[sort]).map(m=>`<section>${link('matches/'+m.map,art(m.map)+`<b>${mapName(m.map)} · ${m.matches}</b>`,'cover')}<div class="line">K/D ${num(m.avgKd)} · Рейтинг ${num(m.avgRating)}</div><details><summary>Игроки · ${m.topPlayers.length}</summary><input type="search" aria-label="Поиск на карте" placeholder="Поиск игрока" oninput="filterMapRows(this)">${m.topPlayers.map(p=>link('player/'+p.id,`${person(byId(p.id))}<small>×${p.matches}</small>${rate(p.avgRating)}`,'row line')).join('')}</details></section>`).join('')}</div>`;
}
function matchPage(){
 const m=games.find(x=>x.matchId===route[1]);
 if(!m)return missing();
 const a=m.maps.find(x=>x.map===route[2])||m.maps[0];
 const entry=id=>byId(id)?.matchHistory.find(h=>h.matchId===m.matchId&&h.map===a.map);
 const first=a.players[0].id,side=[first,...(entry(first)?.teammates||[])];
 const team=(name,list)=>block(name,`<div class="score labels"><span>Игрок</span><span>K/D/A</span><span>ADR</span><span>KAST</span><span>RTG</span></div>`+
 list.map(p=>{
 const h=entry(p.id);
 return link('player/'+p.id,`<div>${person(byId(p.id)||p)}${h?.role?`<small class="note">${esc(h.role)}</small>`:''}</div><span>${p.kills}/${p.deaths}/${p.assists}<small class="phone-stat">ADR ${num(p.adr)}<br>KAST ${num(p.kast)}%</small></span><span>${num(p.adr)}</span><span>${num(p.kast)}%</span>${rate(h?.rating??p.rating)}`,'score');
 }).join('')+`<div class="line">Убийства ${sum(list.map(p=>p.kills))} · Средний ADR ${num(mean(list.map(p=>p.adr)))} · KAST ${num(mean(list.map(p=>p.kast)))}%</div>`);
 const confirmed=side.length===5&&a.players.length===10&&a.players.filter(p=>side.includes(p.id)).length===5;
 return `<div class="row heading">${back()}<h1>Матч № ${m.matchId}</h1>${share()}</div>
 <section class="banner">${art(a.map)}<div><small>${matchMeta(m)}</small><h1>${mapName(a.map)} ${esc(a.confirmedScore)}</h1></div><a class="btn" target="_blank" rel="noopener" href="https://cybershoke.net/ru/match/${m.matchId}">CYBERSHOKE ↗</a></section>
 <div class="tabs">${m.maps.map((x,i)=>link('match/'+m.matchId+'/'+x.map,(i+1)+' · '+mapName(x.map),a===x?'active':'')).join('')}</div>
 ${confirmed?`<div class="teamgrid">${team('Команда A',a.players.filter(p=>side.includes(p.id)))}${team('Команда B',a.players.filter(p=>!side.includes(p.id)))}</div>`:team('Игроки · составы не подтверждены',a.players)}
 <h2>Видео карты</h2>${cards(clips.filter(c=>c.m===m&&c.map===a.map))}`;
}
function poster(c){
 const name=c.url.split('/').pop().split('.')[0];
 return posters.has(name)?'<img class="poster" loading="lazy" src="img/clips/'+encodeURIComponent(name)+'.webp" alt="" onerror="this.remove()">':'<small class="fallback">Обложка карты</small>';
}
function cards(list){
 if(!list.length)return empty('Для этой выборки нет видеозаписей.');
 return `<div class="gallery">${list.map(c=>`<section>${link('clip/'+c.id,art(c.map)+poster(c)+`<span class="play">${icon('play')}</span><b>${mapName(c.map)}</b><strong>${c.kills}K</strong>`,'cover')}<div class="row line">${profileLink(c.p)}<small>Раунд ${c.round}</small></div></section>`).join('')}</div>`;
}
function gallery(){
 const demo=filters.demo;
 const opts=demo?[['ace','Эйс'],['quad','4K'],['v3','1v3'],['v4','1v4'],['v5','1v5']]:uniq(clips.map(c=>c.kills)).sort().map(k=>[k,k+'K']);
 return heading('Хайлайты')+`<div class="tabs">${[false,true].map((x,i)=>action(`filterBy('demo',${x});filterBy('kind','');render()`,i?'События без видео':'Видео · '+clips.length,!!demo===x?'active':'')).join('')}</div>
 <div class="tools">${controls()}${select('Событие',[['','Все события'],...opts],filters.kind,"filterBy('kind',this.value)")}${action('resetFilters()','Сбросить')}</div><div id="results">${mediaRows()}</div>`;
}
function events(pool,f={}){
 const rows=pool.flatMap(p=>p.matchHistory.filter(h=>!h.clip&&(!f.map||h.map===f.map)).map(h=>({p,h,tags:eventTags(h.detail).filter(t=>!f.kind||t.key===f.kind)}))).filter(x=>x.tags.length).sort((a,b)=>b.h.matchId-a.h.matchId);
 return block('События из демок без видео',rows.map(({p,h,tags})=>`<div class="line row">${profileLink(p)}${link('match/'+h.matchId+'/'+h.map,`<span>${tags.map(t=>t.title).join(' · ')}<small>${mapName(h.map)} · № ${h.matchId}</small></span>`)}</div>`).join('')||empty('Нет событий без видео'));
}
function filteredClips(f){
 return clips.filter(c=>(!f.map||f.map===c.map)&&(!f.player||c.playerId===f.player)&&(!f.kind||+f.kind===c.kills));
}
function mediaRows(){
 return filters.demo?events(players.filter(p=>!filters.player||p.id===filters.player),filters):cards(filteredClips(filters));
}
function cinema(){
 const c=clips.find(x=>x.id===route.slice(1).join('/'));
 if(!c)return missing();
 let list=filteredClips(storage.get('videos'+tournament,{}));
 if(!list.includes(c)||list.length===1)list=clips;
 const i=list.indexOf(c),next=d=>'clip/'+list[(i+d+list.length)%list.length].id;
 return `<div class="row heading">${back()}<h1>${mapName(c.map)} · ${c.kills}K</h1>${share()}</div>
 <section class="cinema"><video controls autoplay playsinline preload="metadata" src="${esc(c.url)}" onerror="if(this.isConnected)$('#mediaError').hidden=false"></video>
 <p id="mediaError" hidden>Не удалось загрузить видео. <a target="_blank" rel="noopener" href="${esc(c.url)}">Открыть источник ↗</a></p>
 <div class="row line">${profileLink(c.p)}${link('match/'+c.m.matchId+'/'+c.map,'Раунд '+c.round+' · № '+c.m.matchId)}</div>
 <div class="row line" id="swipe" ontouchstart="this.x=event.touches[0].clientX;this.y=event.touches[0].clientY" ontouchend="swipeVideo(this,event)">${list.length>1?link(next(-1),'← Назад','btn'):''}${i+1} / ${list.length}${list.length>1?link(next(1),'Далее →','btn'):''}</div></section>`;
}
function swipeVideo(el,e){
 const t=e.changedTouches[0],dx=t.clientX-el.x;
 if(Math.abs(dx)>60&&Math.abs(t.clientY-el.y)<40)el.querySelectorAll('a')[dx<0?1:0]?.click();
}
