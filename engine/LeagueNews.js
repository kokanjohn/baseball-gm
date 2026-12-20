/**
 * engine/LeagueNews.js — r427 §122.325 Scouting's word of the roster moves around the league (the user's choices,
 * Dec 20), read from what really happened: every player's moves (`p.moves`, PlayerLog) and the IL.
 *
 *   newsSettings(state)                       → { on, kinds: { moves, trades, injuries, retire }, who: 'all'|'notable' }
 *   importanceOf(state)                       → (p) => bool: would start for us, or one of the league's best at the role
 *   leagueEvents(state, fromMs, toMs, hurt)   → { events, hurt }   (`hurt` is who was on the IL at the last look)
 *
 * An event: { group: 'moves'|'trades'|'injuries'|'retire', type, ids, teamId, fromId, toId, how, days, at, per? }
 * r428 §122.326 grouped by club: within one look, a club's signings are one event, its claims one, its waivers one,
 * its releases (and cleared waivers) one, its IL stays one, its returns one, its players leaving for another league
 * one; `per[id]` keeps each player's own fields (years, days, how, from). One move stays a single event.
 *   type: available (how: waivers | cleared | released) · signed · claimed · abroad · traded (sides) · hurt · back ·
 *         retired · contracts (ended) · resigned
 * A club's retirements, ended contracts and re-signings arrive as one event (the winter has dozens at once), and a
 * trade as one. Moves that involve our club aren't news (we know them).
 *
 * Setting: settings.leagueNews = { on?, kinds?: { [kind]: false }, who? }. `on` unset follows the mode (Hardcore: on).
 * Pure: takes the state; no StateManager.
 */
import { MESSAGE_MODES, PLAYER_GROUP, LEAGUE_NEWS } from '../data/constants.js';

export const NEWS_KINDS = LEAGUE_NEWS.kinds;

/** The league news setting as it stands: on (its own, else Hardcore's default), the kinds on, and whom. */
export function newsSettings(state) {
  const s = state?.settings?.leagueNews || {};
  const kinds = {};
  for (const k of NEWS_KINDS) kinds[k] = s.kinds?.[k] !== false;
  return { on: typeof s.on === 'boolean' ? s.on : state?.settings?.messageMode === MESSAGE_MODES.HARDCORE, kinds, who: s.who === 'notable' ? 'notable' : 'all' };
}

const grp = (p) => p?.pos === 'SP' ? 'SP' : p?.pos === 'RP' ? 'RP' : 'H';

/** Important: a player who'd start for us (better than our Nth at the role), or one of the league's best at it. */
export function importanceOf(state) {
  const mine = (state.userTeam?.rosterIds || []).map(id => state.players?.[id]).filter(Boolean);
  const all = Object.values(state.players || {}).filter(p => p && p.group !== PLAYER_GROUP.RETIRED && p.teamId !== 'user');
  const cut = {}, top = {};
  for (const g of ['H', 'SP', 'RP']) {
    const ours = mine.filter(p => grp(p) === g).map(p => p.ovr || 0).sort((a, b) => b - a);
    cut[g] = ours[LEAGUE_NEWS.ourCut[g] - 1] ?? 0;
    const lg = all.filter(p => grp(p) === g).map(p => p.ovr || 0).sort((a, b) => b - a);
    top[g] = lg[LEAGUE_NEWS.top[g] - 1] ?? Infinity;
  }
  return (p) => { const g = grp(p), o = p?.ovr || 0; return !!p && (o > cut[g] || o >= top[g]); };
}

const GROUP = { available: 'moves', signed: 'moves', claimed: 'moves', abroad: 'moves', traded: 'trades', hurt: 'injuries', back: 'injuries', retired: 'retire', contracts: 'retire', resigned: 'retire' };

/** The club a move is about, for the kinds grouped by club (a trade, retirements, contracts already group). */
const CLUB_OF = { signed: e => e.toId, claimed: e => e.toId, available: e => e.fromId, abroad: e => e.fromId, hurt: e => e.teamId, back: e => e.teamId };

/** Is this player on a club's IL (not a day-to-day knock)? */
const onIL = (p) => !!p?.isInjured && p.injury?.status === 'il' && !!p.teamId && p.teamId !== 'user' && p.group !== PLAYER_GROUP.RETIRED && p.group !== PLAYER_GROUP.FREE_AGENT;

/**
 * What happened in (fromMs, toMs]: the moves, and who went on or came off the IL since the last look.
 * @param {Object} hurt  { [playerId]: 1 } who was on the IL at the last look
 */
export function leagueEvents(state, fromMs, toMs, hurt = {}) {
  const events = [], trades = new Map(), clubs = new Map();
  const grouped = (map, key, ev, id, extra = null) => {
    const g = map.get(key) || { ...ev, ids: [], ...(extra ? { sides: {} } : {}) };
    g.ids.push(id); g.at = Math.max(g.at, ev.at);
    if (extra) (g.sides[extra] ||= []).push(id);
    map.set(key, g);
  };
  const ids = Object.keys(state.players || {}).sort();   // (a fixed order, whatever the object's)
  for (const id of ids) {
    const p = state.players[id];
    for (const m of p?.moves || []) {
      if (!(m.at > fromMs && m.at <= toMs) || m.to === 'user' || m.from === 'user') continue;
      const at = m.at;
      switch (m.kind) {
        case 'waived':     events.push({ type: 'available', how: 'waivers', ids: [id], fromId: m.from, at }); break;
        case 'cleared':    events.push({ type: 'available', how: 'cleared', ids: [id], fromId: m.from, at }); break;
        case 'released':   events.push({ type: 'available', how: 'released', ids: [id], fromId: m.from, at }); break;
        case 'signed':     events.push({ type: 'signed', ids: [id], toId: m.to, years: m.years || 0, at }); break;
        case 'claimed':    events.push({ type: 'claimed', ids: [id], toId: m.to, fromId: m.from, at }); break;
        case 'abroad':     events.push({ type: 'abroad', ids: [id], fromId: m.from, at }); break;
        case 'traded':     grouped(trades, [m.to, m.from].sort().join('/'), { type: 'traded', teamId: m.to, fromId: m.from, at }, id, m.to); break;
        case 'retired':    grouped(clubs, `retired:${m.from}`, { type: 'retired', teamId: m.from, at }, id); break;
        case 'free_agent': grouped(clubs, `contracts:${m.from}`, { type: 'contracts', teamId: m.from, at }, id); break;
        case 'resigned':   grouped(clubs, `resigned:${m.to}`, { type: 'resigned', teamId: m.to, at }, id); break;
        default: break;
      }
    }
  }
  for (const g of trades.values()) { const [a, b] = Object.keys(g.sides); events.push({ ...g, teamId: a, fromId: b || g.fromId }); }
  events.push(...clubs.values());

  const now = {};
  for (const id of ids) {
    const p = state.players[id];
    if (onIL(p)) {
      now[id] = 1;
      if (!hurt[id]) events.push({ type: 'hurt', ids: [id], teamId: p.teamId, days: p.injury?.days || 0, at: toMs });
    } else if (hurt[id] && p && p.group !== PLAYER_GROUP.RETIRED) {
      if (!p.isInjured && p.teamId && p.teamId !== 'user' && p.group !== PLAYER_GROUP.FREE_AGENT) events.push({ type: 'back', ids: [id], teamId: p.teamId, at: toMs });
      else if (p.isInjured && p.teamId !== 'user') now[id] = 1;   // (still hurt, off the IL's list for now: day to day)
    }
  }
  const out = [], buckets = new Map();
  for (const e of events) {
    const club = CLUB_OF[e.type]?.(e);
    if (!club) { out.push(e); continue; }
    const key = e.type === 'available' ? `available:${e.how === 'waivers' ? 'w' : 'm'}:${club}` : `${e.type}:${club}`;
    const item = { how: e.how, days: e.days, years: e.years, fromId: e.fromId };
    const b = buckets.get(key);
    if (!b) { const g = { ...e, ids: [...e.ids], per: { [e.ids[0]]: item } }; buckets.set(key, g); out.push(g); }
    else { if (!b.ids.includes(e.ids[0])) b.ids.push(e.ids[0]); b.per[e.ids[0]] = item; b.at = Math.max(b.at, e.at); }
  }
  for (const e of out) e.group = GROUP[e.type];
  out.sort((a, b) => a.at - b.at || String(a.ids[0]).localeCompare(String(b.ids[0])));
  return { events: out, hurt: now };
}
