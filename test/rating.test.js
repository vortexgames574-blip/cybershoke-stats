import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {onlineStats, scoreMap, compareOnline} from '../online-rating.js';

const {tournaments} = JSON.parse(fs.readFileSync('docs/data/stats.json'));
const online = tournaments.Онлайн;
const row = {rating:1.2, rounds:20, adr:75, kast:70, seriesMaps:1};
const sample = n => onlineStats(Array.from({length:n}, (_,matchId)=>({...row,matchId})));

test('Два дополнительных выхода повышают рейтинг при равной игре',()=>{
  assert.equal(sample(4).adjustedRating,0.96);
  assert.equal(sample(6).adjustedRating,1.029);
  assert.ok(sample(6).adjustedRating > sample(4).adjustedRating);
});
test('Карты взвешены по раундам, три карты дают одну серию',()=>{
  const result = onlineStats([row,row,{...row,rounds:40,rating:0.8,adr:95,kast:80}]
    .map(h=>({...h,matchId:'a',seriesMaps:3})));
  assert.equal(result.volume,1);
  assert.equal(result.avgRating,1);
  assert.equal(result.avgAdr,85);
  assert.equal(result.avgKast,75);
});
test('Финал, два игрока делят один слот',()=>{
  const final = id => online.players.find(p=>p.id===id).matchHistory.filter(h=>h.matchId==='14573695');
  const q = final('76561199109745015'), d = final('76561198332241457');
  assert.equal(onlineStats(q).volume,2/3);
  assert.equal(onlineStats(d).volume,1/3);
  assert.ok(q.every(h=>h.role==='Замена за demych'));
  assert.match(d[0].role,/Возвращение/);
});
test('Нет повторного зачёта, на серию приходится 10 полных мест',()=>{
  assert.equal(new Set(online.players.map(p=>p.id)).size,online.players.length);
  assert.equal(online.excluded,0);
  assert.ok(Math.abs(online.players.reduce((n,p)=>n+p.volume,0)-10*online.totalMatches)<1e-8);
  assert.deepEqual([...online.players].sort(compareOnline),online.players);
});
test('Средняя оценка 1, дубли Steam ID и пропуски раундов отклоняются',()=>{
  const players = Array.from({length:10},(_,i)=>({...row,id:String(i),rounds_played:20,kills:i+10,deaths:15,assists:3}));
  assert.ok(scoreMap({players},[]));
  assert.ok(Math.abs(players.reduce((n,p)=>n+p.onlineRating,0)-10)<1e-9);
  players[0].rounds_played=null;
  assert.equal(scoreMap({players},[]),false);
  players[0]=players[1];
  assert.equal(scoreMap({players},[]),false);
});
import {opponentPreview, inferTeam} from '../analytics.js';

test('Данные демо совпадают с таблицей, средняя оценка карты равна единице',()=>{
  const sums=new Map();
  for(const p of online.players) {
    let hs=0, total=0, kills=0, rounds=0;
    for(const h of p.matchHistory) {
      const row=JSON.parse(fs.readFileSync('data/matches/'+h.matchId+'_awpy.json'))
        .find(r=>r.map_name===h.map && r.steamid===p.id);
      assert.equal(h.version,2);
      assert.equal(row.opening_kills,h.detail.fk);
      assert.equal(row.opening_deaths,h.detail.fd);
      hs+=row.headshot_kills;
      total+=row.utility_damage;
      kills+=row.kills;
      rounds+=row.rounds_played;
      const key=h.matchId+'-'+h.map;
      sums.set(key,(sums.get(key)||0)+h.rating);
      assert.ok(h.opponentFactor>=.95 && h.opponentFactor<=1.05);
    }
    assert.equal(p.extended.hsPct,100*hs/kills);
    assert.equal(p.extended.kpr,kills/rounds);
    assert.equal(p.extended.utilityPR,total/rounds);
  }
  for(const sum of sums.values()) assert.ok(Math.abs(sum-10)<1e-8);
});

test('Для всей серии используется только предыдущая история, ручные составы проверяются',()=>{
  const players=Array.from({length:10},(_,i)=>({id:String(i),rounds_played:20,onlineRating:i<5?0.5:1.5}));
  const map={map:'a',players};
  const first={matchId:'2',maps:[map,structuredClone({...map,map:'b'})]};
  const next={matchId:'10',maps:[structuredClone(map)]};
  const side=['0','1','2','3','4'];
  opponentPreview([next,first],{2:{a:side,b:side},10:{a:side}});
  for(const m of first.maps) assert.ok(m.players.every(p=>p.opponentFactor===1));
  assert.equal(next.maps[0].players[0].opponentFactor,1.03125);
  assert.equal(next.maps[0].players[9].opponentFactor,0.96875);
  assert.equal(inferTeam(players,new Map()),null);
  assert.throws(()=>opponentPreview([first],{2:{a:['0']}}),/состав/);
});

test('При неразличимых командах поправка нейтральная',()=>{
  const players=Array.from({length:10},(_,i)=>({id:String(i),kills:12,deaths:12,detail:{fk:2,fd:2}}));
  assert.equal(inferTeam(players,new Map()),null);
});
