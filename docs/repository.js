'use strict';
// Public snapshots stay read-only. Keep local preferences independent of the data source.
const repository={
 async load(){
  const response=await fetch('data/stats.json',{cache:'no-cache'});
  if(!response.ok)throw Error(response.status);
  const data=await response.json();
  if(!Array.isArray(data.allMatches)||!data.tournaments?.['Все матчи']?.players)throw Error('Некорректный формат stats.json');
  return data;
 }
};
const storage={
 get(key,fallback){try{return JSON.parse(localStorage.getItem('g35:'+key))??fallback}catch{return fallback}},
 set(key,v){try{localStorage.setItem('g35:'+key,JSON.stringify(v))}catch{showToast('Не удалось сохранить настройки')}}
};
