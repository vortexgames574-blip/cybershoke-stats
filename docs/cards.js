'use strict';
function mobileStats(){
 modal('Показатели и сравнение',Array.from(document.querySelectorAll('#results a.compact')).map(el=>{
 const p=byId(el.hash.split('/')[2].split('?')[0]);
 return `<div class="line"><div class="row">${profileLink(p)}${action("popup.close();choose('"+p.id+"')",icon('compare'),'square','Сравнить '+displayName(p))}</div>
 <small>ADR ${num(p.avgAdr)} · KAST ${num(p.avgKast)}% · HS ${num(p.extended?.hsPct)}% · ${p.rounds} раундов</small></div>`;
 }).join(''));
}
async function playerCard(pair=false){
 const people=route.slice(1,pair?3:2).map(byId);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=1200;canvas.height=pair?980:580;
 function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 function label(s,x,y,size,color='#f7faff',max=1080){
 ctx.fillStyle=color;ctx.font='700 '+size+'px Open,sans-serif';ctx.fillText(s,x,y,max);
 }
 async function picture(src,x,y,size){
 if(!src)return;
 const img=new Image();img.crossOrigin='anonymous';img.src=src;
 try{await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(reject,3500))]);ctx.drawImage(img,x,y,size,size)}catch{}
 }
 const muted='#a9bcd6',blue='#77b1ff';
 rect(0,0,1200,canvas.height,'#0d121b');rect(0,0,1200,7,'#387ef5');
 label('GEIMERI',110,78,35);label('STATS',276,78,35,blue);
 label(tournament,470,78,31,muted,680);
 await picture('img/g192.png',46,37,52);
 for(const [i,p] of people.entries()){
 const y=120+i*400;
 rect(40,y,1120,375,'#192230');
 rect(75,y+30,91,91,'#294f86');label(Array.from(displayName(p))[0],103,y+92,45);
 label(displayName(p),190,y+82,49,'white',590);
 label('№ '+rank(p)+'    /    Матчи '+p.matches+'    /    Раунды '+p.rounds,190,y+119,23,muted);
 label('Tournament Rating',850,y+55,24,muted);label(fixed(val(p,'rating')),850,y+118,54,blue);
 ['skill','kd','avgAdr','avgKast','hsPct'].forEach((k,j)=>{
 label(stats[k][0],75+j*215,y+184,23,muted);
 label(fixed(val(p,k)),75+j*215,y+235,40);
 });
 const a=historyOf(p).slice(-10),peak=Math.max(1,...a.map(h=>h.rating));
 label('Форма · '+a.length+' карт',75,y+320,24,muted);
 ctx.strokeStyle=i?'#55dbad':blue;ctx.lineWidth=5;ctx.beginPath();
 a.forEach((h,j)=>{const x=340+84*j,v=y+349-80*h.rating/peak;ctx.lineTo(x,v);rect(x-5,v-5,10,10,ctx.strokeStyle)});ctx.stroke();
 await picture(portrait(p),75,y+30,91);
 }
 label('COUNTER-STRIKE 2     /     GEIMERI COMMUNITY',48,canvas.height-32,21,muted);
 const a=document.createElement('a');a.download=pair?'GEIMERI-compare.png':'GEIMERI-player.png';a.href=canvas.toDataURL();a.click();
}
