// Join only fully matched demos. Never feed these totals into the rating engine.
export function addPlayerExtras(snapshot,demos){
 let count=0;
 for(const t of Object.values(snapshot.tournaments)){
  for(const p of t.players){
   const rows=p.matchHistory.map(h=>{
    const candidates=(demos.get(String(h.matchId))||[]).filter(r=>String(r.steamid)===p.id&&r.map_name===h.map&&r.kills===h.kills&&r.deaths===h.deaths);
    return candidates.length===1?candidates[0]:null;
   });
   const fields={double:'multikill_2k',triple:'multikill_3k',v1:'clutch_1v1',v2:'clutch_1v2',traded:'traded_deaths',flashes:'flashes_thrown',blindTime:'flash_duration_dealt'};
   const extra={};
   for(const [key,f] of Object.entries(fields)){
    if(rows.length&&rows.every(r=>Number.isFinite(r?.[f])&&r[f]>=0))extra[key]=rows.reduce((s,r)=>s+r[f],0);
   }
   if(extra.flashes&&Number.isFinite(p.extended?.blinded))extra.perFlash=p.extended.blinded/extra.flashes;
   if(p.deaths&&Number.isFinite(extra.traded))extra.tradeRate=extra.traded*100/p.deaths;
   if(Object.keys(extra).length){p.extra=extra;count++}
  }
 }
 return count;
}

import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
export function packSnapshot(snapshot){
 writeFileSync(new URL('./docs/data/stats.pack',import.meta.url),gzipSync(JSON.stringify(snapshot),{level:9}));
}
