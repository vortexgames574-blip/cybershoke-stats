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
const localPortraits=new Set(["0531aa2f8fe542e48c9a8c3aa52760078b62a0c5_full.jpg", "08399b1a2597ae6fd8867ab58cbc65c75bad1a22_full.jpg", "0b654d5d5a3d967ec6e57f6ce1f9751afb34f876_full.jpg", "13b2cad20a12e76b45c2a42cfd778e7a146e1b28_full.jpg", "1e017b8d5440b6c74cdb242febdd54efeaa71d7e_full.jpg", "1fa48f3adeb9594213eb5579244b70f7430ff46e_full.jpg", "223552981f404181495a99c93e375a29df6d467f_full.jpg", "244c67a29466eeee1e9e053d2a2de191286feaa3_full.jpg", "336bb2ed58385a843d48da1488cc7a859ef33fb3_full.jpg", "345b02731142e8be1f7b379174ab116309a6cafa_full.jpg", "41f69e0d351424a60c852b78fc1d951fc568062d_full.jpg", "4698012d960ab6a2d0bd69cd55c789067c8ef558_full.jpg", "51c75b4ca05977a2ed3a8002417b4b6cc7472a6e_full.jpg", "543bb32f9249e6738288c0d3ac6987ee25983c41_full.jpg", "5be3f8524806f884ad421a298eb741393afb156c_full.jpg", "5c9f89cfaa628cb8788bfdaf5849a4503b028eac_full.jpg", "6831fc87d94f4126dafbefa466ff3a56cbe7fa6c_full.jpg", "717781d89be1663aa16f9e442362f95cf0b6c16b_full.jpg", "7803494eb2b6188dbd6cc8256710c38ebf2281a0_full.jpg", "85081424d81868f047561a1986f696658c24f312_full.jpg", "85be17759cb6469ce6d26b8c549440f8fb44a105_full.jpg", "861419d247165c17842e5e0b8947136c1cdf9437_full.jpg", "86ed9ec806bee07d672e5c32d103c86a44f31472_full.jpg", "9520224e43bdb916daa0585c0c5e95589f86e409_full.jpg", "9e643186c001949a850c9c720347bf22f5707061_full.jpg", "a3c7c61a0c1f569cfaea63907df76878d809e354_full.jpg", "aa0116480b634ee43fd274dd56838ca16d920469_full.jpg", "b060cb14a8ed1f34dd3d2813bfda6269df223cc0_full.jpg", "bb84ce6fb6985f68b99462b033591f5058451fea_full.jpg", "bf719c2db021fc946c789c29688028eff6c21c1d_full.jpg", "c3684cb0d3e3bece40a9eb8ed9824fdec6519681_full.jpg", "c6f3f9fee9190c07d6e8f6a905005d8328ddee41_full.jpg", "daf37b42bc2d77f0e9604a25c2d5a30f0bc31187_full.jpg", "e1a875d389d3e036d0f057ba421b07dfb1ab4236_full.jpg", "f17a59ee1255119a2d956a911537cfb543c40b61_full.jpg", "f3969414dd55c094bcd0d169f604c37bbfad6476_full.jpg", "f7ce9cdf1cbe99066c2fdcd8fdb5b4979b1b373c_full.jpg", "fe5e552bfe83f2905bed886842d93b226d87a512_full.jpg"]);
function portrait(p){
 const name=p.avatar?.split('/').pop().replace('_medium','_full');
 return localPortraits.has(name)?'img/players/'+name:p.avatar;
}
function avatar(p){
 const color=Array.from(p.id).reduce((a,c)=>a*11%360+c.charCodeAt(0),0)%360;
 return `<span class="ava" style="--h:${color}">${esc(Array.from(displayName(p))[0]?.toUpperCase())}${p.avatar?.startsWith('https://avatars.')?`<img loading="lazy" decoding="async" alt="" src="${esc(portrait(p))}" onerror="this.remove()">`:''}</span>`;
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
