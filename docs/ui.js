'use strict';
const $=s=>document.querySelector(s), esc=escapeHtml;
const view=$('#view'), popup=$('#popup');
let db, tournament, players, games, clips, route, filters, toastTimer;
const names={home:'Главная',players:'Игроки',matches:'Матчи',videos:'Хайлайты',maps:'Карты',compare:'Сравнение',balance:'Баланс 5×5',draft:'Драфт 4×',winners:'Победители',help:'Справка'};
const paths={
 home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 players:'M15 21v-2a6 5 0 0 0-12 0v2M9 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8M16 4q6 3 0 7m1 4q4 1 4 6',
 matches:'M4 3l4 1 12 13-3 3L4 7zM15 19l5-5M4 17l5-5m6-4 4-4 2-1-1 4-3 3M4 14l6 6M4 20l2-2',
 videos:'M3 4h18v16H3zM10 8l6 4-6 4z',
 maps:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
 compare:'M9 3v18M15 3v18M2 12h6m-3-3-3 3 3 3m11-3h6m-3-3 3 3-3 3',
 balance:'M12 3v17m-5 1h10M3 6h18M5 6l-4 9q4 5 8 0L5 6m14 0-4 9q4 5 8 0z',
 draft:'M3 3h6v5H3zM15 3h6v5h-6zM9 16h6v5H9zM6 8v4h12V8m-6 4v4',
 winners:'M6 3h12v5q0 7-6 7T6 8zM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 1h10',
 help:'M12 22a10 10 0 1 1 0-20 10 10 0 1 1 0 20M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.1',
 search:'M10 18a8 8 0 1 1 0-16 8 8 0 1 1 0 16m6-2 6 7',
 menu:'M3 5h18M3 12h18M3 19h18',right:'M9 6l6 6-6 6',back:'M20 12H4m7-7-7 7 7 7',
 link:'M8 16l8-8M6 10l-2 2a5 5 0 0 0 8 8l2-2M10 6l2-2a5 5 0 0 1 8 8l-2 2',
 star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
 filter:'M3 7h5m5 0h8M3 17h11m5 0h2M8 4h5v6H8zM14 14h5v6h-5z',
 play:'M6 3l14 9-14 9z',close:'M5 5l14 14M5 19 19 5'
};
const icon=k=>`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const num=v=>Number.isFinite(v)?String(+v.toFixed(2)):'—';
const fixed=v=>Number.isFinite(v)?v.toFixed(2):'—';
const tone=(v,m=1,rev=false)=>!Number.isFinite(v)||v===m?'':(v>m)!==rev?'good':'bad';
const rate=v=>`<b class="${tone(v)}">${fixed(v)}</b>`;
const uniq=a=>[...new Set(a)];
const sum=a=>a.reduce((x,y)=>x+y,0);
const mean=a=>sum(a)/a.length;
const byId=id=>players.find(p=>p.id===id);
const nick=p=>esc(displayName(p));
const found=(p,q)=>matchesFilter(p,q.trim())||p.id.includes(q.trim());
const url=(path,t=tournament)=>'#/'+path+'?t='+encodeURIComponent(t);
const link=(path,label,cls='')=>`<a class="${cls}" href="${url(path)}">${label}</a>`;
const action=(fn,label,cls='',hint='')=>`<button class="${cls}" onclick="${esc(fn)}" ${hint?`title="${esc(hint)}" aria-label="${esc(hint)}"`:''}>${label}</button>`;
const share=()=>action('copyLink()',icon('link'),'square','Скопировать ссылку');
const back=()=>action('goBack()',icon('back'),'square','Назад');
const empty=(msg='Ничего не найдено. Измените фильтры.')=>`<div class="empty">${msg}</div>`;
const select=(label,items,value,fn,attr='')=>`<select aria-label="${label}" onchange="${esc(fn)}" ${attr}>${items.map(([k,v])=>`<option value="${esc(k)}" ${String(value)===String(k)?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
const field=(key,label,type='search')=>`<input type="${type}" aria-label="${label}" placeholder="${label}" value="${esc(filters[key])}" oninput="filterBy('${key}',this.value)" ${type==='number'?'min="0" inputmode="numeric"':''}>`;
const heading=(name,tools='')=>`<div class="row heading"><h1>${name}</h1>${tools}</div>`;
const block=(title,html,more='')=>`<section><div class="row head"><h2>${title}</h2>${more}</div>${html}</section>`;
const metric=(label,v)=>`<div class="metric"><small>${label}</small><strong>${v}</strong></div>`;
function avatar(p){
 const color=Array.from(p.id).reduce((a,c)=>a*11%360+c.charCodeAt(0),0)%360;
 return `<span class="ava" style="--h:${color}">${esc(Array.from(displayName(p))[0]?.toUpperCase())}${p.avatar?.startsWith('https://avatars.')?`<img loading="lazy" decoding="async" alt="" src="${esc(p.avatar)}" onerror="this.remove()">`:''}</span>`;
}
const person=p=>`<span class="person">${avatar(p)}<b>${nick(p)}</b></span>`;
const profileLink=p=>link('player/'+p.id,person(p));
const mapName=k=>esc(k.replace(/^de_/,'').replace(/^./,x=>x.toUpperCase()).replace('Dust2','Dust II'));
function art(k){
 const i=['de_anubis','de_dust2','de_mirage','de_inferno','de_nuke','de_ancient','de_cache','arena'].indexOf(k);
 return i<0?'':`<span class="art" style="background-position:${i%2*100}% ${Math.floor(i/2)*100/3}%"></span>`;
}
function showToast(msg){
 clearTimeout(toastTimer);
 $('#toast').textContent=msg;
 toastTimer=setTimeout(()=>$('#toast').textContent='',3000);
}
async function copyText(s){
 try{await navigator.clipboard.writeText(s);showToast('Скопировано')}
 catch{modal('Скопируйте текст',`<textarea readonly rows="8">${esc(s)}</textarea>`);$('dialog[open] textarea').select()}
}
function copyLink(){copyText(location.href)}
function modal(title,html){
 popup.innerHTML=`<div class="row"><h2>${title}</h2>${action('popup.close()',icon('close'),'square','Закрыть')}</div>${html}`;
 popup.showModal();
}
function filterBy(k,v){
 filters[k]=v;
 storage.set(route[0]+tournament,filters);
 refreshList();
}
function saveFilters(){
 storage.set(route[0]+tournament,filters);
 render();
}
function resetFilters(){filters={};storage.set(route[0]+tournament,filters);render()}
function closeFeedback(){$('#feedback').close()}
function openProfile(id){location.hash=url('player/'+id,byId(id)?tournament:'Все матчи')}
