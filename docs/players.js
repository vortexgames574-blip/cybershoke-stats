'use strict';
const stats={
 rating:['Рейтинг','Турнирный рейтинг с учётом объёма игры'],skill:['Skill','Качество игры до поправки на участие'],
 kd:['K/D','Убийства на одну смерть'],matches:['Матчи','Серии с участием игрока'],maps:['Карты','Сыгранные карты'],rounds:['Раунды','Сыгранные раунды'],
 avgAdr:['ADR','Средний урон за раунд'],avgKast:['KAST %','Доля раундов с убийством, помощью, выживанием или разменом'],
 kills:['K','Убийства'],deaths:['D','Смерти'],assists:['A','Помощь в убийствах'],
 kpr:['KPR','Убийства за раунд'],dpr:['DPR','Смерти за раунд, меньше лучше'],hsPct:['HS %','Доля убийств в голову'],
 fk:['FK','Первые убийства'],fd:['FD','Первые смерти'],entry:['FK−FD','Разница первых убийств и смертей'],
 multi:['2K+','Раунды с двумя и более убийствами'],won:['Клатчи','Выигранные клатчи'],attempts:['Попытки','Разыгранные клатчи'],
 flash:['FA','Помощь световой гранатой'],utilityPR:['UD/R','Урон гранатами за раунд'],utility:['UD','Общий урон гранатами'],blinded:['EF','Ослеплённые соперники'],
 ace:['5K','Раунды с пятью убийствами'],quad:['4K','Раунды с четырьмя убийствами'],v3:['1v3','Клатчи против троих'],v4:['1v4','Клатчи против четверых'],v5:['1v5','Клатчи против пятерых'],hs:['HS','Убийства в голову']
};
const basic=Object.keys(stats).slice(0,11),advanced=['rating','skill','rounds',...Object.keys(stats).slice(11)];
const val=(p,k)=>({rating:p.tournamentScore??p.adjustedRating,skill:p.quality??p.avgRating,maps:p.matchHistory.length}[k]??p[k]??p.extended?.[k]);
const avg=k=>mean(players.map(p=>val(p,k)).filter(Number.isFinite));
const lower=k=>['dpr','fd','deaths'].includes(k);
const rank=p=>players.indexOf(p)+1;
const glossary=()=>block('Показатели',Object.values(stats).map(([k,v])=>`<div class="line row"><b>${k}</b><span>${v}</span></div>`).join(''));
function compact(list){
 return `<div class="compact labels"><span>#</span><span>Игрок</span><span>Матчи</span><span>K/D</span><span>Рейтинг</span></div>`+list.map(p=>link('player/'+p.id,
 `<small>${rank(p)}</small>${person(p)}<span>${p.matches}</span><span>${fixed(p.kd)}</span>${rate(val(p,'rating'))}`,'compact')).join('');
}
function playerSelect(label,v,fn,exclude){
 return select(label,[['',label],...players.filter(p=>p.id!==exclude).map(p=>[p.id,displayName(p)]).sort((a,b)=>a[1].localeCompare(b[1]))],v,fn);
}
function sorting(k){
 const left=$('.table-scroll')?.scrollLeft||0;
 filters.asc=(filters.sort||'rating')===k?!filters.asc:false;
 filterBy('sort',k);
 if($('.table-scroll'))$('.table-scroll').scrollLeft=left;
}
function tableFields(){return filters.ext?advanced:basic}
function settings(){
 modal('Фильтры и столбцы',`<div class="tools"><label>Минимум матчей${field('min','0','number')}</label><label>Минимум карт${field('maps','0','number')}</label></div>
 <label class="check"><input type="checkbox" ${filters.fav?'checked':''} onchange="filterBy('fav',this.checked)">Только избранные</label>
 <h3 class="desktop">Столбцы</h3><div class="checks desktop">${tableFields().map(k=>`<label class="check"><input type="checkbox" ${!filters['hide'+k]?'checked':''} onchange="filterBy('hide${k}',!this.checked)">${stats[k][0]}</label>`).join('')}</div>
 <div class="tools">${action('popup.close();resetFilters()','Сбросить')}${action('popup.close()','Готово','primary')}</div>`)
}
function ranking(){
 const sort=filters.sort||'rating';
 return heading('Игроки',action("modal('Справка',glossary())",icon('help'),'square','Значения показателей'))+
 `<div class="tools">${field('q','Ник или Steam ID')}${action('settings()',icon('filter')+'Фильтры')}
 ${action("filters.ext=!filters.ext;filters.sort='rating';filters.asc=false;saveFilters()",filters.ext?'Основная':'Расширенная','desktop')}
 ${link('compare',icon('compare')+'Сравнить','btn')}</div>
 <div class="tools mobile">${select('Сортировка',Object.keys(stats).map(k=>[k,stats[k][0]]),sort,"filters.sort=this.value;saveFilters()")}${action("filters.asc=!filters.asc;saveFilters()",filters.asc?'↑':'↓','square','Порядок сортировки')}</div>
 <div id="results">${rankRows()}</div>`;
}
function choose(id){
 let a=storage.get('pair'+tournament,[]).filter(byId);
 a=a.includes(id)?a.filter(x=>x!==id):[...a,id].slice(-2);
 storage.set('pair'+tournament,a);
 if(a.length===2){storage.set('pair'+tournament,[]);location.hash=url('compare/'+a.join('/'))}
 else{refreshList();if(a.length)showToast('Выберите второго игрока')}
}
function rankRows(){
 const sort=filters.sort||'rating';
 const cols=tableFields().filter(key=>!filters['hide'+key]);
 const favorites=storage.get('fav',[]);
 const pair=storage.get('pair'+tournament,[]);
 const rows=players.filter(p=>
   found(p,filters.q||'')&&p.matches>=(+filters.min||0)&&
   p.matchHistory.length>=(+filters.maps||0)&&(!filters.fav||favorites.includes(p.id))
 );
 // Sort a filtered copy. The position in players remains the tournament rank.
 rows.sort((a,b)=>{
   const x=val(a,sort),y=val(b,sort);
   if(x==null||y==null)return Number(x==null)-Number(y==null);
   return filters.asc?x-y:y-x;
 });
 if(!rows.length)return empty()+action('resetFilters()','Сбросить фильтры');
 const means=Object.fromEntries(cols.map(x=>[x,avg(x)]));
 function cell(p,key){
   const value=val(p,key);
   const relative=['avgAdr','avgKast','hsPct','kpr','dpr','kd','skill'].includes(key);
   const color=relative?tone(value,means[key],lower(key)):'';
   return `<td class="${color}">${key==='rating'?rate(value):num(value)}</td>`;
 }
 function header(key){
   const sorted=key===sort;
   const arrow=sorted?(filters.asc?'↑':'↓'):'↕';
   const order=sorted?(filters.asc?'ascending':'descending'):'none';
   const [label,description]=stats[key];
   const button=action(`sorting('${key}')`,label+' '+arrow,sorted?'active':'',label+' · '+description);
   return `<th aria-sort="${order}">${button}</th>`;
 }
 function row(p){
   const roles=uniq(p.matchHistory.map(h=>h.role).filter(Boolean));
   const marker=roles.length?`<small title="${esc(roles.join(', '))}">⇄</small>`:'';
   const label=`<small>${rank(p)}</small>${person(p)}${marker}`;
   const compare=action(`choose('${p.id}')`,icon('compare'),pair.includes(p.id)?'primary square':'square','Выбрать для сравнения');
   return `<tr><td>${link('player/'+p.id,label)}</td>${cols.map(key=>cell(p,key)).join('')}<td>${compare}</td></tr>`;
 }
 return `<section class="mobile">${compact(rows)}</section>
 <div class="table-scroll desktop"><table>
 <thead><tr><th>Игрок</th>${cols.map(header).join('')}<th>Сравнить</th></tr></thead>
 <tbody>${rows.map(row).join('')}</tbody></table></div>`;
}
const historyOf=p=>[...p.matchHistory].sort((a,b)=>a.matchId-b.matchId);
const weighted=a=>sum(a.map(h=>h.rating*(h.rounds||1)))/sum(a.map(h=>h.rounds||1));
const form=p=>weighted(historyOf(p).slice(-5));
const mapsOf=p=>uniq(p.matchHistory.map(h=>h.map));
const mapScore=(p,k)=>weighted(p.matchHistory.filter(h=>h.map===k));
function chart(p){
 const rows=historyOf(p), high=Math.max(1.5,...rows.map(h=>h.rating))*1.12;
 const x=i=>100*(i+.5)/rows.length,y=v=>100-100*v/high;
 const series=rows.map((h,i)=>i<4?null:weighted(rows.slice(i-4,i+1)));
 const points=a=>a.map((v,i)=>v==null?'':x(i)+','+y(v)).join(' ');
 return `<div class="pad"><div class="row"><small>● Рейтинг карты</small><small class="good">● Среднее за 5 карт</small></div>
 <div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none">
 <path d="M0 ${y(1)}H100" stroke="#64758c" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>
 <polyline points="${points(rows.map(h=>h.rating))}" stroke="#599dff"/>
 <polyline points="${points(series)}" stroke="#57dcb4"/></svg>
 ${rows.map((h,i)=>`<button aria-label="${mapName(h.map)} ${fixed(h.rating)}" style="left:${x(i)}%;top:${y(h.rating)}%" onfocus="point('${p.id}',${i})" onpointerenter="point('${p.id}',${i})" onclick="point('${p.id}',${i})"></button>`).join('')}</div>
 <input type="range" min="0" max="${rows.length-1}" value="${rows.length-1}" aria-label="Выбрать карту на графике" oninput="point('${p.id}',+this.value)">
 <div id="point">${pointLabel(rows.at(-1))}</div></div>`;
}
const pointLabel=h=>link('match/'+h.matchId+'/'+h.map,`№ ${h.matchId} · ${mapName(h.map)} · ${rate(h.rating)} ${icon('right')}`);
function point(id,i){
 const rows=historyOf(byId(id));
 $('#point').innerHTML=pointLabel(rows[i]);
 $('.plot + input').value=i;
 document.querySelectorAll('.plot button').forEach((el,j)=>el.classList.toggle('picked',i===j));
}
function duel(label,a,b,reverse=false){
 const ok=[a,b].every(Number.isFinite),sign=ok?Math.sign(a-b)*(reverse?-1:1):0;
 const width=v=>ok?100*Math.abs(v)/Math.max(Math.abs(a),Math.abs(b),.001):0;
 return `<div class="duel"><b class="${sign>0?'good':''}">${num(a)}</b><span>${label}</span><b class="${sign<0?'good':''}">${num(b)}</b>
 <i style="width:${width(a)}%" class="${sign>0?'win':''}"></i><i style="width:${width(b)}%" class="${sign<0?'win':''}"></i></div>`;
}
function ratingInfo(p){
 return `<details><summary>Как рассчитан рейтинг</summary><p>${currentStats.onlineRating?
 `На карте среднее десяти игроков равно 1. В версии 2 урон и убийства за раунд дают по 25%, KAST — 15%, выживание, первые дуэли и мультикиллы — по 10%, помощь — 5%. Внутри серии вес карты равен числу раундов. Вес серии — доля сыгранных карт. Skill — среднее с этими весами. Зачтено ${num(p.volume)} серий, неполных — ${p.partial}. Турнирный рейтинг = Skill × объём / (объём + 1). Оценка с поправкой на соперников ${fixed(p.preview)} показана для справки.`:
 'Skill здесь означает средний рейтинг карт. В турнирном рейтинге к сумме оценок добавляются пять средних по выборке, результат делится на число оценок плюс пять.'}</p></details>`;
}
function overview(p){
 const keys=['avgAdr','avgKast','kd','kpr','dpr','hsPct'].filter(k=>Number.isFinite(val(p,k)));
 const group=sign=>keys.filter(k=>Math.sign((val(p,k)-avg(k))*(lower(k)?-1:1))===sign).map(k=>stats[k][0]).join(', ')||'—';
 return `<div class="split"><div>${block('Динамика формы',chart(p),rate(form(p)))}${block('Последние пять карт',historyOf(p).slice(-5).reverse().map(historyRow).join(''))}</div>
 <div>${block('Игрок и среднее турнира',keys.map(k=>duel(stats[k][0],val(p,k),avg(k),lower(k))).join('')+`<div class="pad"><b class="good">Сильные стороны</b><p>${group(1)}</p><b>Зоны роста</b><p>${group(-1)}</p></div>`)}${ratingInfo(p)}</div></div>`;
}
function historyRow(h){
 return link('match/'+h.matchId+'/'+h.map,`<span>${mapName(h.map)}<small>№ ${h.matchId} ${esc(h.role)}</small></span><span>${h.kills} / ${h.deaths} / ${h.assists}<small>ADR ${num(h.adr)} · KAST ${num(h.kast)}%</small>${h.opponentFactor?`<small>Соперники ×${num(h.opponentFactor)}</small>`:''}</span>${rate(h.rating)}`,'line row');
}
function lineups(p){
 const rows=historyOf(p).reverse();
 return block('Замены и возвраты',rows.filter(h=>h.role).map(historyRow).join('')||empty('Замены не отмечены'))+
 block('С кем играл',rows.filter(h=>h.teammates?.length===4).map(h=>`<div class="line">${pointLabel(h)}<p>${h.teammates.map(id=>link('player/'+id,nick(byId(id)))).join(' · ')}</p></div>`).join('')||empty('Нет подтверждённых составов'));
}
function favorite(id){
 const list=storage.get('fav',[]);
 storage.set('fav',list.includes(id)?list.filter(x=>x!==id):[...list,id]);render();
}
async function faceit(id){
 const tab=window.open('about:blank','_blank');
 try{
 const res=await fetch('https://steamgpt.net/faceit/'+id+'.json',{signal:AbortSignal.timeout(8000)});
 const name=(await res.json()).data?.faceit?.nickname;
 if(!name||!tab)throw Error();
 tab.opener=null;tab.location='https://www.faceit.com/en/players/'+encodeURIComponent(name);
 }catch{tab?.close();showToast('Не удалось открыть профиль FACEIT')}
}
function profile(){
 const [,id,tab='overview']=route,p=byId(id);
 if(!p)return missing();
 storage.set('recent',uniq([id,...storage.get('recent',[])]).slice(0,5));
 const tabs={overview:['Обзор',()=>overview(p)],details:['Расширенная статистика',()=>block('Статистика',Object.entries(stats).map(([k,[label,desc]])=>`<div class="row line"><span>${label}<small>${desc}</small></span><b>${num(val(p,k))}</b></div>`).join(''))],
 matches:['Матчи',()=>block('История выступлений',historyOf(p).reverse().map(historyRow).join(''))],
 maps:['Карты',()=>block('Рейтинг по картам',mapsOf(p).map(k=>link('matches/'+k+'/'+id,`${mapName(k)} · ${p.matchHistory.filter(h=>h.map===k).length} карт ${rate(mapScore(p,k))}`,'line row')).join(''))],
 videos:['Хайлайты',()=>cards(clips.filter(c=>c.playerId===id))+events([p])],teams:['Составы и замены',()=>lineups(p)]};
 return `<div class="row heading">${back()}<div class="tools">${action(`favorite('${id}')`,icon('star'),storage.get('fav',[]).includes(id)?'active square':'square','Избранное')}${share()}</div></div>
 <section class="pad profile"><div class="row"><div class="identity">${avatar(p)}<div><small>№ ${rank(p)} · ${esc(tournament)}</small><h1>${nick(p)}</h1></div></div>
 <div class="tools"><a class="btn" target="_blank" rel="noopener" href="https://steamcommunity.com/profiles/${id}">Steam</a>${action(`faceit('${id}')`,'FACEIT')}${link('compare/'+id,'Сравнить','primary')}</div></div>
 <div class="numbers">${metric('Skill Rating',rate(val(p,'skill')))}${metric('Tournament Rating',rate(val(p,'rating')))}${metric('Матчи',p.matches)}${p.volume!=null?metric('Зачёт',num(p.volume)):''}${metric('Карты',p.matchHistory.length)}${metric('Раунды',p.rounds)}</div></section>
 <div class="tabs">${Object.entries(tabs).map(([k,[label]])=>link('player/'+id+'/'+k,label,k===tab?'active':'')).join('')}</div>${Object.hasOwn(tabs,tab)?tabs[tab][1]():missing()}`;
}
function comparePage(){
 const a=byId(route[1]),b=byId(route[2]);
 const pick=(p,q,i)=>`<div>${p?profileLink(p):''}${playerSelect('Выберите игрока',p?.id,i?"location.hash=url('compare/'+(route[1]||'')+'/'+this.value)":"location.hash=url('compare/'+this.value+'/'+(route[2]||''))",q?.id)}</div>`;
 const group=keys=>keys.map(k=>duel(stats[k][0],val(a,k),val(b,k),lower(k))).join('');
 return heading('Сравнение',share())+`<section class="pair pad">${pick(a,b,0)}${pick(b,a,1)}</section>`+(!a||!b||a===b?empty('Выберите двух разных игроков'):block('Основные показатели',group(basic)+duel('Форма · 5 карт',form(a),form(b)))+block('Общие карты · рейтинг',mapsOf(a).filter(k=>mapsOf(b).includes(k)).map(k=>duel(mapName(k),mapScore(a,k),mapScore(b,k))).join('')||empty('Общих карт нет'))+block('Расширенная статистика',group(advanced.slice(3))));
}
