import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clipURL,parseHighlight} from '../highlights.js';
const data=JSON.parse(fs.readFileSync('docs/data/stats.json'));
const clips=data.tournaments.Онлайн.players.flatMap(p=>p.matchHistory.filter(h=>h.clip));
test('Ссылки на клипы соответствуют картам, игрокам и раундам демо',()=>{
  assert.equal(new Set(clips.map(h=>h.clip.url)).size,clips.length);
  assert.ok(clips.length>=30);
  for(const h of clips){
    const c=h.clip;
    const m=data.allMatches.find(m=>m.matchId===h.matchId).maps.find(m=>m.map===h.map);
    assert.ok(c.round<=h.rounds && c.round>0);
    assert.equal(c.map,h.map);
    const raw=JSON.parse(fs.readFileSync('data/matches/'+h.matchId+'_awpy.json')).find(r=>r.map_name===c.map && r.steamid===c.playerId);
    assert.ok(raw['multikill_'+c.kills+'k']>0);
    const sample={text:'Игрок\nОткрыть\n'+c.kills+'\nРаунд '+c.round+'\nХайлайт матча',url:c.url};
    assert.deepEqual(parseHighlight(sample,m),c);
    assert.equal(parseHighlight(sample,{players:[]}),null);
  }
});
test('Лишние домены и временные параметры исключаются',()=>{
  const url=clips[0].clip.url;
  assert.equal(clipURL(url+'?token=example'),null);
  assert.equal(clipURL(url.replace('cybershoke.net','example.com')),null);
  assert.equal(clipURL('javascript:void(0)'),null);
});
