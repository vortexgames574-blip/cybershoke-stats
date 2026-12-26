'use strict';
// Public snapshots stay read-only. Keep local preferences independent of the data source.
const repository={
 async load(){
  if(typeof DecompressionStream==='function'){
   try{
    const pack=await fetch('data/stats.pack',{cache:'no-cache'});
    if(pack.ok){
     const data=await new Response(pack.body.pipeThrough(new DecompressionStream('gzip'))).json();
     if(Array.isArray(data.allMatches)&&Array.isArray(data.tournaments?.['Все матчи']?.players))return data;
    }
   }catch{/* Plain JSON remains available on older hosts and browsers. */}
  }
  const response=await fetch('data/stats.json',{cache:'no-cache'});
  if(!response.ok)throw Error(response.status);
  const data=await response.json();
  if(!Array.isArray(data.allMatches)||!data.tournaments?.['Все матчи']?.players)throw Error('Некорректный формат stats.json');
  return data;
 }
};
const storage={
 get(key,fallback){try{const value=JSON.parse(localStorage.getItem('g35:'+key));
 if(value==null)return fallback;
 if(Array.isArray(fallback))return Array.isArray(value)?value.filter(id=>typeof id==='string'):fallback;
 if(fallback&&typeof fallback==='object'){
 if(typeof value!=='object'||Array.isArray(value))return fallback;
 for(const k of Object.keys(value))if(typeof value[k]==='object'||(['q','number','cap'].includes(k)&&typeof value[k]!=='string'))delete value[k];
 }
 return value}catch{return fallback}},
 set(key,v){try{localStorage.setItem('g35:'+key,JSON.stringify(v))}catch{showToast('Не удалось сохранить настройки')}}
};
