import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const read=f=>JSON.parse(readFileSync(f));
const data=read('docs/data/stats.json');
test('25.12.2026 — карты, игроки и видео из десяти подтверждённых матчей',()=>{
 const name='25.12.2026',pool=data.tournaments[name].players;
 const matched=data.allMatches.filter(m=>m.tournament===name);
 const ids=new Set();
 for(const id of '15063806 15063941 15066375 15066435 15069271 15070416 15071724 15072818 15075474 15078124'.split(' ')){
  const [m]=matched.filter(x=>x.matchId===id);
  assert.equal(m.maps.length,id==='15071724'?3:1);
  const rows=read('data/matches/'+id+'_awpy.json');
  for(const a of m.maps){
   assert.equal(new Set(a.players.map(p=>p.id)).size,10);
   for(const p of a.players){
    ids.add(p.id);
    const raw=rows.find(x=>x.map_name===a.map&&x.steamid===p.id);
    const h=pool.find(x=>x.id===p.id).matchHistory.find(x=>x.matchId===id&&x.map===a.map);
    for(const k of ['kills','deaths','assists','adr','kast'])assert.equal(h[k],raw[k]);
    assert.equal(h.rounds,raw.rounds_played);
   }
  }
  for(const c of m.clips){
   const raw=rows.find(x=>x.map_name===c.map&&x.steamid===c.playerId);
   assert.ok(raw['multikill_'+c.kills+'k']>0&&c.round<=raw.rounds_played);
  }
 }
 assert.equal(ids.size,21);
 assert.ok(new Set(matched.flatMap(m=>m.clips.map(c=>c.url))).size>=11);
});
test('Сжатая сводка и JSON совпадают',()=>{
 assert.deepEqual(JSON.parse(gunzipSync(readFileSync('docs/data/stats.pack'))),data);
});
