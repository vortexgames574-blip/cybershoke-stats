import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const stats=JSON.parse(fs.readFileSync('docs/data/stats.json')).tournaments.Онлайн;
const source=fs.readFileSync('docs/app.js','utf8');
function app(data=stats) {
  const elements={},saved=new Map();
  const el=id=>elements[id]??={value:'',style:{},dataset:{},innerHTML:'',classList:{add(){},remove(){}},
    querySelectorAll:()=>[],addEventListener(){}};
  const context=vm.createContext({window:{},navigator:{},data,
    document:{getElementById:el,querySelector:el,addEventListener(){}},
    localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}});
  vm.runInContext(source+'\ncurrentStats=data;',context);
  return {c:context,el};
}
const {c}=app();
const pool=stats.players.map(p=>({...p,score:c.playerCompositeScore(p)}));

test('Веса дают ровно 100%, новичок нейтрален, без смертей нет бесконечности',()=>{
  for(let i=0;i<100;i++){
    const w={rating:i%3,kd:i%4,adr:i%5,kast:i%7};
    assert.equal(Object.values(c.weightPercentages(w)).reduce((a,b)=>a+b),100);
  }
  assert.equal(c.playerCompositeScore({isGuest:true}),1);
  assert.ok(c.playerCompositeScore({kills:30,deaths:0,matches:1},{kd:1})<1.5);
  assert.equal(c.playerCompositeScore({...pool[0],adjustedRating:500}),pool[0].score);
});
test('5×5 совпадает с независимым полным перебором, включая крайние веса',()=>{
  for(const w of [{rating:1},{kd:1},{adr:1},{kast:1},{}]){
    const ten=pool.slice(0,10).map(p=>({...p,score:c.playerCompositeScore(p,w)}));
    const result=c.findBestTeams(ten);
    const total=ten.reduce((s,p)=>s+p.score,0);
    let minimum=Infinity;
    function enumerate(index,n,sum){
      if(n===5){minimum=Math.min(minimum,Math.abs(2*sum-total));return;}
      if(index===10)return;
      enumerate(index+1,n+1,sum+ten[index].score);
      enumerate(index+1,n,sum);
    }
    enumerate(0,0,0);
    assert.ok(Math.abs(minimum-result.diff)<1e-10);
    assert.equal(new Set([...result.teamA,...result.teamB].map(p=>p.id)).size,10);
    assert.equal(result.teamA.length,5);
    assert.deepEqual(c.findBestTeams(ten.reverse()).teamA.map(p=>p.id),result.teamA.map(p=>p.id));
  }
  assert.equal(c.findBestTeams(Array(10).fill(pool[0])),null);
});
test('Драфт на реальных данных фиксирует капитанов и ограничивает случайный разброс',()=>{
  const caps=pool.slice(0,4),rest=pool.slice(4,20);
  const a=c.solveDraft(caps,rest), b=c.solveDraft(caps,rest,true,a.teams);
  for(const result of [a,b]){
    assert.equal(new Set(result.teams.flatMap(t=>[t.captain,...t.players]).map(p=>p.id)).size,20);
    result.teams.forEach((t,i)=>{
      assert.equal(t.captain.id,caps[i].id);
      assert.equal(t.players.length,4);
      assert.ok(Math.abs(t.sumScore-t.players.reduce((s,p)=>s+p.score,caps[i].score))<1e-10);
    });
  }
  assert.ok(b.spread<=a.spread+.010000001);
  assert.ok(a.spread<=b.spread+1e-10);
  assert.notDeepEqual(a.teams.map(t=>t.players.map(p=>p.id).sort()),b.teams.map(t=>t.players.map(p=>p.id).sort()));
});
test('Известный оптимум драфта, неизбежный разрыв и некорректный ввод',()=>{
  const group=Array.from({length:20},(_,i)=>({id:String(i),score:i<4?1:i-3}));
  const run=()=>c.solveDraft(group.slice(0,4),group.slice(4));
  assert.equal(run().spread,0);
  group.forEach(p=>p.score=1);
  group[0].score=2;
  assert.equal(run().spread,1);
  group[4].score=NaN;
  assert.equal(run(),null);
  assert.equal(c.splitLobby(group,['1','2','3','3']),null);
});
test('70 участников, 4 капитана и 66 игроков получают поровну за 33 раунда',()=>{
  let group=Array.from({length:70},(_,id)=>({id:String(id)}));
  const caps=['0','3','8','69'],counts=new Map();
  for(let i=0;i<33;i++){
    const {captains,active,waiting}=c.splitLobby(group,caps);
    assert.equal(active.length,16);
    assert.equal(waiting.length,50);
    for(const p of active)counts.set(p.id,(counts.get(p.id)||0)+1);
    group=[...captains,...waiting,...active];
  }
  assert.equal(counts.size,66);
  assert.ok([...counts.values()].every(n=>n===8));
});
