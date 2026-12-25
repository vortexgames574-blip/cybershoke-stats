let currentStats;
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ALIAS_BY_ID = new Map([['76561199109745015', 'q1nce_']]);
const PLAYER_ALIASES_BY_NAME = new Map([
  ['BB-00 (5015)', 'q1nce_'],
  ['Unknown', 'St1gmat'],
  ['unknown', 'St1gmat']
]);

function aliasText(str) {
  if (typeof str !== 'string' || str === '') return str;
  return PLAYER_ALIASES_BY_NAME.get(str) ?? str;
}

function displayName(p) {
  if (!p) return '';
  const id = p.id != null ? String(p.id) : '';
  if (id) {
    const alias = ALIAS_BY_ID.get(id);
    if (alias) return alias;
  }
  const raw = p.displayName || p.name || '';
  return aliasText(raw);
}

function matchesFilter(p, query) {
  const q = (query || '').toLowerCase();
  if (!q) return true;
  const raw = (p.displayName || p.name || '').toLowerCase();
  const shown = String(displayName(p)).toLowerCase();
  return raw.includes(q) || shown.includes(q);
}
function eventTags(d) {
  if(!d) return [];
  return [['ace','Эйс'],['quad','4K'],['v5','1 против 5'],['v4','1 против 4'],['v3','1 против 3']]
    .filter(([k])=>d[k]>0).map(([key,title])=>({key,title:title+(d[key]>1?' ×'+d[key]:'')}));
}
const BALANCER_DEFAULTS = { rating: 0.5, kd: 0.2, adr: 0.2, kast: 0.1 };
const BALANCER_WEIGHTS_KEY = 'balancerWeights';

function normalizeWeights(w) {
  const r = Math.max(0, Number(w?.rating) || 0);
  const k = Math.max(0, Number(w?.kd) || 0);
  const a = Math.max(0, Number(w?.adr) || 0);
  const s = Math.max(0, Number(w?.kast) || 0);
  const sum = r + k + a + s;
  if (sum <= 0) return { ...BALANCER_DEFAULTS };
  return { rating: r / sum, kd: k / sum, adr: a / sum, kast: s / sum };
}

function getBalancerWeights() {
  try {
    const raw = localStorage.getItem(BALANCER_WEIGHTS_KEY);
    if (raw) {
      const w=JSON.parse(raw);
      const values=Object.keys(BALANCER_DEFAULTS).map(k=>w[k]);
      if(values.every(v=>Number.isFinite(v)&&v>=0&&v<=1) && values.some(Boolean)) return w;
    }
  } catch (e) {}
  return { ...BALANCER_DEFAULTS };
}
function saveBalancerWeights(w) {
  try { localStorage.setItem(BALANCER_WEIGHTS_KEY, JSON.stringify(w)); } catch (e) {}
}

function shuffled(input) {
  const arr = [...input];
  for (let i=arr.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}

function weightPercentages(w) {
  const entries = Object.entries(normalizeWeights(w)).map(([key,v])=>({key,exact:v*100,n:Math.floor(v*100)}));
  let remainder = 100-entries.reduce((s,e)=>s+e.n,0);
  entries.sort((a,b)=>(b.exact-b.n)-(a.exact-a.n));
  for (const e of entries) if (remainder > 0) {e.n++; remainder--;}
  return Object.fromEntries(entries.map(e=>[e.key,e.n]));
}

// K/D is mapped to [0,2]. One zero-death game cannot determine a whole team's score.
function features(p) {
  const total = p.kills+p.deaths;
  const kd = total>0 ? 2*p.kills/total : Number.isFinite(p.kd) ? 2*p.kd/(1+p.kd) : null;
  const average = (sum,count,fallback)=>count>0 ? sum/count : fallback;
  return {
    rating:p.quality ?? average(p.ratingSum,p.ratingCount,p.avgRating ?? p.adjustedRating),
    kd,
    adr:p.exactAdr ?? average(p.adrSum,p.adrCount,p.avgAdr),
    kast:p.exactKast ?? average(p.kastSum,p.kastCount,p.avgKast)
  };
}

function baseline(players) {
  const data=players.filter(p=>!p.isGuest).map(features);
  const out={rating:1,kd:1,adr:75,kast:70};
  for (const key of Object.keys(out)) {
    const values=data.map(x=>x[key]).filter(Number.isFinite);
    const mean=values.reduce((s,v)=>s+v,0)/values.length;
    if (mean>0) out[key]=mean;
  }
  return out;
}

function rawStrength(f, weights, ref) {
  return Object.entries(normalizeWeights(weights)).reduce((sum,[k,w])=>
    sum+w*(Number.isFinite(f[k]) ? f[k]/ref[k] : 1),0);
}

function playerCompositeScore(p,w,ref=baseline(currentStats?.players ?? [])) {
  if (!p || p.isGuest) return 1;
  const count=Math.max(0,p.volume ?? p.matches ?? 0);
  return 1+(rawStrength(features(p),w,ref)-1)*count/(count+3);
}

function mapPlayerCompositeScore(p,entry,w,ref=baseline(currentStats.players)) {
  const overall=playerCompositeScore(p,w,ref);
  if (!entry?.matches) return overall;
  const f=features(p), local=features(entry);
  const rows=(p.matchHistory||[]).filter(h=>h.map===entry.map);
  for (const [k,field] of [['adr','adr'],['kast','kast'],['rating','rating']]) {
    const valid=rows.filter(h=>Number.isFinite(h[field]));
    if (valid.length) local[k]=valid.reduce((s,h)=>s+h[field]*(h.rounds||1),0)/valid.reduce((s,h)=>s+(h.rounds||1),0);
    else local[k] ??= f[k];
  }
  return (overall*5+rawStrength(local,w,ref)*entry.matches)/(entry.matches+5);
}

function getPlaystyle(p) {
  if (!p || p.isGuest || p.matches<3) return 'Универсал';
  if (p.avgAdr>=85 && p.kd>=1.1) return 'Фраггер';
  if (p.avgKast>=75 && p.avgAdr<=70) return 'Саппорт';
  return 'Универсал';
}

function findBestTeams(input, locks={}) {
  if (input.length!==10 || new Set(input.map(p=>p.id)).size!==10 || input.some(p=>!Number.isFinite(p.score))) return null;
  const pool=input.map(p=>({...p,role:getPlaystyle(p)})).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const sum=(team,key)=>team.reduce((s,p)=>s+(p[key]??0),0);
  let best=null;
  // A lock makes the two mirror orientations distinct.
  const step = Object.keys(locks).length ? 1 : 2;
  for(let mask=1;mask<1024;mask+=step) {
    const teamA=pool.filter((_,i)=>mask&(1<<i));
    if(teamA.length!==5) continue;
    if(pool.some((p,i)=>locks[p.id] && locks[p.id] !== ((mask & (1<<i)) ? "A":"B"))) continue;
    const teamB=pool.filter((_,i)=>!(mask&(1<<i)));
    const sumA=sum(teamA,'score'),sumB=sum(teamB,'score');
    const diff=Math.abs(sumA-sumB);
    const roles=['Фраггер','Саппорт'].reduce((s,role)=>s+Math.abs(
      teamA.filter(p=>p.role===role).length-teamB.filter(p=>p.role===role).length),0);
    const sorted=t=>t.map(p=>p.score).sort((a,b)=>a-b);
    const b=sorted(teamB);
    const shape=sorted(teamA).reduce((s,v,i)=>s+(v-b[i])**2,0);
    if(!best || diff<best.diff-1e-12 || (Math.abs(diff-best.diff)<1e-12 &&
        (roles<best.roles || (roles===best.roles && shape<best.shape)))) {
      best={teamA,teamB,sumA,sumB,diff,realDiff:diff,roles,shape,
        kdA:sum(teamA,'kd'),kdB:sum(teamB,'kd'),adrA:sum(teamA,'avgAdr'),adrB:sum(teamB,'avgAdr')};
    }
  }
  return best;
}

function splitLobby(participants,capIds) {
  const unique=new Map(participants.map(p=>[p.id,p]));
  if(unique.size!==participants.length || participants.length<20 || capIds.length!==4 ||
     new Set(capIds).size!==4 || !capIds.every(id=>unique.has(id))) return null;
  const captains=capIds.map(id=>unique.get(id));
  const others=participants.filter(p=>!capIds.includes(p.id));
  return {captains,active:others.slice(0,16),waiting:others.slice(16)};
}

// For fixed first two teams the last two have constant combined strength.
// Their closest split minimizes the overall range and the sum of squared deviations.
function solveDraft(caps,players,shuffle=false,previous=[]) {
  const all=[...caps,...players];
  if(caps.length!==4 || players.length!==16 || new Set(all.map(p=>p.id)).size!==20 ||
      all.some(p=>!Number.isFinite(p.score))) return null;
  const pool=shuffle ? shuffled(players) : players;
  const {min,max,abs,random}=Math;
  const masks=[], sums=new Float64Array(65536);
  for(let a=0;a<13;a++) for(let b=a+1;b<14;b++) for(let c=b+1;c<15;c++) for(let d=c+1;d<16;d++) {
    const m=(1<<a)|(1<<b)|(1<<c)|(1<<d);
    masks.push(m);
    sums[m]=pool[a].score+pool[b].score+pool[c].score+pool[d].score;
  }
  const last=new Uint16Array(65536), gap=new Float64Array(65536).fill(Infinity);
  for(const a of masks) for(const b of masks) {
    if(a&b) continue;
    const key=a|b, diff=abs((caps[2].score+sums[a])-(caps[3].score+sums[b]));
    if(diff<gap[key]) {gap[key]=diff; last[key]=a;}
  }
  const old=previous.map(t=>t.players.reduce((m,p)=>m|(1<<pool.findIndex(q=>q.id===p.id)),0));
  let best=Infinity, variance=Infinity, chosen, count=0;
  const visit=(randomize)=>{
    for(const a of masks) for(const b of masks) {
      if(a&b) continue;
      const rest=65535^(a|b), c=last[rest], d=rest^c;
      const x=caps[0].score+sums[a],y=caps[1].score+sums[b],z=caps[2].score+sums[c],t=caps[3].score+sums[d];
      const spread=max(x,y,z,t)-min(x,y,z,t);
      if(randomize) {
        if(spread>best+0.01 || (old[0]===a && old[1]===b && old[2]===c)) continue;
        if(random()<1/++count) chosen=[a,b,c,d];
      } else if(spread<=best+1e-12) {
        const sq=x*x+y*y+z*z+t*t;
        if(spread<best-1e-12 || sq<variance) {best=spread;variance=sq;chosen=[a,b,c,d];}
      }
    }
  };
  visit(false);
  if(shuffle) visit(true);
  const teams=chosen.map((mask,i)=>({captain:caps[i],captainScore:caps[i].score,
    players:pool.filter((_,j)=>mask&(1<<j)),sumScore:caps[i].score+sums[mask]}));
  const totals=teams.map(t=>t.sumScore);
  return {teams,spread:max(...totals)-min(...totals),optimal:best};
}

