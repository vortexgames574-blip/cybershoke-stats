import { details, components, extended } from './analytics.js';
// Карта сравнивается со своим составом. Среднее по 10 игрокам равно 1.
export function scoreMap(map, demo) {
  const players = map.players;
  const rows = players.map(p => {
    const source = demo.filter(d => d.map_name === map.map && String(d.steamid) === String(p.id));
    const rounds = p.rounds_played ?? (source.length === 1 ? source[0].rounds_played : null);
    if (!Number.isInteger(rounds) || rounds <= 0 ||
        ![p.kills,p.deaths,p.assists,p.adr,p.kast].every(x => Number.isFinite(x) && x >= 0) ||
        p.deaths > rounds || p.kast > 100) return null;
    p.detail=details(source.length===1 ? source[0] : p);
    p.rounds_played=rounds;
    return components(p,rounds);
  });
  if (rows.includes(null) || new Set(players.map(p => String(p.id))).size !== 10 ||
      new Set(players.map(p => p.rounds_played)).size !== 1) return false;
  const full = players.every(p=>p.detail);
  const weights = full ? [0.25,0.25,0.15,0.10,0.10,0.10,0.05] : [0.35,0.30,0.20,0.15];
  map.ratingVersion = full ? 2 : 1;
  const means = weights.map((_, j) => rows.reduce((s,r) => s + r[j], 0) / rows.length);
  if (!means[0] && !means[1]) return false;
  players.forEach((p,i) => {

    p.onlineRating = weights.reduce((s,w,j) => s + w * (means[j] ? rows[i][j] / means[j] : 1), 0);
  });
  return true;
}

export function onlineStats(history) {
  const series = new Map();
  let rounds = 0, damage = 0, kast = 0;
  for (const h of history) {
    const game = series.get(h.matchId) ?? { maps: 0, total: h.seriesMaps, points: 0, preview: 0, rounds: 0 };
    game.maps++;
    game.points += h.rating * h.rounds;
    game.preview += h.rating * h.rounds * (h.opponentFactor ?? 1);
    game.rounds += h.rounds;
    series.set(h.matchId, game);
    rounds += h.rounds;
    damage += h.adr * h.rounds;
    kast += h.kast * h.rounds;
  }
  let preview = 0, volume = 0, sum = 0, partial = 0;
  for (const game of series.values()) {
    const share = game.maps / game.total;
    if (share < 1) partial++;
    volume += share;
    sum += share * game.points / game.rounds;
    preview += share * game.preview / game.rounds;
  }
  const quality = sum / volume;
  const factor = volume / (volume + 1);
  return {
    rounds, partial, volume, factor, quality,
    tournamentScore:quality*factor, exactAdr:damage/rounds, exactKast:kast/rounds,
    extended: extended(history), preview: preview/(volume+1),
    avgRating: +quality.toFixed(3),
    adjustedRating: +(quality * factor).toFixed(3),
    avgAdr: +(damage / rounds).toFixed(1),
    avgKast: +(kast / rounds).toFixed(1)
  };
}

export function compareOnline(a,b) {
  return (b.tournamentScore ?? b.adjustedRating) - (a.tournamentScore ?? a.adjustedRating) || b.volume - a.volume ||
    b.matches - a.matches || b.rounds - a.rounds || a.id.localeCompare(b.id);
}
