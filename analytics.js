const fields = ['headshot_kills','opening_kills','opening_deaths','multikill_2k','multikill_3k',
  'multikill_4k','multikill_5k','clutches_played','clutches_won','utility_damage','flash_assists','enemies_flashed'];

export function details(row) {
  if (!row || !fields.every(k=>Number.isFinite(row[k]) && row[k]>=0)) return null;
  return {ace:row.multikill_5k,quad:row.multikill_4k,
    v3:row.clutch_1v3??0,v4:row.clutch_1v4??0,v5:row.clutch_1v5??0,
    hs:row.headshot_kills, fk:row.opening_kills, fd:row.opening_deaths,
    multi:row.multikill_2k+row.multikill_3k+row.multikill_4k+row.multikill_5k,
    won:row.clutches_won, attempts:row.clutches_played, utility:row.utility_damage,
    flash:row.flash_assists, blinded:row.enemies_flashed};
}

// Shrink rare round events towards the map mean. The average component stays at 1.
export function components(p, r) {
  const x = p.detail;
  return [p.adr, p.kills/r, p.kast, 1-p.deaths/r,
    x ? (x.fk+2)/(x.fk+x.fd+4) : null,
    x ? (x.multi+2)/r : null, x ? (p.assists+x.flash+2)/r : null];
}

export function extended(history) {
  const totals = {};
  for (const h of history) {
    if (!h.detail) return null;
    for (const [k,v] of Object.entries(h.detail)) totals[k]=(totals[k]||0)+v;
  }
  const sum = k => history.reduce((s,h)=>s+h[k],0);
  const r=sum('rounds'), kills=sum('kills');
  return {...totals, hsPct:kills ? 100*totals.hs/kills : null, kpr:kills/r, dpr:sum('deaths')/r,
    utilityPR:totals.utility/r, entry:totals.fk-totals.fd};
}

// Try all 126 unordered 5v5 splits. Deaths include non-player deaths.
// Resolve candidates by previous co-appearances, never by player ratings.
export function inferTeam(players, pairs) {
  if (players.length!==10 || players.some(p=>!p.detail)) return null;
  const sum=(arr,fn)=>arr.reduce((s,p)=>s+fn(p),0);
  const kills=sum(players,p=>p.kills), deaths=sum(players,p=>p.deaths);
  const fk=sum(players,p=>p.detail.fk), fd=sum(players,p=>p.detail.fd);
  const options=[];
  for(let mask=1;mask<1024;mask+=2) {
    const side=players.filter((_,i)=>mask & (1<<i));
    if(side.length!==5) continue;
    const kd=sum(side,p=>p.kills+p.deaths), first=sum(side,p=>p.detail.fk+p.detail.fd);
    if(kd<kills || kd>deaths || first<fk || first>fd) continue;
    let support=0;
    for(let i=0;i<10;i++) for(let j=0;j<i;j++)
      if(((mask>>i)&1)===((mask>>j)&1)) support+=pairs.get(pair(players[i],players[j]))||0;
    options.push({side,support});
  }
  options.sort((a,b)=>b.support-a.support);
  if(!options.length || (options.length>1 && options[0].support-options[1].support<3)) return null;
  return new Set(options[0].side.map(p=>p.id));
}
const pair=(a,b)=>[a.id,b.id].sort().join(':');

export function opponentPreview(matches, overrides={}) {
  const past=new Map(), pairs=new Map();
  for(const match of [...matches].sort((a,b)=>Number(a.matchId)-Number(b.matchId))) {
    const seen=new Set(), results=new Map();
    for(const map of match.maps) {
      const ps=map.players;
      const manual=overrides[match.matchId]?.[map.map];
      const side=manual ? new Set(manual) : inferTeam(ps,pairs);
      if(manual && (side.size!==5 || ps.filter(p=>side.has(p.id)).length!==5))
        throw new Error('Проверьте состав '+match.matchId+' '+map.map);
      for(const p of ps) {
        const rivals=side ? ps.filter(q=>side.has(q.id)!==side.has(p.id)) : [];
        const strength=rivals.reduce((s,q)=>{
          const prior=past.get(q.id);
          return s+(prior ? (prior.sum+3)/(prior.n+3) : 1);
        },0)/5;
        p.opponentFactor=side ? 1+Math.max(-0.05,Math.min(0.05,(strength-1)*0.25)) : 1;
        p.lineup=manual?'manual':side?'estimate':'unknown';
        const stat=results.get(p.id)||{sum:0,r:0,count:0};
        stat.sum+=p.onlineRating*p.rounds_played;
        stat.r+=p.rounds_played;
        stat.count++;
        results.set(p.id,stat);
        for(const q of ps) if(q.id!==p.id) seen.add(pair(p,q));
      }
    }
    for(const key of seen) pairs.set(key,(pairs.get(key)||0)+1);
    for(const [id,stat] of results) {
      const prior=past.get(id)||{sum:0,n:0};
      const share=stat.count/match.maps.length;
      prior.sum+=share*stat.sum/stat.r;
      prior.n+=share;
      past.set(id,prior);
    }
  }
}
