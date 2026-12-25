// Accept public files from the match player only. Reject signed queries and other hosts.
export function clipURL(url) {
  return typeof url==='string' && /^https:\/\/cdn-highlights-\d+\.cybershoke\.net\/highlights\/(?:\d{4}-\d{2}|\d{8}\/\d{2})\/auto-m(\d+)-\d+\/matchid_\d+_\1_\d{17}\.mp4$/.test(url) ? url : null;
}

export function parseHighlight({text='',url}={},map) {
  const match=text.replace(/\s+/g,' ').match(/(?:Открыть|Open)\s+([1-5])\s+(?:Раунд|Round)\s+(\d{1,3})\s+(?:Хайлайт матча|Match highlight)/i);
  if(!match || !clipURL(url)) return null;
  const playerId=url.match(/_(\d{17})\.mp4$/)[1];
  const player=map.players.find(p=>String(p.id)===playerId);
  const round=Number(match[2]);
  if(!player || !round || round>player.rounds_played) return null;
  return {map:map.map,playerId,round,kills:Number(match[1]),url};
}

export async function inspectMatch(page,id,maps) {
  const url=new URL(page.url());
  if(url.origin!=='https://cybershoke.net'||!new RegExp('^/(?:[a-z]{2}/)?match/'+id+'/?$').test(url.pathname)) return [];
  const cards=[];
  const names=await page.locator('strong').allTextContents();
  const ordered=[...new Set(names.map(s=>s.trim()).filter(s=>maps.some(m=>m.map===s)))];
  if(ordered.length!==maps.length) return [];
  const read=()=>page.evaluate(()=>{
    const f=Array.from(document.querySelectorAll('figure')).find(el=>/Хайлайт матча|Match highlight/i.test(el.innerText)&&el.querySelector('video[src]'));
    return f?{url:f.querySelector('video').src,text:f.innerText}:null;
  });
  const seen=new Set();
  for(const [i,name] of ordered.entries()) {
    if(i) await page.getByText(name,{exact:true}).first().click({timeout:2500});
    for(let n=0;n<12;n++){
      const data=await read();
      if(data && !seen.has(data.url)){
        seen.add(data.url);
        const card=parseHighlight(data,maps.find(m=>m.map===name));
        if(card) cards.push(card);
        break;
      }
      await page.waitForTimeout(300);
    }
  }
  return cards;
}
