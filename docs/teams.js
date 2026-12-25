'use strict';
let lobby, draftMode, lobbyKey, swapId, previousState, selectedTeam=0;
function freshLobby(){
 const state={ids:[],guests:{},locks:{},caps:[],teams:[],step:1,weights:getBalancerWeights(),history:[]};
 if(draftMode)try{
 const old=JSON.parse(localStorage.getItem('lobby-v3-'+tournament));
 for(const item of old.queue){
 if(item.guest)state.guests[item.id]=item.guest;
 if(item.guest||byId(item.id))state.ids.push(item.id);
 }
 state.caps=uniq(old.caps.filter(id=>state.ids.includes(id)));
 }catch{}
 return state;
}
function member(id){
 return byId(id)||{id,name:lobby.guests[id]||'Гость',isGuest:true};
}
const queue=()=>lobby.ids.map(member);
function group(){
 const others=queue().filter(p=>!lobby.caps.includes(p.id));
 const n=20-lobby.caps.length;
 return {main:[...lobby.caps.map(member),...others.slice(0,n)],reserve:others.slice(n)};
}
function remember(){
 previousState=JSON.stringify(lobby);
 swapId=null;
}
function commit(top=false){
 storage.set(lobbyKey,lobby);
 const y=scrollY,topList=$('.pool')?.scrollTop;
 render();
 if($('.pool'))$('.pool').scrollTop=topList||0;
 scrollTo(0,top?0:y);
}
function undo(){
 if(!previousState)return;
 lobby=JSON.parse(previousState);previousState=null;swapId=null;commit();
}
function invalidate(){
 lobby.teams=[];lobby.step=1;selectedTeam=0;
}
function toggleMember(id){
 if(!draftMode&&lobby.ids.length>=10&&!lobby.ids.includes(id)){refreshList();return showToast('Уже выбрано 10 игроков')}
 remember();invalidate();
 if(lobby.ids.includes(id)){
 lobby.ids=lobby.ids.filter(x=>x!==id);
 lobby.caps=lobby.caps.filter(x=>x!==id);
 delete lobby.locks[id];
 }else lobby.ids.push(id);
 commit();
}
function addNames(raw){
 const lines=raw.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length)return showToast('Введите имена');
 remember();invalidate();
 const norm=s=>String(s||'').trim().toLowerCase();
 const used=new Set(queue().map(p=>norm(displayName(p))));
 let count=0;
 for(const name of lines){
 if(!draftMode&&lobby.ids.length===10)break;
 const p=players.find(p=>[p.id,p.name,displayName(p)].some(v=>norm(v)===norm(name)));
 if(used.has(norm(name))||(p&&lobby.ids.includes(p.id)))continue;
 const id=p?.id||'guest_'+(crypto.randomUUID?.()||Date.now()+'_'+lobby.ids.length);
 if(!p)lobby.guests[id]=name;
 lobby.ids.push(id);used.add(norm(p?displayName(p):name));count++;
 }
 commit();showToast(`Добавлено ${count} · пропущено ${lines.length-count}`);
}
function bulk(){
 modal('Добавление игроков',`<p>По одному нику или Steam ID на строку. Неизвестные ники станут гостями с силой 1.</p><textarea id="bulk" rows="8" aria-label="Список ников" autofocus></textarea>${action("popup.close();addNames($('#bulk').value)",'Добавить','primary')}`)
}
function clearLobby(){
 if(!confirm('Очистить лобби? История составов сохранится.'))return;
 remember();
 lobby={...lobby,ids:[],guests:{},locks:{},caps:[]};invalidate();commit(true);
}
function captain(id){
 if(!lobby.caps.includes(id)&&lobby.caps.length===4)return showToast('Сначала снимите одного капитана');
 remember();
 lobby.caps=lobby.caps.includes(id)?lobby.caps.filter(x=>x!==id):[...lobby.caps,id];lobby.teams=[];commit();
}
function lock(id,v){
 remember();
 if(v)lobby.locks[id]=v;else delete lobby.locks[id];
 lobby.teams=[];commit();
}
function setWeights(){
 remember();
 const values=[...document.querySelectorAll('[data-weight]')];
 if(values.some(el=>!el.checkValidity()))return showToast('Допустимые веса от 0 до 100');
 const w=Object.fromEntries(values.map(e=>[e.dataset.weight,+e.value]));
 lobby.weights=normalizeWeights(w);saveBalancerWeights(lobby.weights);
 lobby.teams=[];commit();showToast('Веса сохранены');
}
function weights(){
 const w=weightPercentages(lobby.weights);
 return `<details ${draftMode?'open':''}><summary>Веса показателей</summary><div class="pad"><div class="checks">${Object.entries({rating:'Skill',kd:'K/D',adr:'ADR',kast:'KAST'}).map(([k,v])=>`<label>${v}<input type="number" min="0" max="100" data-weight="${k}" value="${w[k]}"></label>`).join('')}</div><p>Значения нормируются до 100%. У гостей нейтральная сила 1.</p>${action('setWeights()','Применить веса')}</div></details>`;
}
function poolRows(){
 if(draftMode&&lobby.step===2)return captainRows();
 const list=players.filter(p=>found(p,filters.q||'')&&p.matches>=(+filters.min||0));
 return list.map(p=>`<label class="line check"><input type="checkbox" ${lobby.ids.includes(p.id)?'checked':''} onchange="toggleMember('${p.id}')">${person(p)}${rate(val(p,'skill'))}</label>`).join('')||empty();
}
function registered(list,start=0){
 return list.map((p,i)=>`<div class="line member"><small>${i+start+1}</small>${person(p)}${draftMode?(lobby.caps.includes(p.id)?'<b class="note">К</b>':''):select('Закрепить команду',[['','Авто'],['A','A'],['B','B']],lobby.locks[p.id],`lock('${p.id}',this.value)`)}
 ${action(`toggleMember('${p.id}')`,icon('close'),'square','Убрать '+displayName(p))}</div>`).join('')||empty('Список пуст');
}
function registration(){
 const {main,reserve}=group();
 return `<div class="split org"><div>${block('Доступные игроки',`<div class="pad tools">${field('q','Ник или Steam ID')}<label>Мин. матчей ${field('min','0','number')}</label></div><div class="pool" id="results">${poolRows()}</div>`,action('bulk()',draftMode?'Списком':'+ Гость'))}
 ${draftMode?action("addNames(shuffled(players).map(p=>p.id).join(','))",'Добавить всех'):weights()}</div>
 <div id="registered">${block(draftMode?'Зарегистрированы · '+lobby.ids.length:'Участники · '+lobby.ids.length+'/10',registered(draftMode?main:queue()),action('clearLobby()','Очистить'))}
 ${draftMode?block('Резерв · '+reserve.length,registered(reserve)):''}</div></div>`;
}
function step(n){
 if(n>1&&lobby.ids.length<20)return showToast('Нужно минимум 20 участников');
 if(n>2&&lobby.caps.length!==4)return showToast('Выберите четырёх капитанов');
 if(n===5&&!lobby.teams.length)return showToast('Сначала сформируйте команды');
 remember();lobby.step=n;commit(true);
}
function createTeams(shuffle=false,rotate=false){
 const ref=baseline(players);
 const scored=p=>({...p,score:playerCompositeScore(p,lobby.weights,ref)});
 remember();
 if(draftMode){
 let g=splitLobby(queue(),lobby.caps);
 if(!g)return showToast('Нужны 20 участников и 4 капитана');
 if(rotate){
 lobby.ids=[...g.captains,...g.waiting,...g.active].map(p=>p.id);
 g=splitLobby(queue(),lobby.caps);
 }
 const prev=shuffle?lobby.teams.map(t=>({players:t.slice(1).map(member)})):[];
 const result=solveDraft(g.captains.map(scored),g.active.map(scored),shuffle,prev);
 lobby.teams=result.teams.map(t=>[t.captain,...t.players].map(p=>p.id));
 lobby.step=5;
 }else{
 const result=findBestTeams(queue().map(scored),lobby.locks);
 if(!result)return showToast('Выберите 10 игроков, максимум 5 закреплённых за сторону');
 lobby.teams=[result.teamA,result.teamB].map(t=>t.map(p=>p.id));
 }
 selectedTeam=0;archiveTeams();commit(true);
}
function archiveTeams(){
 const {teams,ids,guests,locks,caps,weights}=lobby;
 lobby.history.unshift(structuredClone({teams,ids,guests,locks,caps,weights,time:Date.now()}));
 lobby.history.length=Math.min(8,lobby.history.length);
}
function restore(i){
 remember();Object.assign(lobby,structuredClone(lobby.history[i]));
 lobby.step=draftMode?5:1;selectedTeam=0;commit(true);
}
function exchange(id){
 if(!swapId||swapId===id){swapId=swapId?null:id;render();return}
 const a=lobby.teams.find(t=>t.includes(swapId)),b=lobby.teams.find(t=>t.includes(id));
 if(a===b)return showToast('Выберите другую команду');
 const x=a.indexOf(swapId),y=b.indexOf(id);
 remember();[a[x],b[y]]=[b[y],a[x]];archiveTeams();commit();
}
const teamTitle=i=>'Команда '+(draftMode?i+1:'AB'[i]);
function evaluated(){
 const ref=baseline(players);
 return lobby.teams.map((team,i)=>{
 const rows=team.map(id=>({...member(id),score:playerCompositeScore(member(id),lobby.weights,ref)}));
 return {title:teamTitle(i),rows,total:sum(rows.map(p=>p.score))};
 });
}
function copyTeams(){
 copyText('GEIMERI • '+tournament+'\n\n'+evaluated().map(t=>t.title+' · '+fixed(t.total)+'\n'+t.rows.map((p,i)=>(draftMode&&!i?'К · ':'')+displayName(p)).join('\n')).join('\n\n'));
}
function exportTeams(){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=1400;canvas.height=draftMode?1200:680;
 const text=(s,x,y,size,color='#f4f6fb',w=1150)=>{
 ctx.font='700 '+size+'px Open, sans-serif';ctx.fillStyle=color;ctx.fillText(s,x,y,w)
 };
 ctx.fillStyle='#0c1016';ctx.fillRect(0,0,1400,canvas.height);
 text('GEIMERI  /  '+(draftMode?'ДРАФТ 4×':'БАЛАНС 5×5'),52,84,46);
 text(tournament,950,83,34,'#80b6ff',410);
 evaluated().forEach((t,i)=>{
 const x=52+(i%2)*660,y=134+Math.floor(i/2)*510;
 ctx.fillStyle='#191f2a';ctx.fillRect(x,y,636,476);
 ctx.fillStyle=i%2?'#54dfbb':'#4d93ff';ctx.fillRect(x,y,636,7);
 text(t.title,x+28,y+64,34);text('Σ '+fixed(t.total),x+475,y+64,30,'#91bdff');
 t.rows.forEach((p,j)=>{
 const top=y+139+j*72;
 text(draftMode&&!j?'К':String(j+1),x+28,top,25,'#91bdff');
 text(displayName(p),x+85,top,30,'#eef4ff',380);text(fixed(p.score),x+510,top,26,'#bdcada');
 });
 });
 const a=document.createElement('a');a.download='GEIMERI.png';a.href=canvas.toDataURL();a.click();
}
function suggestMap(random){
 const teams=lobby.teams.map(t=>t.map(member));
 const list=currentStats.mapStats.map(m=>{
 const entries=new Map(m.topPlayers.map(x=>[x.id,{...x,map:m.map}]));
 const total=t=>sum(t.map(p=>mapPlayerCompositeScore(p,entries.get(p.id),lobby.weights)));
 return {name:m.map,diff:Math.abs(total(teams[0])-total(teams[1]))};
 }).sort((a,b)=>a.diff-b.diff);
 const pick=list[random?Math.floor(Math.random()*list.length):0];
 $('#suggestion').innerHTML=mapName(pick.name)+' · Разница '+fixed(pick.diff);
}
function resultView(){
 const teams=evaluated(),scores=teams.map(t=>t.total);
 const panel=(t,i)=>`<section class="team ${selectedTeam===i?'visible':''}"><div class="head row"><h2>${t.title}</h2><b>Σ ${fixed(t.total)}</b></div>
 ${t.rows.map((p,j)=>{
 const locked=draftMode?!j:lobby.locks[p.id];
 const content=person(p)+`<span>${locked?(draftMode?'К · ':'Фикс. · '):''}${fixed(p.score)}</span>`;
 return locked?`<div class="line row note">${content}</div>`:action(`exchange('${p.id}')`,content,'line row '+(swapId===p.id?'active':''));
 }).join('')}
 <div class="line">K/D ${num(mean(t.rows.map(p=>p.kd).filter(Number.isFinite)))} · ADR ${num(mean(t.rows.map(p=>p.avgAdr).filter(Number.isFinite)))}</div></section>`;
 return `<div class="row heading"><h2>Разница сил · ${fixed(Math.max(...scores)-Math.min(...scores))}</h2><div class="tools">${action('copyTeams()','Копировать составы','primary')}${action('exportTeams()','Скачать PNG')}</div></div>
 <p>${swapId?'Выбран '+nick(member(swapId))+'. Теперь выберите игрока другой команды.':'Нажмите на двух свободных игроков из разных команд для обмена.'}</p>
 <div class="mobile tabs">${teams.map((t,i)=>action(`selectedTeam=${i};render()`,t.title+' · '+fixed(t.total),selectedTeam===i?'active':'')).join('')}</div>
 <div class="teams ${draftMode?'four':''}">${teams.map(panel).join('')}</div>
 <div class="tools">${draftMode?action('createTeams(true)','Другой вариант')+action('createTeams(false,true)',group().reserve.length?'Следующий раунд →':'Повторить раунд','primary'):
 action('suggestMap(false)','Карта по балансу')+action('suggestMap(true)','Случайная карта')+'<b id="suggestion"></b>'}</div>
 ${draftMode?block('Резерв · '+group().reserve.length,group().reserve.map((p,i)=>`<div class="line">${i+1} · ${nick(p)}</div>`).join('')||empty('Резерв пуст')):''}`;
}
function legacyTeams(){
 try{
 const saved=JSON.parse(localStorage.getItem("savedTeams_"+tournament));
 if(!saved)return "";
 const rows=[saved.teamA,saved.teamB].map((t,i)=>block(teamTitle(i),t.map(p=>`<div class="line row">${esc(p.name)}<b>${fixed(p.rating)}</b></div>`).join("")));
 return "<details><summary>Составы из 3.1</summary>"+rows.join("")+"</details>";
 }catch{return ""}
}
function organizer(){
 draftMode=route[0]==='draft';
 const key='lobby:'+route[0]+tournament;
 if(lobbyKey!==key){
 lobbyKey=key;previousState=null;swapId=null;selectedTeam=0;
 lobby=storage.get(key,null)||freshLobby();
 if(lobby.ids.some(id=>!byId(id)&&!lobby.guests[id])){
 lobby.ids=lobby.ids.filter(id=>byId(id)||lobby.guests[id]);lobby.caps=lobby.caps.filter(id=>lobby.ids.includes(id));invalidate();
 }
 }
 const labels=['Регистрация','Капитаны','Настройки','Формирование','Результаты'];
 const n=lobby.step;
 let html=heading(draftMode?'Драфт 4×':'Баланс 5×5',previousState?action('undo()',icon('back')+'Отменить'):'');
 if(draftMode)html+=`<div class="tabs steps">${labels.map((v,i)=>action(`step(${i+1})`,(i+1)+'. '+v,n===i+1?'active':'')).join('')}</div>`;
 if(lobby.teams.length&&(!draftMode||n===5))html+=resultView();
 if(n===1){
 html+=registration()+`<div class="commit">${action("$('#registered').scrollIntoView()",lobby.ids.length+(draftMode?' в лобби':' / 10'))}${draftMode?action('step(2)','К капитанам →','primary'):action('createTeams()','Создать команды','primary')}</div>`;
 }else if(n===2){
 html+=block('Капитаны · '+lobby.caps.length+' / 4',`<div class="pad">${field('cap','Поиск капитана')}</div><div class="pool" id="results">${captainRows()}</div>`)+action('step(3)','К настройкам →','primary');
 }else if(n===3)html+=weights()+action('step(4)','Далее →','primary');
 else if(n===4)html+=block('Участники раунда',`<div class="pad">Капитаны · ${lobby.caps.map(id=>nick(member(id))).join(', ')}<p>В игре 20 · В резерве ${group().reserve.length}</p>${action('createTeams()','Сформировать команды','primary')}</div>`);
 if(lobby.history.length)html+=`<details><summary>История составов · ${lobby.history.length}</summary>${lobby.history.map((h,i)=>`<div class="line row"><span>${new Date(h.time).toLocaleString('ru-RU')}<small>${h.teams.map(t=>t.map(id=>nick(byId(id))||esc(h.guests[id])).join(', ')).join(' / ')}</small></span>${action(`restore(${i})`,'Вернуть')}</div>`).join('')}</details>`;
 if(!draftMode)html+=legacyTeams();
 return html;
}
function captainRows(){
 return queue().filter(p=>found(p,filters.cap||'')).map(p=>action(`captain('${p.id}')`,person(p)+(lobby.caps.includes(p.id)?'Капитан '+(lobby.caps.indexOf(p.id)+1):'+'),'row line '+(lobby.caps.includes(p.id)?'active':''))).join('')||empty();
}
