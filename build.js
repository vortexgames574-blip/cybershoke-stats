import {addPlayerExtras,packSnapshot} from './player-extras.js';
import {clipURL} from './highlights.js';
import { opponentPreview, details, extended } from './analytics.js';
import { scoreMap, onlineStats, compareOnline } from './online-rating.js';
// build.js — АГРЕГАЦИЯ ДАННЫХ + ВАЛИДАЦИЯ + КЭШ АВАТАРОК
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MATCHES_DIR = path.join(__dirname, 'data', 'matches');
const lineups=fs.readJsonSync(path.join(__dirname, "data", "lineups.json"));
const roles = fs.readJsonSync(path.join(__dirname, 'data', 'substitutions.json'));
const CACHE_FILE = path.join(__dirname, 'data', 'avatars-cache.json');
const LOGS_DIR = path.join(__dirname, 'logs');
const OUTPUT_FILE = path.join(__dirname, 'docs', 'data', 'stats.json');

const STEAM_API_KEY = process.env.STEAM_API_KEY || '';
const CACHE_TTL_DAYS = 30;

const logLines = [];
function log(level, msg) {
  const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${msg}`;
  console.log(line);
  logLines.push(line);
}
async function flushLog() {
  await fs.ensureDir(LOGS_DIR);
  const fname = `build-${new Date().toISOString().slice(0, 10)}.log`;
  await fs.appendFile(path.join(LOGS_DIR, fname), logLines.join('\n') + '\n');
}

function num(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
}

function validateMap(mapData) {
  if (!mapData || !Array.isArray(mapData.players)) return { ok: false };
  if (mapData.players.length !== 10) return { ok: false };
  if (new Set(mapData.players.map(p=>String(p.id || p.name))).size!==10) return {ok:false};
  if (mapData._warning) return { ok: false };

  const totalK = mapData.players.reduce((s, p) => s + (Number(p.kills) || 0), 0);
  const totalD = mapData.players.reduce((s, p) => s + (Number(p.deaths) || 0), 0);
  if (totalK <= 0 || totalD <= 0 || totalK > 500 || totalD > 500) return { ok: false };

  for (const p of mapData.players) {
    const k = Number(p.kills) || 0;
    const d = Number(p.deaths) || 0;
    const a = Number(p.assists) || 0;
    const adr = num(p.adr);
    const kast = num(p.kast);
    const rating = num(p.rating);

    if (![k,d,a].every(v=>Number.isInteger(v) && v>=0)) return {ok:false};
    if (k > 60 || d > 60 || a > 40) return { ok: false };
    if (adr !== null && (adr < 5 || adr > 300)) return { ok: false };
    if (kast !== null && (kast < 5 || kast > 100)) return { ok: false };
    if (rating !== null && (rating < 0.02 || rating > 4.0)) return { ok: false };
  }
  return { ok: true };
}

async function loadAvatarCache() {
  if (await fs.pathExists(CACHE_FILE)) {
    try { return await fs.readJson(CACHE_FILE); } catch (e) {}
  }
  return {};
}
async function saveAvatarCache(cache) {
  await fs.ensureDir(path.dirname(CACHE_FILE));
  await fs.writeJson(CACHE_FILE, cache, { spaces: 2 });
}
function isCacheFresh(entry) {
  if (!entry || !entry.updatedAt) return false;
  return ((Date.now() - entry.updatedAt) / (1000 * 60 * 60 * 24)) < CACHE_TTL_DAYS;
}

async function fetchSteamAvatars(steamIds) {
  const cache = await loadAvatarCache();
  const result = new Map();
  const toFetch = [];

  for (const id of steamIds) {
    const entry = cache[id];
    if (process.env.OFFLINE) { if (entry?.avatar) result.set(id, entry.avatar); continue; }
    if (isCacheFresh(entry)) result.set(id, entry.avatar);
    else toFetch.push(id);
  }

  log('info', `Аватарок из кэша: ${result.size}, нужно обновить: ${toFetch.length}`);
  if (toFetch.length === 0) return result;

  if (STEAM_API_KEY) {
    const chunks = [];
    for (let i = 0; i < toFetch.length; i += 100) chunks.push(toFetch.slice(i, i + 100));
    for (const chunk of chunks) {
      try {
        const res = await fetch(`https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${STEAM_API_KEY}&steamids=${chunk.join(',')}`);
        if (res.ok) {
          const data = await res.json();
          if (data.response?.players) {
            for (const p of data.response.players) {
              result.set(p.steamid, p.avatarmedium);
              cache[p.steamid] = { avatar: p.avatarmedium, updatedAt: Date.now() };
            }
          }
        }
      } catch (err) { log('error', `Steam API: ${err.message}`); }
    }
    await saveAvatarCache(cache);
    return result;
  }

  log('info', 'STEAM_API_KEY не задан, парсим публичные профили...');
  for (const id of toFetch) {
    try {
      const res = await fetch(`https://steamcommunity.com/profiles/${id}/?xml=1`);
      if (res.ok) {
        const text = await res.text();
        const m = text.match(/<avatarMedium><!\[CDATA\[(.*?)\]\]><\/avatarMedium>/i);
        if (m && m[1]) {
          result.set(id, m[1]);
          cache[id] = { avatar: m[1], updatedAt: Date.now() };
        }
      }
    } catch (err) {}
    await new Promise(r => setTimeout(r, 250));
  }
  await saveAvatarCache(cache);
  return result;
}

function getRank(avgRating) {
  if (avgRating === null) return { name: 'Silver', color: '#8b96a5', icon: 'shield' };
  if (avgRating < 0.9) return { name: 'Silver', color: '#8b96a5', icon: 'shield' };
  if (avgRating < 1.05) return { name: 'Green', color: '#10b981', icon: 'shield-check' };
  if (avgRating < 1.15) return { name: 'Blue', color: '#4d6bfe', icon: 'shield-plus' };
  if (avgRating < 1.3) return { name: 'Purple', color: '#a855f7', icon: 'gem' };
  return { name: 'GEIMERI', color: '#ef4444', icon: 'crown' };
}

function calculateStats(matches, steamAvatars, online = false) {
  const playerMap = new Map();
  const mapStatsRaw = {};
  const recentMatches = [];
  let totalKillsAll = 0, totalDeathsAll = 0, totalMapsPlayed = 0;

  const records = {
    maxKills: { value: 0, player: '', playerId: '', map: '', date: '', matchId: '' },
    maxDeaths: { value: 0, player: '', playerId: '', map: '', date: '', matchId: '' },
    maxAdr: { value: 0, player: '', playerId: '', map: '', date: '', matchId: '' }
  };

  const sortedMatches = [...matches].sort((a, b) => online ? Number(a.matchId)-Number(b.matchId) : new Date(a.date) - new Date(b.date));
  let skippedMaps = 0;

  for (const match of sortedMatches) {
    const maps = (match.maps || []).filter(m=>validateMap(m).ok);
    skippedMaps += (match.maps?.length || 0) - maps.length;
    if(!maps.length) continue;
    recentMatches.push({ matchId: match.matchId, url: match.url, date: match.date, maps: maps.map(m => m.map) });
    totalMapsPlayed += maps.length;

    for (const mapData of maps) {
      const mapName = mapData.map || 'unknown';
      if (!mapStatsRaw[mapName]) {
        mapStatsRaw[mapName] = { matches: 0, totalKills: 0, totalDeaths: 0, ratingSum: 0, ratingCount: 0, playersMap: new Map() };
      }
      mapStatsRaw[mapName].matches += 1;

      for (const p of mapData.players) {
        const pid = p.id && !String(p.id).startsWith('name_') ? String(p.id) : String(p.id || p.name);

        if (!playerMap.has(pid)) {
          playerMap.set(pid, {
            id: pid, name: p.name, lastPlayed: match.date,
            matchIds: new Set(),
            kills: 0, deaths: 0, assists: 0,
            adrSum: 0, adrCount: 0, kastSum: 0, kastCount: 0, ratingSum: 0, ratingCount: 0,
            history: [], matchHistory: []
          });
        }
        const st = playerMap.get(pid);
        if (new Date(match.date) >= new Date(st.lastPlayed)) {
          st.name = p.name; 
          st.lastPlayed = match.date;
        }
        
        st.matchIds.add(match.matchId); 

        const k = Math.round(Number(p.kills)) || 0;
        const d = Math.round(Number(p.deaths)) || 0;
        const a = Math.round(Number(p.assists)) || 0;
        st.kills += k; st.deaths += d; st.assists += a;
        mapStatsRaw[mapName].totalKills += k;
        mapStatsRaw[mapName].totalDeaths += d;
        totalKillsAll += k; totalDeathsAll += d;

        const adrVal = num(p.adr), kastVal = num(p.kast), ratingVal = num(p.rating);

        let perf = online ? p.onlineRating : ratingVal;
        if (perf === null) {
          const kd = d > 0 ? k / d : (k > 0 ? 2.0 : 1.0);
          let proxyRating = 0.5 + kd * 0.5;
          if (k > 15) proxyRating += (k - 15) * 0.02;
          perf = Math.min(3.0, proxyRating);
        }
        if (!online && perf !== null) perf = +(Number(perf).toFixed(2));

        if (k > records.maxKills.value) records.maxKills = { value: k, player: p.name, playerId: pid, map: mapName, date: match.date, matchId: match.matchId };
        if (d > records.maxDeaths.value) records.maxDeaths = { value: d, player: p.name, playerId: pid, map: mapName, date: match.date, matchId: match.matchId };
        if (adrVal !== null && adrVal > records.maxAdr.value) records.maxAdr = { value: adrVal, player: p.name, playerId: pid, map: mapName, date: match.date, matchId: match.matchId };

        if (perf !== null) {
          mapStatsRaw[mapName].ratingSum += perf;
          mapStatsRaw[mapName].ratingCount += 1;
        }
        if (!mapStatsRaw[mapName].playersMap.has(pid)) {
          mapStatsRaw[mapName].playersMap.set(pid, { id: pid, name: p.name, avatar: '', matches: 0, kills: 0, deaths: 0, ratingSum: 0 });
        }
        const mp = mapStatsRaw[mapName].playersMap.get(pid);
        mp.matches += 1; mp.kills += k; mp.deaths += d;
        if (perf) mp.ratingSum += perf;

        if (adrVal !== null) { st.adrSum += adrVal; st.adrCount += 1; }
        if (kastVal !== null) { st.kastSum += kastVal; st.kastCount += 1; }
        if (perf !== null) {
          st.ratingSum += perf;
          st.ratingCount += 1;
          st.history.push({ date: match.date, rating: perf });
        }

        const side=lineups[match.matchId]?.[mapName];
        const teammates=side ? mapData.players.filter(q=>String(q.id)!==pid &&
          side.includes(String(q.id))===side.includes(pid)).map(q=>String(q.id)).sort() : undefined;
        st.matchHistory.push({
          teammates,
          date: match.date, matchId: match.matchId, map: mapData.map,
          kills: k, deaths: d, assists: a,
          adr: adrVal, kast: kastVal, rating: perf,
          rounds:p.rounds_played, seriesMaps:maps.length, detail:p.detail,
          clip:match.clips?.find(c=>c.playerId===pid && c.map===mapName),
          ...(online ? {
            lineup:p.lineup, opponentFactor:p.opponentFactor, version:mapData.ratingVersion} : {}),
            role: roles[match.matchId]?.[pid]?.[mapName] ??
              (maps.indexOf(mapData) > 0 && !maps[maps.indexOf(mapData)-1].players.some(other => other.id === p.id)
                ? 'Вошёл в состав' : null)
        });
      }
    }
  }

  if (skippedMaps > 0) log('warn', `Всего пропущено карт: ${skippedMaps}`);

  // Вычисляем средний рейтинг по всем игрокам для приора
  let totalSum = 0, totalCount = 0;
  for (const p of playerMap.values()) {
    totalSum += p.ratingSum;
    totalCount += p.ratingCount;
  }
  const globalAvg = totalCount > 0 ? totalSum / totalCount : 1.0;
  const C = 5; // Вес приора (эквивалент 5 матчей)

  const getAvatar = (id, name) => steamAvatars.get(String(id)) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name || '?')}&background=4d6bfe&color=fff&size=128&bold=true&rounded=true`;

  const players = Array.from(playerMap.values()).map(p => {
    const kd = p.deaths > 0 ? +(p.kills / p.deaths).toFixed(2) : p.kills;
    const avgRating = p.ratingCount > 0 ? +(p.ratingSum / p.ratingCount).toFixed(2) : null;
    
    // Байесовское сглаживание (объективный рейтинг)
    const adjustedRating = p.ratingCount > 0 ? +((C * globalAvg + p.ratingSum) / (C + p.ratingCount)).toFixed(2) : null;
    
    const complete=p.matchHistory.every(h=>Number.isInteger(h.rounds)&&h.rounds>0);
    const extra = online ? onlineStats(p.matchHistory) : complete ? {
      rounds:p.matchHistory.reduce((s,h)=>s+h.rounds,0),extended:extended(p.matchHistory)
    } : {};
    const rank = getRank(extra.tournamentScore ?? adjustedRating);
    const realMatches = p.matchIds ? p.matchIds.size : 0;
    
    return {
      ...p,
      matches: realMatches, 
      avatar: getAvatar(p.id, p.name),
      kd,
      avgRating,
      adjustedRating, // Новое поле
      avgAdr: p.adrCount > 0 ? +(p.adrSum / p.adrCount).toFixed(1) : null,
      avgKast: p.kastCount > 0 ? +(p.kastSum / p.kastCount).toFixed(1) : null,
      ...extra,
      rankName: rank.name,
      rankColor: rank.color,
      rankIcon: rank.icon
    };
  });

  players.forEach(p => {
    p.displayName = p.name;
    delete p.matchIds; 
  });

  const displayNameById = new Map(players.map(p => [p.id, p.displayName]));
  for (const key of ['maxKills', 'maxDeaths', 'maxAdr']) {
    const rec = records[key];
    if (rec && rec.playerId && displayNameById.has(rec.playerId)) rec.player = displayNameById.get(rec.playerId);
  }

  // Сортировка по объективному рейтингу
  players.sort(online ? compareOnline : (a, b) => (b.adjustedRating || 0) - (a.adjustedRating || 0));

  const formattedMapStats = Object.entries(mapStatsRaw).map(([map, data]) => {
    const topPlayers = Array.from(data.playersMap.values()).map(pl => ({
        ...pl,
        kd: pl.deaths > 0 ? +(pl.kills / pl.deaths).toFixed(2) : pl.kills,
        avgRating: pl.matches > 0 ? +(pl.ratingSum / pl.matches).toFixed(2) : 0
      })).sort((a, b) => b.avgRating - a.avgRating);

    const updatedTop = topPlayers.map(tp => {
      const found = players.find(p => p.id === tp.id);
      return { ...tp, avatar: found ? found.avatar : '', displayName: found ? found.displayName : tp.name };
    });

    return {
      map, matches: data.matches,
      avgKd: data.totalDeaths > 0 ? +(data.totalKills / data.totalDeaths).toFixed(2) : data.totalKills,
      avgRating: data.ratingCount > 0 ? +(data.ratingSum / data.ratingCount).toFixed(2) : 0,
      topPlayers: updatedTop
    };
  }).sort((a, b) => b.matches - a.matches);

  const eligibleForStability = players.filter(p => p.matches >= 3);
  let mostStable = null;
  if (eligibleForStability.length > 0) {
    const stats = eligibleForStability.map(p => {
      const ratings = p.matchHistory.map(h => h.rating).filter(r => r !== null && r > 0);
      if (ratings.length < 3) return null;
      const mean = ratings.reduce((a, b) => a + b, 0) / ratings.length;
      const variance = ratings.reduce((sum, r) => sum + Math.pow(r - mean, 2), 0) / ratings.length;
      return { player: p.displayName, playerId: p.id, stdDev: parseFloat(Math.sqrt(variance).toFixed(2)) };
    }).filter(Boolean);
    if (stats.length > 0) mostStable = stats.sort((a, b) => a.stdDev - b.stdDev)[0];
  }

  let highestPeak = null, lowestRating = null;
  for (const p of players) {
    for (const h of p.matchHistory) {
      if (h.rating && h.rating > 0) {
        if (!highestPeak || h.rating > highestPeak.rating) highestPeak = { player: p.displayName, playerId: p.id, rating: h.rating, map: h.map };
        if (!lowestRating || h.rating < lowestRating.rating) lowestRating = { player: p.displayName, playerId: p.id, rating: h.rating, map: h.map };
      }
    }
  }

  let favoriteMap = null;
  if (formattedMapStats.length > 0) favoriteMap = { map: formattedMapStats[0].map, matches: formattedMapStats[0].matches };

  return {
    ...(online ? { onlineRating: true } : {}),
    players, mapStats: formattedMapStats,
    recentMatches: recentMatches.slice(-10).reverse(),
    totalMatches: recentMatches.length, 
    records,
    funStats: { totalHours: Math.round(totalMapsPlayed * 40 / 60), totalKills: totalKillsAll, totalDeaths: totalDeathsAll },
    funFacts: { mostStable, highestPeak, lowestRating, favoriteMap }
  };
}

async function main() {
  await fs.ensureDir(path.dirname(OUTPUT_FILE));
  const files = (await fs.readdir(MATCHES_DIR)).filter(f => f.endsWith('.json') && !f.includes('_awpy'));
  if (files.length === 0) {
    log('error', 'Нет матчей в data/matches/');
    await flushLog();
    return;
  }

  const seen = new Set();
  const allMatches = [];
  const tournamentsMap = new Map();
  const allSteamIds = new Set();

  for (const file of files) {
    try {
      const match = await fs.readJson(path.join(MATCHES_DIR, file));
      const key = String(match.matchId);
      if (!match.matchId || seen.has(key)) {
        log('warn', 'Повтор или пропущен ID: ' + file);
        continue;
      }
      seen.add(key);
      allMatches.push(match);
      const tName = match.tournament || 'Без турнира';
      if (!tournamentsMap.has(tName)) tournamentsMap.set(tName, []);
      tournamentsMap.get(tName).push(match);
    } catch (err) {
      log('error', `Не удалось прочитать ${file}: ${err.message}`);
    }
  }

  log('info', `Всего матчей: ${allMatches.length}`);

  for (const match of allMatches) {
    for (const map of match.maps || []) {
      for (const p of map.players || []) {
        if (p.id && String(p.id).length > 10 && !String(p.id).startsWith('name_')) {
          allSteamIds.add(String(p.id));
        }
      }
    }
  }

  for (const match of allMatches) {
    if (!match.maps) continue;
    for (const map of match.maps) {
      if (!map.players) continue;
      for (const p of map.players) {
        if (p.rating === null || p.rating === undefined) {
          const k = Number(p.kills) || 0;
          const d = Number(p.deaths) || 0;
          const kd = d > 0 ? k / d : (k > 0 ? 2.0 : 1.0);
          let proxyRating = 0.5 + kd * 0.5;
          if (k > 15) proxyRating += (k - 15) * 0.02;
          p.rating = +Math.min(3.0, proxyRating).toFixed(2);
        }
      }
    }
  }

  log('info', `Уникальных Steam ID после склейки: ${allSteamIds.size}`);
  log('info', 'Запрашиваем аватарки...');
  const steamAvatars = await fetchSteamAvatars([...allSteamIds]);

  const demos=new Map();
  for(const match of allMatches) {
    if(!/^\d+$/.test(String(match.matchId))) continue;
    const file=path.join(MATCHES_DIR,match.matchId+'_awpy.json');
    const demo=await fs.pathExists(file)?await fs.readJson(file):[];
    demos.set(match.matchId,demo);
    const meta=path.join(__dirname,'data','highlights',match.matchId+'.json');
    if(await fs.pathExists(meta)){
      const clips=await fs.readJson(meta);
      match.clips=clips.filter(c=>clipURL(c.url) && c.url.endsWith('_'+c.playerId+'.mp4') &&
        Number.isInteger(c.round) && c.round>0 && Number.isInteger(c.kills) && c.kills>=1 && c.kills<=5 &&
        match.maps.some(m=>m.map===c.map && m.players.some(p=>String(p.id)===c.playerId)) &&
        demo.some(r=>r.map_name===c.map && String(r.steamid)===c.playerId && r.rounds_played>=c.round));
    }
    for(const map of match.maps||[]) for(const p of map.players||[]) {
      const rows=demo.filter(d=>d.map_name===map.map && String(d.steamid)===String(p.id));
      if(rows.length!==1 || rows[0].kills!==p.kills || rows[0].deaths!==p.deaths) continue;
      p.detail=details(rows[0]);
      p.rounds_played=rows[0].rounds_played;
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    totalMatchesCount: allMatches.length,
    allMatches,
    tournaments: { 'Все матчи': calculateStats(allMatches, steamAvatars) }
  };

  for (const [tName, tMatches] of tournamentsMap.entries()) {
    if (tName.trim().toLowerCase() !== 'онлайн') {
      output.tournaments[tName] = calculateStats(tMatches, steamAvatars);
      continue;
    }
    const accepted = [];
    for (const match of tMatches) {
      const demo = demos.get(match.matchId) ?? [];
      if (match.maps?.length && match.maps.every(m => validateMap(m).ok && scoreMap(m, demo))) {
        accepted.push(match);
      } else {
        log('warn', 'Неполные данные серии ' + match.matchId);
      }
    }
    opponentPreview(accepted,lineups);
    output.tournaments[tName] = calculateStats(accepted, steamAvatars, true);
    output.tournaments[tName].excluded = tMatches.length - accepted.length;
  }

  addPlayerExtras(output,demos);
  await fs.writeJson(OUTPUT_FILE, output, { spaces: 2 });
  packSnapshot(output);
  log('info', 'Статистика обновлена!');
  await flushLog();
}

main().catch(async (err) => {
  log('error', err.stack || err.message);
  await flushLog();
  process.exit(1);
});