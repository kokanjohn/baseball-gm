/**
 * engine/AroundSets.js
 * r322 §122.221 Hardcore mode's new sets, shared by Normal and Hardcore (the user's choice: Hardcore is more of the same
 * messages, more often). Each is a GM decision under the line (§122.214), around the game (AroundGame.aroundCandidates
 * draws them through the day plan, within AROUND.budget at the mode's pace, DayPlan.paceOf). The messages are
 * data/cards-around.js's, in parts.
 *
 *   promoCandidate        a promotion night pitched 10–20 days before a home date (a weekend first): a bobblehead of one
 *                         of ours, a theme night, fireworks after a night game, a kids' giveaway. Yes: paid now, that
 *                         night's crowd up (FinanceEngine.crowdFor reads finances.promoNights).
 *   promoStepCandidate    the night's own steps: the order size a few days before (or, if the player on the bobblehead
 *                         has left the club, what to do about it); after the night, the stock left over (to the charity,
 *                         or sold in the team store).
 *   roadMediaCandidate    a road series' opener: the city's paper, radio or TV wants a player of ours (a hometown player
 *                         first) or the GM.
 *   charityCandidate      at home, a visit for a remembered charity or the youth league (on the off day when there is
 *                         one); on the road, the city's children's hospital (rd8, merged in).
 *   sponsorHostCandidate  a sponsor wants a player at a suite meet-and-greet at home, or the GM and a player at a client
 *                         dinner on the road.
 *
 * PURE: no StateManager.
 */
import { AROUND, PHASE, PLAYER_GROUP } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';
import { pacedGap, pacedChance } from './DayPlan.js';
import { sameOpponent } from './Opponents.js';
import { hometownPlayer } from './AwayDays.js';
import { partyName, standingOf } from './Memory.js';
import { ballDate } from './BallDate.js';
import { kmBetween, legBy, venueId } from './GameDay.js';   // r357 §122.258

const DAY = 86_400_000;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];   // r345 §122.246 a game by its date, never a weekday
const capFirst = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;   // (r345 a game's words at the start of a sentence)
const _dateOf = (st, ms) => { const d = ballDate(st, ms); return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`; };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = (n) => WORDS[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kFmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M` : `$${k}K`);
const ACTIVE = new Set([PLAYER_GROUP.STARTING_HITTERS, PLAYER_GROUP.BENCH_HITTERS, PLAYER_GROUP.STARTING_PITCHERS, PLAYER_GROUP.BULLPEN]);

// (by the calendar, as AroundGame: the same whether a delivery runs a few seconds sooner or later)
const daysApart = (a, b) => { const x = new Date(a); x.setHours(0, 0, 0, 0); const y = new Date(b); y.setHours(0, 0, 0, 0); return Math.round((y - x) / DAY); };
const gapOk = (done, atMs, days) => done == null || daysApart(done, atMs) >= days;
const roll = (state, ...k) => dice(diceSeed(state), 'around', ...k)();
const costIn = (state, [lo, hi], ...k) => Math.max(lo, Math.round((lo + roll(state, 'cost', ...k) * (hi - lo)) / 5) * 5) || lo;
const inSeason = (state, g) => g && !g.isSpring && !g.isPlayoff && state.phase !== PHASE.SPRING_TRAINING;
const clubOf = (state, id) => (state.leagueTeams || []).find(t => t.id === id) || null;
const cityOf = (club, g) => club?.city || (club?.name || g?.opponent || '').split(' ').slice(0, -1).join(' ') || 'their city';

/** The next game opens a series (home or road, a new opponent). */
function seriesOpener(state, g) {
  const sched = state.schedule || [];
  const i = sched.indexOf(g), prev = i > 0 ? sched[i - 1] : null;
  return !prev || prev.isSpring || !sameOpponent(prev, g) || !!prev.isHome !== !!g.isHome;
}

/** Our best-known active player (the one people ask for), or null. */
function bestKnown(state, skip = null) {
  return (state.userTeam?.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p && ACTIVE.has(p.group) && !p.isInjured && p.id !== skip)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || String(a.id).localeCompare(String(b.id)))[0] || null;
}

/** The words of the party's remembered moment, for a version that recalls it ({party_moment}; MessageParts `when.recall`). */
const momentOf = (state, party, atMs) => { const m = standingOf(state, party, atMs)?.moment; return m ? { party_moment: m } : {}; };

/** "the March 16 game against the Hartford Mariners" (r345: by its date). */
const gameWords = (state, g) => `the ${_dateOf(state, g.gameTime)} game against the ${g.opponent || 'visitors'}`;

// ── Promotion nights ─────────────────────────────────────────────────────────

const THEMES = [
  'a throwback night: the staff in old uniforms, the scoreboard and the music from the club\'s early years',
  'a heritage night: local food on the concourse and a band on the plaza before the game',
  'a dog-friendly night: fans bring their dogs to the outfield seats, with a parade on the warning track before the game',
  'a first-responders night: tickets for the city\'s firefighters, nurses and police, and a ceremony before the game',
];

/** What the promotion is, in words, by kind. */
function promoWhat(state, kind, player, capacity, r) {
  const first = Math.max(5, Math.round(capacity * 0.4 / 1000)) * 1000;
  if (kind === 'bobblehead') return `a ${player.name} bobblehead for the first ${first.toLocaleString('en-US')} fans`;
  if (kind === 'fireworks') return 'a fireworks show after the game';
  if (kind === 'kids') return `a youth glove for the first ${Math.round(first / 2).toLocaleString('en-US')} kids through the gates`;
  return THEMES[Math.floor(r * THEMES.length)];
}

/** A promotion night pitched, 10–20 days before a home date (a weekend first). */
export function promoCandidate(state, context, atMs, log) {
  const g = context?.nextGame, P = AROUND.promo;
  if (!inSeason(state, g) || !gapOk(log.done.promo, atMs, pacedGap(state, P.gapDays))) return null;
  const fin = state.userTeam?.finances;
  if (!fin?.market?.capacity) return null;
  const nights = fin.promoNights || {};
  const homes = (state.schedule || []).filter(x => x && x.isHome && !x.isSpring && !x.isPlayoff && !x._committed && !x.cancelled
    && Number.isFinite(x.gameTime) && !nights[x.gameTime]
    && daysApart(atMs, x.gameTime) >= P.leadDays[0] && daysApart(atMs, x.gameTime) <= P.leadDays[1]);
  if (!homes.length) return null;
  const weekend = homes.filter(x => [0, 5, 6].includes(ballDate(state, x.gameTime).getDay()));
  const night = (weekend.length ? weekend : homes)[0];
  const key = `promo:${night.gameTime}`;
  if (log.done[key] != null) return null;
  const player = bestKnown(state);
  const kinds = Object.entries(P.kinds).filter(([k, v]) => (k !== 'bobblehead' || player) && (!v.night || new Date(night.gameTime).getHours() >= 18)).map(([k]) => k);
  const kind = kinds[Math.floor(roll(state, key, 'kind') * kinds.length)];
  const K = P.kinds[kind];
  const costK = costIn(state, K.costK, key);
  const days = daysApart(atMs, night.gameTime);
  const more = Math.max(500, Math.round(fin.market.capacity * K.fill / 500) * 500);
  return { id: 'ag_promo_night', kind: 'promo', key, also: ['promo'], rank: 3.2, preset: null,
    facts: { values: {
      promo_game: gameWords(state, night), promo_game_cap: capFirst(gameWords(state, night)), promo_days: word(days), promo_what: promoWhat(state, kind, player, fin.market.capacity, roll(state, key, 'theme')),
      promo_player: player?.name || '', promo_more: more.toLocaleString('en-US'), promo_cost: kFmt(costK),
    }, amountsK: { promo_cost: costK } },
    extra: { _promoGameTime: night.gameTime, _promoKind: kind, _promoPlayerId: kind === 'bobblehead' ? player.id : null, _promoFill: K.fill, _promoCostK: costK } };
}

/** A promotion night's own steps: the order a few days before; the leftovers after. */
export function promoStepCandidate(state, context, atMs, log) {
  const P = AROUND.promo, fin = state.userTeam?.finances;
  const nights = Object.entries(fin?.promoNights || {}).map(([t, n]) => ({ t: Number(t), ...n })).sort((a, b) => a.t - b.t);
  const sched = state.schedule || [];
  for (const n of nights) {
    const g = sched.find(x => x && x.isHome && x.gameTime === n.t);
    if (!g || g.cancelled) continue;
    const what = promoWhat(state, n.kind, { name: n.playerName || 'one of ours' }, fin.market?.capacity || 30000, roll(state, `promo:${n.t}`, 'theme'));
    const values = { promo_game: gameWords(state, g), promo_game_cap: capFirst(gameWords(state, g)), promo_what: what, promo_player: n.playerName || '' };
    // the order, a few days before the night
    const days = daysApart(atMs, n.t);
    if (!g._committed && days >= P.orderDays[0] && days <= P.orderDays[1] && log.done[`promoOrder:${n.t}`] == null) {
      const p = n.playerId ? state.players?.[n.playerId] : null;
      const gone = n.kind === 'bobblehead' && !(p && (state.userTeam?.rosterIds || []).includes(p.id));
      const key = `promoOrder:${n.t}`;
      const k = gone ? costIn(state, P.swapK, key) : Math.max(5, Math.round((n.costK || 10) * P.moreShare / 5) * 5);
      const more = Math.max(500, Math.round((fin.market?.capacity || 30000) * P.moreFill / 500) * 500);
      return { id: 'ag_promo_order', kind: 'promoStep', key, rank: 0.8, preset: null, angle: gone ? 'gone' : null,
        facts: { values: { ...values, promo_days: word(days), order_cost: kFmt(k), order_more: more.toLocaleString('en-US') }, amountsK: { order_cost: k } },
        extra: { _promoGameTime: n.t } };
    }
    // the stock left over, the day after the night
    if (g._committed && Number.isFinite(g.endedAt) && atMs - g.endedAt < 2 * DAY && n.kind !== 'fireworks' && n.kind !== 'theme'
        && log.done[`promoLeft:${n.t}`] == null) {
      const key = `promoLeft:${n.t}`;
      const k = Math.max(5, Math.round((n.costK || 10) * P.leftShare / 5) * 5);
      const charity = partyName(state, 'charity') || 'the charity';
      return { id: 'ag_promo_left', kind: 'promoStep', key, rank: 3.5, preset: null, party: 'charity',
        facts: { values: { ...values, left_amt: kFmt(k), party_name: charity, party_name_cap: cap(charity),
          left_what: n.kind === 'bobblehead' ? 'bobbleheads' : n.kind === 'kids' ? 'youth gloves' : 'giveaways' }, amountsK: { left_amt: k } },
        extra: { _promoGameTime: n.t } };
    }
  }
  return null;
}

// ── The local press in a road city ───────────────────────────────────────────

const OUTLETS = ['the {city} paper', 'the sports-radio station in {city}', 'a {city} TV station', 'the morning show in {city}'];

/** A road series' opener: the city's press wants a player of ours, or the GM. */
export function roadMediaCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.roadMedia;
  if (!inSeason(state, g) || g.isHome || !seriesOpener(state, g)) return null;
  const key = `roadMedia:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.roadMedia, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, g.opponentId);
  if (!club) return null;
  const city = cityOf(club, g);
  const outlet = OUTLETS[Math.floor(roll(state, key, 'outlet') * OUTLETS.length)].replace('{city}', city);
  const home = hometownPlayer(state, g.opponentId);
  const gm = !home && roll(state, key, 'gm') < V.gmShare;
  const p = home || (gm ? null : bestKnown(state));
  if (!gm && !p) return null;
  return { id: 'ag_road_media', kind: 'roadMedia', key, also: ['roadMedia'], rank: 2.2, preset: null,
    angle: home ? 'home' : gm ? 'gm' : null,
    facts: { values: { media_city: city, media_outlet_local: outlet, media_outlet_cap: cap(outlet), media_player: p?.name || '', media_opp: `the ${club.name}` }, amountsK: {} },
    extra: p ? { _aroundPlayerId: p.id } : {} };
}

// ── Charity visits ───────────────────────────────────────────────────────────

const HOME_PARTIES = ['charity', 'youth_league'];

/** A charity visit: at home for one of the city's (on the off day when there is one), on the road the city's hospital. */
export function charityCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.charity;
  if (!g || g.isPlayoff || !gapOk(log.done.charity, atMs, pacedGap(state, V.gapDays))) return null;
  const key = `charity:${g.gameTime}`;
  if (log.done[key] != null) return null;
  if (!g.isHome) {
    if (g.isSpring || state.phase === PHASE.SPRING_TRAINING) return null;
    const cityKey = `charity:road:${g.opponentId}`;   // (once a season in each road city: the hospital asks once)
    if (log.done[cityKey] != null) return null;
    const city = cityOf(clubOf(state, g.opponentId), g);
    return { id: 'ag_charity_visit', kind: 'charity', key, also: ['charity', cityKey], rank: 3.1, preset: null, angle: 'road',
      facts: { values: { road_city: city }, amountsK: {} } };
  }
  const party = HOME_PARTIES[Math.floor(roll(state, key, 'party') * HOME_PARTIES.length)];
  const name = partyName(state, party) || 'a local charity';
  const costK = costIn(state, V.costK, key);
  return { id: 'ag_charity_visit', kind: 'charity', key, also: ['charity'], rank: 3.1, preset: null, party,
    angle: party === 'youth_league' ? 'youth' : null,
    facts: { values: { party_name: name, party_name_cap: cap(name), charity_cost: kFmt(costK), ...momentOf(state, party, atMs) }, amountsK: { charity_cost: costK } } };
}

// ── Sponsor hospitality ──────────────────────────────────────────────────────

const SPONSORS = ['presenting_sponsor', 'bank', 'brewery', 'restaurants', 'apparel', 'beverage'];

/** A sponsor wants a player (and, on the road, the GM) for its clients. */
export function sponsorHostCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.sponsorHost;
  if (!g || g.isPlayoff || !gapOk(log.done.sponsorHost, atMs, pacedGap(state, V.gapDays))) return null;
  const key = `sponsorHost:${g.gameTime}`;
  if (log.done[key] != null) return null;
  // r384 §122.285 a spring game away is a day trip, not a series in a city: no suite and no client dinner (it read as
  // the home suite before, the user's report Dec 13)
  if (!g.isHome && g.isSpring) return null;
  const road = !g.isHome;
  const party = SPONSORS[Math.floor(roll(state, key, 'party') * SPONSORS.length)];
  const name = partyName(state, party);
  const p = bestKnown(state);
  if (!name || !p) return null;
  const payK = costIn(state, V.payK, key);
  const club = clubOf(state, g.opponentId);
  return { id: 'ag_sponsor_host', kind: 'sponsorHost', key, also: ['sponsorHost'], rank: 3.3, preset: null, party,
    angle: road ? 'road' : null,
    facts: { values: { party_name: name, party_name_cap: cap(name), host_player: p.name, host_amt: kFmt(payK),
      host_game: gameWords(state, g), road_city: road ? cityOf(club, g) : '', ...momentOf(state, party, atMs) }, amountsK: { host_amt: payK } },
    extra: { _aroundPlayerId: p.id } };
}

// ── r327 §122.227 road days' own sets (the user's choice): getaway day, the family trip, the players' guests, the hosts ──

/** The game after `g` on our schedule (regular season), or null. */
const after = (state, g) => { const s = state.schedule || []; const n = s[s.indexOf(g) + 1]; return n && !n.isSpring && !n.isPlayoff ? n : null; };

/**
 * Getaway day: the next game is a series' last, and the one after is tomorrow in another city. The Travel office asks:
 * the usual flight after the game, or a hotel night and a morning flight (the `day` angle: a day game next).
 */
export function getawayCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.getaway;
  if (!inSeason(state, g)) return null;
  const n = after(state, g);
  if (!n || (sameOpponent(n, g) && !!n.isHome === !!g.isHome)) return null;   // (the series goes on)
  if (g.isHome && n.isHome) return null;                                        // (no trip: home to home)
  if (daysApart(g.gameTime, n.gameTime) !== 1) return null;                     // (an off day between: no rush)
  const key = `getaway:${g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.getaway, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, n.opponentId);
  const dest = cityOf(club, n);
  const day = ballDate(state, n.gameTime).getHours() < V.dayHour;
  const costK = costIn(state, V.costK, key);
  return { id: 'ag_getaway', kind: 'getaway', key, also: ['getaway'], rank: 2.8, preset: null, angle: day ? 'day' : null,
    facts: { values: { getaway_leg: n.isHome ? 'home' : `to ${dest}`, getaway_city: n.isHome ? 'home' : dest, getaway_cost: kFmt(costK), getaway_next: gameWords(state, n), getaway_next_cap: capFirst(gameWords(state, n)) },
             amountsK: { getaway_cost: costK } } };
}

/** The road trip that starts within `lead` days: its games in a row away from home, or null. */
function roadTripAhead(state, atMs, [lo, hi]) {
  const s = (state.schedule || []).filter(x => x && !x.isSpring && !x.isPlayoff && !x._committed && !x.cancelled);
  for (let i = 0; i < s.length; i++) {
    const d = daysApart(atMs, s[i].gameTime);
    if (d > hi) break;
    if (d < lo || s[i].isHome || (i > 0 && !s[i - 1].isHome)) continue;   // (a trip's first game)
    let j = i; while (j < s.length && !s[j].isHome) j++;
    return { first: s[i], games: j - i, cities: [...new Set(s.slice(i, j).map(x => x.opponentId))] };
  }
  return null;
}

/** The family road trip: once a season, before a long road trip, the players ask to bring their families. */
export function familyTripCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.familyTrip;
  if (!inSeason(state, g)) return null;
  const season = state.seasonNum || 1, key = `familyTrip:${season}`;
  if (log.done[key] != null) return null;
  const played = (state.schedule || []).filter(x => !x.isSpring && !x.isPlayoff && x._committed).length;
  if (played < V.minPlayed) return null;
  const trip = roadTripAhead(state, atMs, V.leadDays);
  if (!trip || trip.games < V.minGames) return null;
  const costK = Math.min(V.maxK, trip.games * V.perGameK);
  const cities = trip.cities.map(id => cityOf(clubOf(state, id), null)).filter(Boolean);
  return { id: 'ag_family_trip', kind: 'familyTrip', key, also: ['familyTrip'], rank: 3.4, preset: null,
    facts: { values: { trip_games: word(trip.games), trip_cities: cities.length > 1 ? `${cities.slice(0, -1).join(', ')} and ${cities.at(-1)}` : cities[0] || 'the road',
                       trip_when: gameWords(state, trip.first), family_cost: kFmt(costK) }, amountsK: { family_cost: costK } } };
}

/** The players' guests: a road series with a weekend game, more requests than the visitors' allotment. */
export function roadTicketsCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.roadTickets;
  if (!inSeason(state, g) || g.isHome || !seriesOpener(state, g)) return null;
  const sched = state.schedule || [], i = sched.indexOf(g);
  let j = i; while (j < sched.length && sched[j] && sameOpponent(sched[j], g) && !sched[j].isHome) j++;
  const weekend = sched.slice(i, j).find(x => [0, 6].includes(ballDate(state, x.gameTime).getDay()));
  if (!weekend || hometownPlayer(state, g.opponentId)) return null;   // (a hometown player's family: rd3's)
  const key = `roadTickets:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.roadTickets, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const costK = costIn(state, V.costK, key);
  const asks = 30 + Math.floor(roll(state, key, 'asks') * 30);
  return { id: 'ag_road_tickets', kind: 'roadTickets', key, also: ['roadTickets'], rank: 3.0, preset: null,
    facts: { values: { road_city: cityOf(clubOf(state, g.opponentId), g), tickets_game: gameWords(state, weekend), tickets_asks: String(asks),
                       tickets_cost: kFmt(costK) }, amountsK: { tickets_cost: costK } } };
}

/** The home club asks a favor: a road series' opener (the reverse of the visitors' favor at our park). */
export function hostsCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.hosts;
  if (!inSeason(state, g) || g.isHome || !seriesOpener(state, g)) return null;
  const key = `hosts:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.hosts, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, g.opponentId);
  if (!club) return null;
  const angle = ['auction', 'schools', null][Math.floor(roll(state, key, 'what') * 3)];
  return { id: 'ag_hosts_favor', kind: 'hosts', key, also: ['hosts'], rank: 2.6, preset: null, angle,
    facts: { values: { host_club: `the ${club.name}`, host_club_cap: `The ${club.name}`, road_city: cityOf(club, g) }, amountsK: {} },
    extra: { _aroundClubId: club.id } };
}

// ── r328 §122.228 each department in the other half of the schedule (the user's ask: don't lose them, add them) ──

/** Our next home game after `atMs` (regular season), or null. */
const nextHome = (state, atMs) => (state.schedule || []).find(x => x && x.isHome && !x._committed && !x.cancelled && !x.isSpring && !x.isPlayoff && x.gameTime > atMs) || null;

/**
 * The groundskeeper while we're on the road (once a road trip, `minDays`+ before we're home): someone wants the empty
 * park (a college or high-school tournament: their rent, and the first home game's infield plays soft, as the off day's
 * rental; the `rental` way), or a new logo painted behind the plate for the homestand (the crowd likes it; `logo`).
 */
export function gkAwayCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.gkAway;
  if (!inSeason(state, g) || g.isHome) return null;
  const nh = nextHome(state, atMs);
  if (!nh || daysApart(atMs, nh.gameTime) < V.minDays) return null;
  const key = `gkAway:${nh.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.gkAway, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const rental = roll(state, key, 'what') < V.rentalShare;
  const home = gameWords(state, nh);
  if (rental) {
    const rentK = costIn(state, V.rentK, key, 'rent');
    const who = ['the state high-school tournament', 'a college conference tournament', 'an amateur league\'s championship'][Math.floor(roll(state, key, 'who') * 3)];
    return { id: 'ag_gk_rental', kind: 'gkAway', key, also: ['gkAway'], rank: 3.1, preset: null,
      facts: { values: { gk_who: who, gk_who_cap: cap(who), gk_rent: kFmt(rentK), gk_home: home }, amountsK: { gk_rent: rentK } } };
  }
  const costK = costIn(state, V.logoK, key, 'logo');
  return { id: 'ag_gk_logo', kind: 'gkAway', key, also: ['gkAway'], rank: 3.1, preset: null,
    facts: { values: { gk_cost: kFmt(costK), gk_home: home }, amountsK: { gk_cost: costK } } };
}

/**
 * The Travel Coordinator during a homestand (a home series' opener, a road trip within `leadDays`): the radio crew asks
 * to fly on our charter for the next trip (a bigger plane; the broadcast is better for it), or, the `gear` way, the
 * equipment truck can't make the jump in time (a cargo flight, or the players pack light). r357 §122.258 those when the
 * trip's first leg is a flight; by bus (the `bus` way), the radio crew asks for a second coach.
 */
export function tcHomeCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.tcHome;
  if (!inSeason(state, g) || !g.isHome || !seriesOpener(state, g)) return null;
  const sched = state.schedule || [];
  const road = sched.find(x => x && !x.isHome && !x._committed && !x.cancelled && !x.isSpring && !x.isPlayoff && x.gameTime > g.gameTime);
  if (!road || daysApart(atMs, road.gameTime) > V.leadDays || daysApart(atMs, road.gameTime) < 2) return null;
  const key = `tcHome:${road.seriesId || road.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.tcHome, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, road.opponentId);
  const costK = costIn(state, V.costK, key);
  // r357 §122.258 the trip's first leg: a flight (the long ones): the booth on our charter, or the truck can't make it;
  // by bus (most): a second coach for the booth (the truck makes the drive)
  const by = legBy(kmBetween(state, 'user', venueId(road)));
  const angle = by === 'bus' ? 'bus' : roll(state, key, 'why') < 0.5 ? 'gear' : null;
  return { id: 'ag_tc_trip', kind: 'tcHome', key, also: ['tcHome'], rank: 3.2, preset: null, angle,
    facts: { values: { tc_city: cityOf(club, road), tc_cost: kFmt(costK), tc_when: _dateOf(state, road.gameTime) }, amountsK: { tc_cost: costK } } };
}
