'use strict';
const dimensions={rating:'Рейтинг',adr:'ADR',kd:'K/D',kast:'KAST %'};
const ratio=(a,b)=>Number.isFinite(a)&&b>0?a/b:null;
const measure=(h,k)=>k==='kd'?ratio(h.kills,h.deaths):h[k];
function periodValue(rows,k){
 if(!rows.length)return null;
 if(k==='kd')return ratio(sum(rows.map(h=>h.kills)),sum(rows.map(h=>h.deaths)));
 if(!rows.every(h=>Number.isFinite(h[k])))return null;
 const weights=rows.map(h=>h.rounds||1);
 return ratio(sum(rows.map((h,i)=>h[k]*weights[i])),sum(weights));
}
function graphSeries(p,k,n){
 const all=historyOf(p);
 return all.map((h,i)=>({h,value:measure(h,k),rolling:i<4?null:periodValue(all.slice(i-4,i+1),k),index:i+1})).slice(-n);
}
function chart(p){
 const key=Object.hasOwn(dimensions,filters.axis)?filters.axis:'rating';
 const n=Number(filters.period)||0;
 const rows=graphSeries(p,key,n);
 if(!rows.length)return empty('Нет сыгранных карт');
 const control=(list,field,value)=>list.map(([k,label])=>action("filterBy('"+field+"','"+k+"');updateChart()",label,String(k)===String(value)?'active':'')).join('');
 const values=rows.flatMap(r=>[r.value,r.rolling]).filter(Number.isFinite);
 const hi=Math.max(0,...values),lo=Math.min(...values,hi),pad=Math.max(.1,(hi-lo)*.12);
 const min=Math.max(0,lo-pad),max=hi+pad;
 const x=i=>rows.length===1?50:100*i/(rows.length-1),y=v=>100*(max-v)/(max-min);
 const line=(field,color)=>rows.map((r,i)=>Number.isFinite(r[field])?x(i)+','+y(r[field]):'|').join(' ').split('|').filter(s=>s.trim()).map(s=>'<polyline points="'+s.trim()+'" stroke="'+color+'"/>').join('');
 const ticks=[0,25,50,75,100].map(v=>`<small style="top:${v}%">${num(max-(max-min)*v/100)}</small>`).join('');
 const last=rows.length-1;
 return `<div class="pad trends"><div class="switches">${control(Object.entries(dimensions),'axis',key)}</div>
 <div class="switches"><small>Карты</small>${control([[5,5],[10,10],[20,20],[0,'Все']],'period',n)}</div>
 <div class="row"><small class="bluepoint">● ${dimensions[key]}</small><small class="good">● Среднее за 5 карт</small></div>
 <div class="plot">${ticks}<svg viewBox="0 0 100 100" preserveAspectRatio="none">${line('value','#72acff')}${line('rolling','#55dbad')}</svg>
 ${rows.map((r,i)=>Number.isFinite(r.value)?`<button class="${i===last?'picked':''}" aria-label="${mapName(r.h.map)} · ${num(r.value)}" style="left:${x(i)}%;top:${y(r.value)}%" onfocus="point('${p.id}',${i})" onpointerenter="point('${p.id}',${i})" onclick="point('${p.id}',${i})"></button>`:'').join('')}</div>
 <div class="row axis"><small>Карта ${rows[0].index}</small><small>${last?'Карта '+rows[last].index:''}</small></div>
 <input type="range" min="0" max="${last}" value="${last}" aria-label="Выбрать карту на графике" oninput="point('${p.id}',+this.value)">
 <div id="point" aria-live="polite">${readPoint(rows[last],key)}</div></div>`;
}
function updateChart(){
 const holder=$('#trend');
 holder.innerHTML=chart(byId(route[1]));
}
function readPoint(r,k){
 return link('match/'+r.h.matchId+'/'+r.h.map,`<span>${mapName(r.h.map)}<small>№ ${r.h.matchId}</small></span><span>${dimensions[k]} <b>${num(r.value)}</b><small>За 5 карт · ${num(r.rolling)}</small></span>${icon('right')}`,'row');
}
function point(id,i){
 const k=Object.hasOwn(dimensions,filters.axis)?filters.axis:'rating',rows=graphSeries(byId(id),k,Number(filters.period)||0);
 $('#point').innerHTML=readPoint(rows[i],k);
 $('.trends input').value=i;
 document.querySelectorAll('.plot button').forEach((el,j)=>el.classList.toggle('picked',rows.filter(r=>Number.isFinite(r.value))[j]===rows[i]));
}
function insights(p){
 const a=historyOf(p),values=a.map(h=>h.rating).filter(Number.isFinite);
 const deviation=values.length>=5?Math.sqrt(mean(values.map(x=>(x-mean(values))**2))):null;
 const latest=periodValue(a.slice(-5),'rating'),previous=a.length>=10?periodValue(a.slice(-10,-5),'rating'):null;
 const change=Number.isFinite(previous)&&Number.isFinite(latest)?latest-previous:null;
 const e=p.extended||{};
 const pct=(x,y)=>ratio(x,y)==null?'—':num(100*x/y)+'%';
 return block('Форма и стабильность',`<div class="summary">${metric('Последние '+Math.min(5,a.length),fixed(latest))}${metric('К предыдущим 5',change==null?'—':(change>0?'+':'')+fixed(change))}${metric('Разброс σ',fixed(deviation))}</div>
 <p class="pad">Разброс показывает, насколько рейтинг отклонялся от среднего за ${values.length} карт. Чем он меньше, тем ровнее игра. Для расчёта нужно 5 карт, для сравнения периодов — 10.</p>`)+
 block('Ключевые раунды',[
 ['Первые дуэли',e.fk,e.fk+e.fd],['Выигранные клатчи',e.won,e.attempts],['Раунды с 2+ убийствами',e.multi,p.rounds]
 ].map(([label,x,y])=>`<div class="row line"><span>${label}<small>${num(x)} из ${num(y)}</small></span><b>${pct(x,y)}</b></div>`).join(''));
}
function byMap(p){
 return block('Рейтинг по картам',mapsOf(p).map(k=>{
 const a=historyOf(p).filter(h=>h.map===k);
 return link('matches/'+k+'/'+p.id,`<div class="row"><strong>${mapName(k)} · ${a.length} карт</strong>${rate(mapScore(p,k))}</div><div class="summary">${['adr','kd','kast'].map(d=>metric(dimensions[d],num(periodValue(a,d)))).join('')}</div>`,'mapdetail line');
 }).join(''));
}
function joint(a,b){
 const rows=[a,b].map(p=>historyOf(p).slice(-10)),peak=Math.max(1,...rows.flat().map(h=>h.rating));
 return block('Форма · до 10 последних карт',`<div class="pad"><div class="row"><b class="bluepoint">● ${nick(a)}</b><b class="good">● ${nick(b)}</b></div>
 <div class="plot">${[0,50,100].map(v=>`<small style="top:${v}%">${num(peak*(1-v/100))}</small>`).join('')}<svg viewBox="0 0 100 100" preserveAspectRatio="none">${rows.map((r,j)=>`<polyline stroke="${j?'#55dbad':'#72acff'}" points="${r.map((h,i)=>(10-r.length+i)*100/9+','+100*(1-h.rating/peak)).join(' ')}"/>`).join('')}</svg>
 ${rows.map((r,j)=>r.map((h,i)=>`<i style="left:${(10-r.length+i)*100/9}%;top:${100*(1-h.rating/peak)}%;background:${j?'#55dbad':'#72acff'}"></i>`).join('')).join('')}</div>
 <small>Слева направо — от ранних карт к последней у каждого игрока. Разница ниже рассчитана как первый минус второй.</small></div>`);
}
function tactics(p){
 const e=p.extended||{},x=p.extra||{};
 const group=(title,keys)=>block(title,'<div class="summary">'+keys.map(([label,value])=>metric(label,num(value))).join('')+'</div>');
 return group('Мультикиллы',[['2K',x.double],['3K',x.triple],['4K',e.quad],['5K',e.ace],['Всего 2К+',e.multi],['Раунды',p.rounds]])+
 group('Клатчи · победы',[['1v1',x.v1],['1v2',x.v2],['1v3',e.v3],['1v4',e.v4],['1v5',e.v5],['Попытки',e.attempts]])+
 group('Световые гранаты',[['Брошено',x.flashes],['Ослеплено',e.blinded],['На гранату',x.perFlash],['Ассисты',e.flash],['Время, с',x.blindTime]])+
 group('Размены смертей',[['Разменяли',x.traded],['Смерти',p.deaths],['Доля, %',x.tradeRate]]);
}
