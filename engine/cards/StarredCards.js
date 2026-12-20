/**
 * engine/cards/StarredCards.js — r375 §122.276 Scouting's news of our starred players, and the rare feats around the
 * league (the user's choices, Dec 11). Each its own message, from what really happened (engine/StarredNews.js).
 *
 * A clock event at each of STARRED.sweepHours (:30) looks at what changed since the last look:
 *   - a starred player's status: available (waivers or free agency: claim or sign, or pass), gone to a club (signed or
 *     claimed: they stay starred), hurt (on the IL, about how long; the price may come down at a club out of the race);
 *   - the games that ended: a rare feat (a perfect game, a no-hitter, the cycle, three home runs, 15 strikeouts) — a
 *     starred player's, ours, against us, or another club's player; a starred player's big game (against us too);
 *   - at STARRED.statHour, once a day in the season: a starred player's streak or slump, a milestone, a top-three
 *     place among the league's leaders, a hot or cold 15 days.
 *
 * Who hears: starred news in every mode (the GM starred them: _starNews, important); a feat of ours and a no-hitter
 * against us in every mode (PR); another club's player's feat in Fantasy, Full GM and Hardcore (not Essentials).
 * How many: the stat notes at most STARRED.perDay a day and one a player in STARRED.gapDays; availability, a move, an
 * injury and the feats always come (another club's feats, STARRED.leagueFeatsPerDay a day).
 * The answers on a stat note vary (never the same set twice running for a player): ask their club about a trade (Scouting
 * works the phones: an offer to make, adjust or pass), a closer look by a scout (money; the player goes on the list the
 * trade desk works from), or keep watching (or take the player off the list).
 */
import * as StateManager from '../../store/StateManager.js';
import { STARRED, PHASE, PLAYER_GROUP } from '../../data/constants.js';
import { starredIds, canAddStar } from '../Starred.js';
import * as SN from '../StarredNews.js';
import { composeText } from '../MessageParts.js';
import { _rosterCard, _deliverAt } from './Delivery.js';
import { _addDropChoices } from './PlayerCards.js';
import { termsFor, claimBlocker } from '../FreeAgency.js';
import { formatK } from '../CardTokens.js';
import { dice, diceSeed } from '../Dice.js';
import { importantOnly } from '../MessageTiers.js';
import { movable } from '../LeagueTrades.js';

const DAY = 86_400_000, H = 3_600_000;
const SEASON = new Set([PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK]);
const GAMES = new Set([...SEASON, PHASE.PLAYOFFS]);
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const w = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;

/** The next sweep due by `atMs` (one of STARRED.sweepHours, at :30, after the last look), or null. */
export function nextStarredSweep(state, atMs) {
  if (!state?.userTeam || state.phase === PHASE.SETUP) return null;
  const last = state.starNews?.at ?? atMs - 6 * H;
  const d = new Date(last);
  for (let day = 0; day < 400; day++) for (const h of STARRED.sweepHours) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, 30).getTime();
    if (t > last) return t <= atMs ? t : null;
  }
  return null;
}

export const clubName = (st, id) => id === 'user' ? (st.userTeam?.name || 'us') : ((st.leagueTeams || []).find(t => t.id === id)?.name || 'their club');
export const clubOf = (st, id) => (st.leagueTeams || []).find(t => t.id === id) || null;
const sender = (st) => { const d = st.userTeam?.coachingStaff?.scoutingDirector; return d && !d.vacant ? `${d.name}, Scouting Director` : 'Scouting'; };

/** The player's season so far, in a few numbers. */
export function seasonLine(p) {
  const s = p?.stats || {};
  if (isP(p)) {
    if (!(s.ip > 0)) return null;
    const era = (s.er / s.ip * 9).toFixed(2);
    return p.pos === 'RP' ? `${era} ERA${s.sv ? `, ${s.sv} saves` : ''} in ${Math.round(s.ip)} innings` : `${s.w || 0}–${s.l || 0}, ${era} ERA, ${s.k || 0} strikeouts`;
  }
  if (!(s.ab > 0)) return null;
  return `.${String(Math.round(s.h / s.ab * 1000)).padStart(3, '0')}, ${s.hr || 0} home runs, ${s.rbi || 0} RBI`;
}

/** A club well out of the race (its record), for the price that may come down. */
export const outOfRace = (t) => t && (t.wins || 0) + (t.losses || 0) >= 30 && (t.wins || 0) / ((t.wins || 0) + (t.losses || 0)) < 0.44;

// ── the answers on a stat note (they rotate) ─────────────────────────────────

function answerSets(st, p) {
  const sets = [];
  if (p.teamId && p.teamId !== 'user' && movable(p, Date.now(), st) && st.phase !== PHASE.PLAYOFFS) {
    sets.push({ k: 'trade', why: 'deal', close: [`We can ask ${clubName(st, p.teamId)} what it would take.`, `Say the word and we'll call ${clubName(st, p.teamId)} about a deal.`, `We could work the phones with ${clubName(st, p.teamId)}.`],
      yes: [`Ask About a Trade`, `Call ${clubName(st, p.teamId)}`, `See What It Would Take`], no: ['Keep Watching', 'Just Watching for Now', 'Not Yet'], onYes: 'lt_ask_player', onNo: null });
  }
  sets.push({ k: 'look', why: 'money', close: [`A scout could take a closer look in person (${formatK(STARRED.closerLookK)}).`, `We could send a scout for a closer look (${formatK(STARRED.closerLookK)}).`, `For ${formatK(STARRED.closerLookK)}, a scout can see ${p.name} in person.`],
    yes: [`Send a Scout (${formatK(STARRED.closerLookK)})`, `Take a Closer Look (${formatK(STARRED.closerLookK)})`, `See ${p.name} in Person (${formatK(STARRED.closerLookK)})`], no: ['Keep Watching', 'Not Needed', 'Not Now'], onYes: 'scout_stay', onNo: null, cost: STARRED.closerLookK });
  sets.push({ k: 'list', why: 'roster', close: [`${p.name} stays on our list unless you'd rather we stop.`, `We'll keep following ${p.name}, unless you say otherwise.`, `We'll keep ${p.name} on the list.`],
    yes: ['Keep Watching', `Keep ${p.name} Starred`, 'Stay On It'], no: [`Take ${p.name} Off the List`, 'Stop Following', 'Unstar'], onYes: null, onNo: 'star_off' });
  return sets;
}

function pickSet(st, p, r, only = null) {
  const sets = answerSets(st, p).filter(x => !only || only.includes(x.k));
  const last = st.starNews?.sets?.[p.id];
  const fresh = sets.filter(x => x.k !== last);
  const from = fresh.length ? fresh : sets;
  return from[Math.floor(r() * from.length) % from.length];
}

// ── building a message ─────────────────────────────────────────────────────────

function build(st, at, { id, key, p, parts, subject, preview, set, fields = {}, from = 'dept:scouting', who = null, tier = 'important' }) {
  const words = composeText(st, at, { id, from, parts: { ...parts, ...(set ? { close: set.close } : {}) }, subject, preview,
    body: Object.keys(parts).map(k => `{@${k}}`).join(' ') + (set ? ' {@close}' : '') });
  if (!words) return null;
  const r = dice(diceSeed(st), 'star-labels', key);
  const one = (xs) => Array.isArray(xs) ? xs[Math.floor(r() * xs.length) % xs.length] : xs;
  return _rosterCard(st, {
    cardId: id, tag: 'SCOUTING', sender: who || sender(st), avatar: '⭐', type: 'normal',
    _rosterKey: `star:${key}`, _targetPlayerId: p?.id || null, _playerIds: p ? [p.id] : [], _aroundPlayerId: p?.id || null,
    _starNews: true, _tier: tier, expiresAtMs: at + 2 * DAY,
    ...words,
    ...(set ? {
      yesLabel: one(set.yes), noLabel: one(set.no), autoResolve: 'roster', _gmReason: set.why, _starSet: set.k,
      _raw: { onYes: set.onYes, onNo: set.onNo, onAuto: null }, ...(set.cost ? { _budgetCost: set.cost } : {}),
    } : {}),
    ...fields,
  });
}

// ── the kinds ──────────────────────────────────────────────────────────────────

function availableCard(st, ev, at) {
  const p = st.players[ev.id];
  const line = seasonLine(p);
  const nums = line ? [`This season: ${line}.`, `The numbers so far: ${line}.`, `${line}, for the year.`] : [`There isn't much of a season to go on yet.`, `The sample this year is thin.`, `Not much this season to judge by.`];
  if (ev.how === 'waivers') {
    const from = clubName(st, p._waivedBy || p.teamId);
    const blocked = !!claimBlocker(st, p.id, null);
    return build(st, at, { id: 'star_available', key: `avail:${p.id}:w:${p.waiverStartTime || at}`, p,
      parts: { open: [`${from} put ${p.name} on waivers, one of our starred players.`, `${p.name} is on waivers: ${from} let them go.`, `One of our starred players, ${p.name}, just landed on waivers.`], nums,
               ask: blocked ? [`We don't have the room to claim ${p.name} as the roster stands.`, `As things stand we'd have no room to put in a claim.`, `We'd need a roster spot before we could claim ${p.name}.`]
                            : [`We can put in a claim, and the order decides who gets ${p.name}.`, `A claim is ours to make; the waiver order settles it.`, `We could claim ${p.name}; whoever's first in the order wins.`] },
      subject: [`${p.name} is on waivers`, `A starred player on waivers`, `${p.name}, waived`], preview: [`${p.name} is on waivers…`, `A chance at ${p.name}…`],
      fields: blocked ? { yesLabel: 'Understood', noLabel: null, autoResolve: 'skip', _gmReason: 'roster', _raw: {} }
                      : { yesLabel: `Claim ${p.name}`, noLabel: 'Pass', autoResolve: 'roster', _gmReason: 'roster', _raw: { onYes: 'claim_next', onNo: null, onAuto: null } } });
  }
  const t = termsFor(st, p);
  const ask = `${formatK(t.salary || 0)} a year${t.bonus ? ` and a ${formatK(t.bonus)} bonus` : ''}`;
  const card = build(st, at, { id: 'star_available', key: `avail:${p.id}:fa:${st.seasonNum || 1}:${at}`, p,
    parts: { open: [`${p.name} is a free agent, one of our starred players.`, `${p.name} just hit free agency.`, `One of the players we starred, ${p.name}, is on the market.`], nums,
             ask: [`The ask is ${ask}.`, `They're asking ${ask}.`, `It would take ${ask}.`] },
    subject: [`${p.name} is a free agent`, `A starred player on the market`, `${p.name} is available`], preview: [`${p.name} is a free agent…`, `A chance at ${p.name}…`],
    fields: { yesLabel: `Sign ${p.name} (${formatK(t.salary || 0)})`, noLabel: 'Pass', autoResolve: 'roster', _gmReason: 'roster', _raw: { onYes: 'watch_sign', onNo: null, onAuto: null } } });
  if (card) _addDropChoices(st, card);
  return card;
}

function goneCard(st, ev, at, r) {
  const p = st.players[ev.id], club = clubName(st, ev.teamId);
  const how = ev.how === 'claimed' ? 'claimed' : 'signed';
  const set = pickSet(st, p, r, ['list']);
  return build(st, at, { id: 'star_gone', key: `gone:${p.id}:${ev.teamId}:${at}`, p, set,
    parts: { open: how === 'claimed'
      ? [`${club} claimed ${p.name} off waivers.`, `${p.name} went to ${club} on a waiver claim.`, `${club} won the claim on ${p.name}.`]
      : [`${p.name} signed with ${club}.`, `${club} signed ${p.name}.`, `${p.name} is off the market: ${club} signed them.`] },
    subject: [`${p.name} went to ${club}`, `${p.name} found a club`, `${club} got ${p.name}`], preview: [`${p.name} went to ${club}…`] });
}

function hurtCard(st, ev, at, r) {
  const p = st.players[ev.id], club = clubName(st, ev.teamId), t = clubOf(st, ev.teamId);
  const days = ev.days || 0, len = days >= 45 ? 'a long stay' : days >= 20 ? `about ${Math.round(days / 7)} weeks` : `about ${days} days`;
  const set = pickSet(st, p, r, ['list']);
  const parts = { open: [`${p.name} is hurt: ${len} out for ${club}.`, `${club} lost ${p.name} to an injury, ${len}.`, `${p.name} went down for ${club}; it looks like ${len}.`] };
  if (outOfRace(t)) parts.price = [`With ${club} out of the race, the price could come down once ${p.name} is healthy.`, `${club} are going nowhere this year; a hurt player there can come cheaper later.`, `Out of the race and with ${p.name} hurt, ${club} may listen later.`];
  return build(st, at, { id: 'star_hurt', key: `hurt:${p.id}:${p.injury?.injuredAt || at}`, p, set, parts,
    subject: [`${p.name} is hurt`, `An injury for ${p.name}`, `${p.name} goes down`], preview: [`${p.name} is hurt…`, `${club} lost ${p.name}…`] });
}

const FEAT_WORDS = {
  perfect: (n, line) => line === 'alone' ? `threw a perfect game` : `combined on a perfect game`,
  noHitter: (n, line) => line === 'alone' ? `threw a no-hitter` : `combined on a no-hitter`,
  cycle: () => `hit for the cycle`,
  hr3: (n, line) => `hit ${line}`,
  k15: (n, line) => `struck out ${line.replace(' strikeouts', '')}`,
};

function featText(st, f) {
  const names = f.ids.map(id => st.players[id]?.name).filter(Boolean);
  const who = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' and ');
  return { who, did: FEAT_WORDS[f.feat](names.length, f.line), vs: clubName(st, f.vsId), by: clubName(st, f.teamId) };
}

function starFeatCard(st, f, p, at, r, ended) {
  const x = featText(st, f), set = pickSet(st, p, r);
  const vsUs = f.vsId === 'user';
  return build(st, at, { id: 'star_feat', key: `feat:${f.feat}:${f.ids.join('+')}:${ended}`, p, set,
    parts: { open: vsUs ? [`${p.name} ${x.did} against us last night.`, `Against us, of all clubs: ${p.name} ${x.did}.`, `${p.name} ${x.did} against us.`]
                        : [`${p.name} ${x.did} last night against ${x.vs}.`, `One of our starred players, ${p.name}, ${x.did}.`, `${p.name} ${x.did} for ${x.by}.`] },
    subject: [`${p.name} ${x.did}`, `A night to remember for ${p.name}`, `${p.name}, a rare one`], preview: [`${p.name} ${x.did}…`] });
}

function leagueFeatCard(st, f, at, ended) {
  const x = featText(st, f), p = st.players[f.ids[0]];
  const canStarIt = f.ids.length === 1 && canAddStar(st, p.id);
  return build(st, at, { id: 'star_league_feat', key: `feat:${f.feat}:${f.ids.join('+')}:${ended}`, p, tier: 'optional',
    parts: { open: [`Worth knowing: ${x.who} of ${x.by} ${x.did} last night against ${x.vs}.`, `Around the league: ${x.who} ${x.did} for ${x.by}.`, `${x.who} ${x.did} last night, ${x.by} against ${x.vs}.`],
             more: canStarIt ? [`We can add ${p.name} to our starred players.`, `Want ${p.name} on our list?`, `${p.name} could go on our starred list.`]
                             : [`Nothing for us to do, but it's a name to know.`, `It's one for the record books.`, `A name worth remembering.`] },
    subject: [`${x.who} ${x.did}`, `Around the league: ${x.who}`, `A rare night for ${x.by}`], preview: [`${x.who} ${x.did}…`],
    fields: canStarIt ? { yesLabel: `Star ${p.name}`, noLabel: 'Noted', autoResolve: 'roster', _gmReason: 'roster', _raw: { onYes: 'star_on', onNo: null, onAuto: null } }
                      : { yesLabel: 'Noted', noLabel: null, autoResolve: 'skip', _gmReason: 'roster', _raw: {} } });
}

function ourFeatCard(st, f, at, ended) {
  const x = featText(st, f), p = st.players[f.ids[0]];
  return build(st, at, { id: 'star_our_feat', key: `feat:${f.feat}:${f.ids.join('+')}:${ended}`, p, from: 'dept:media_relations', who: 'PR Dept.',
    parts: { open: [`${x.who} ${x.did} last night, and the phones haven't stopped.`, `The writers want to talk about ${x.who}: ${x.did} last night.`, `${x.who} ${x.did}. Everyone wants a word.`],
             ask: [`We could hold a press conference this afternoon with you and ${x.who}.`, `A short press conference with you and ${x.who} would give them the story.`, `We'd like you at the table with ${x.who} for the press this afternoon.`] },
    subject: [`${x.who} ${x.did}`, `After last night`, `The press wants ${x.who}`], preview: [`${x.who} ${x.did}…`],
    fields: { yesLabel: 'Hold the Press Conference', noLabel: 'Let the Manager Handle It', autoResolve: 'skip', _gmReason: 'press', tag: 'MARKETING', avatar: '🎙️',
              yesEffect: { atmo: 3, morale: 1 }, noEffect: {}, _raw: {} } });
}

function againstUsCard(st, f, at, ended) {
  const x = featText(st, f), p = st.players[f.ids[0]];
  return build(st, at, { id: 'star_vs_us_feat', key: `feat:${f.feat}:${f.ids.join('+')}:${ended}`, p, from: 'dept:media_relations', who: 'PR Dept.',
    parts: { open: [`${x.who} ${x.did} against us last night.`, `We were on the wrong end of it: ${x.who} ${x.did} against us.`, `${x.by}'s ${x.who} ${x.did} against us.`],
             ask: [`The writers want to hear from the front office, not just the manager.`, `The press is asking for you.`, `They want a word from you.`] },
    subject: [`${x.who} ${x.did} against us`, `On the wrong end of it`, `After last night`], preview: [`${x.who} ${x.did} against us…`],
    fields: { yesLabel: 'I\'ll Talk to Them', noLabel: 'The Manager Handles It', autoResolve: 'skip', _gmReason: 'press', tag: 'MARKETING', avatar: '🎙️',
              yesEffect: { morale: 1 }, noEffect: { manConf: 1 }, _raw: {} } });
}

function bigCard(st, p, line, vsId, at, r, ended) {
  const set = pickSet(st, p, r), vs = clubName(st, vsId);
  const vsUs = vsId === 'user';
  return build(st, at, { id: 'star_big', key: `big:${p.id}:${ended}`, p, set,
    parts: { open: vsUs ? [`${p.name} hurt us last night: ${line}.`, `Against us, ${p.name} went ${line}.`, `${p.name} had our number: ${line}.`]
                        : [`${p.name} had a big night against ${vs}: ${line}.`, `${line[0].toUpperCase()}${line.slice(1)} for ${p.name} last night.`, `A big game from ${p.name}: ${line}, against ${vs}.`] },
    subject: [`A big night for ${p.name}`, vsUs ? `${p.name} hurt us` : `${p.name} came through`, `${p.name}: ${line}`], preview: [`${p.name}: ${line}…`] });
}

function streakCard(st, p, kind, n, at, r) {
  const set = pickSet(st, p, r);
  const parts = kind === 'hit'
    ? { open: [`${p.name} has a hit in ${n} straight games.`, `${p.name}'s hitting streak is up to ${n} games.`, `${n} games in a row with a hit for ${p.name}.`] }
    : kind === 'slump'
      ? { open: [`${p.name} is hitless in the last ${n} at-bats.`, `${p.name} hasn't had a hit in ${n} at-bats.`, `A rough stretch: ${p.name} is 0 for ${n}.`],
          sample: [`It's a small sample; slumps like this end.`, `A stretch like this says less than it feels like.`, `Too few at-bats to read much into it.`] }
      : { open: [`${p.name} hasn't allowed an earned run in ${n} innings.`, `${n} straight scoreless innings for ${p.name}.`, `${p.name}'s scoreless run is up to ${n} innings.`] };
  return build(st, at, { id: 'star_streak', key: `streak:${p.id}:${kind}:${n}:${(st.starNews?.streakFrom?.[p.id]?.[kind]) || 0}`, p, set, parts,
    subject: [kind === 'slump' ? `${p.name} is in a slump` : `${p.name} is on a run`, `${p.name}: ${n} ${kind === 'hit' ? 'games' : kind === 'slump' ? 'at-bats' : 'innings'}`, `A streak for ${p.name}`].map(s => s),
    preview: [`${p.name}…`] });
}

const MS_WORDS = { hr: 'home runs', rbi: 'RBI', h: 'hits', sb: 'stolen bases', w: 'wins', k: 'strikeouts', sv: 'saves' };
function milestoneCard(st, p, m, at, r) {
  const set = pickSet(st, p, r), what = `${m.mark} ${MS_WORDS[m.stat]}`;
  return build(st, at, { id: 'star_milestone', key: `ms:${p.id}:${st.seasonNum || 1}:${m.stat}:${m.mark}`, p, set,
    parts: { open: [`${p.name} reached ${what} for the season.`, `That's ${what} this year for ${p.name}.`, `${p.name} is up to ${what}.`] },
    subject: [`${p.name}: ${what}`, `${what} for ${p.name}`, `A milestone for ${p.name}`], preview: [`${p.name} reached ${what}…`] });
}

const CAT_WORDS = { avg: 'batting average', hr: 'home runs', rbi: 'RBI', sb: 'stolen bases', era: 'ERA', w: 'wins', k: 'strikeouts', sv: 'saves' };
function leaderCard(st, p, cat, x, at, r) {
  const set = pickSet(st, p, r), place = x.rank === 1 ? 'first' : x.rank === 2 ? 'second' : 'third';
  return build(st, at, { id: 'star_leader', key: `lead:${p.id}:${st.seasonNum || 1}:${cat}:${x.rank === 1 ? 1 : 3}`, p, set,
    parts: { open: [`${p.name} is ${place} in the league in ${CAT_WORDS[cat]} (${x.value}).`, `${CAT_WORDS[cat][0].toUpperCase()}${CAT_WORDS[cat].slice(1)}: ${p.name} is ${place} in the league, at ${x.value}.`, `${p.name} moved to ${place} in the league in ${CAT_WORDS[cat]}, ${x.value}.`] },
    subject: [`${p.name} among the leaders`, `${p.name}, ${place} in ${CAT_WORDS[cat]}`, `The leaders: ${p.name}`], preview: [`${p.name} is ${place} in ${CAT_WORDS[cat]}…`] });
}

function formCard(st, p, f, at, r) {
  const set = pickSet(st, p, r), hot = f.dir === 'hot';
  return build(st, at, { id: 'star_form', key: `form:${p.id}:${f.dir}:${Math.floor(at / DAY)}`, p, set,
    parts: { open: hot ? [`${p.name} has been hot the last two weeks, well above the season's level.`, `Over the last 15 days, ${p.name} has been one of the better players in the league.`, `${p.name} is on a tear lately.`]
                       : [`${p.name} has gone cold the last two weeks, well below the season's level.`, `The last 15 days have been rough for ${p.name}.`, `${p.name} has cooled off lately.`],
             sample: [`Two weeks is a small sample, so we'd weigh it lightly.`, `It's only 15 days; the season says more.`, `A short stretch, so take it with some salt.`] },
    subject: [hot ? `${p.name} is hot` : `${p.name} has cooled off`, `${p.name}, the last two weeks`, `Form: ${p.name}`], preview: [`${p.name}, the last 15 days…`] });
}

// ── the sweep ──────────────────────────────────────────────────────────────────

/** Where a message lands: a status change soon (the morning if it's night); the rest, the morning or a while after. */
export function landAt(atMs, r, soon) {
  const h = new Date(atMs).getHours();
  if (h >= 7 && h < 22) return atMs + (soon ? 20 + Math.floor(r() * 40) : 30 + Math.floor(r() * 90)) * 60_000;
  const m = new Date(atMs);
  if (h >= 22) m.setDate(m.getDate() + 1);
  m.setHours(soon ? 7 : 8, soon ? 45 : 30, 0, 0);
  return m.getTime() + Math.floor(r() * (soon ? 60 : 150)) * 60_000;
}
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

/** The clock event: what changed since the last look, delivered. Returns the cards parked. */
export function starredSweep(atMs) {
  let st = StateManager.get();
  if (!st.userTeam || st.phase === PHASE.SETUP) return [];
  const news = st.starNews || {};
  const from = news.at ?? atMs - 6 * H;
  const ids = starredIds(st);
  const r = dice(diceSeed(st), 'starred', atMs);
  const out = [];   // [{ card, at, kind: 'status'|'feat'|'league'|'stat', pid }]

  // status: available, gone, hurt (every phase but setup)
  for (const ev of SN.statusNews(st, ids, news.seen)) {
    const at = landAt(atMs, r, true);
    const card = ev.kind === 'available' ? availableCard(st, ev, at) : ev.kind === 'gone' ? goneCard(st, ev, at, r) : hurtCard(st, ev, at, r);
    if (card) out.push({ card, at, kind: 'status', pid: ev.id });
  }

  // the games since the last look
  const starred = new Set(ids);
  const ourIds = new Set(st.userTeam.rosterIds || []);
  if (GAMES.has(st.phase)) for (const gm of SN.gamesBetween(st, from, atMs)) {
    const at = landAt(Math.max(atMs, gm.ended), r, false);
    const featIds = new Set();
    for (const f of SN.featsIn(gm)) {
      f.ids.forEach(id => featIds.add(id));
      const ours = f.teamId === 'user' || f.ids.some(id => ourIds.has(id));
      const star = f.ids.find(id => starred.has(id));
      if (ours) { const c = ourFeatCard(st, f, at, gm.ended); if (c) out.push({ card: c, at, kind: 'feat' }); }
      else if (star) { const c = starFeatCard(st, f, st.players[star], at, r, gm.ended); if (c) out.push({ card: c, at, kind: 'feat', pid: star }); }
      else if (f.vsId === 'user' && (f.feat === 'noHitter' || f.feat === 'perfect')) { const c = againstUsCard(st, f, at, gm.ended); if (c) out.push({ card: c, at, kind: 'feat' }); }
      else if (!importantOnly(st)) { const c = leagueFeatCard(st, f, at, gm.ended); if (c) out.push({ card: c, at, kind: 'league' }); }
    }
    for (const side of ['home', 'away']) {
      const b = gm.box[side];
      for (const [list, pitch] of [[b?.hitters || [], false], [b?.pitchers || [], true]]) for (const x of list) {
        if (!starred.has(x.id) || featIds.has(x.id)) continue;
        const line = SN.bigLine(x, pitch);
        if (!line) continue;
        const vsId = gm.sides[side === 'home' ? 'away' : 'home'];
        const c = bigCard(st, st.players[x.id], line, vsId, at, r, gm.ended);
        if (c) out.push({ card: c, at, kind: vsId === 'user' ? 'vsUs' : 'stat', pid: x.id });
      }
    }
  }

  // once a day in the season: streaks, milestones, the leaders, form
  const hour = new Date(atMs).getHours();
  const seen = { ...(news.seen || {}) };
  const ranks = SEASON.has(st.phase) && hour === STARRED.statHour ? SN.leaderRanks(st, _teamGames(st)) : null;
  for (const id of ids) {
    const p = st.players[id];
    const prev = seen[id] || {};
    const snap = { st: SN.statusOf(st, p), ms: SN.milestoneSnap(p), season: st.seasonNum || 1, ranks: prev.ranks || {}, streak: prev.streak || {}, formAt: prev.formAt ?? null };
    if (prev.season !== snap.season) { snap.ranks = {}; snap.streak = {}; }
    if (ranks && prev.st) {
      const at = new Date(atMs); at.setHours(9, 30, 0, 0);
      const land = at.getTime() + Math.floor(r() * 180) * 60_000;
      const sk = SN.streakOf(p);
      const crossed = (marks, n, was) => [...marks].reverse().find(m => n >= m && (was || 0) < m);
      if (!isP(p)) {
        const m = crossed(STARRED.streak, sk.hit, snap.streak.hit);
        if (m) out.push({ card: streakCard(st, p, 'hit', sk.hit, land, r), at: land, kind: 'stat', pid: id });
        if (sk.slumpAb >= STARRED.slumpAb && !((snap.streak.slump || 0) >= STARRED.slumpAb)) out.push({ card: streakCard(st, p, 'slump', sk.slumpAb, land, r), at: land, kind: 'stat', pid: id });
      } else {
        const inn = Math.floor(sk.scoreOuts / 3), m = crossed(STARRED.scoreless, inn, snap.streak.score);
        if (m) out.push({ card: streakCard(st, p, 'score', inn, land, r), at: land, kind: 'stat', pid: id });
      }
      snap.streak = { hit: sk.hit, slump: sk.slumpAb, score: Math.floor(sk.scoreOuts / 3) };
      for (const m of SN.milestonesCrossed(p, prev.ms)) out.push({ card: milestoneCard(st, p, m, land, r), at: land, kind: 'stat', pid: id });
      if (_teamGames(st) >= STARRED.leadersFrom) for (const [cat, x] of Object.entries(ranks[id] || {})) {
        const was = snap.ranks[cat];
        if (!was || (x.rank === 1 && was > 1)) out.push({ card: leaderCard(st, p, cat, x, land, r), at: land, kind: 'stat', pid: id });
      }
      snap.ranks = Object.fromEntries(Object.entries(ranks[id] || {}).map(([c, x]) => [c, Math.min(x.rank, snap.ranks[c] || 9)]));
      const f = (snap.formAt == null || atMs - snap.formAt >= STARRED.formDays * DAY) ? SN.formOf(p, atMs) : null;
      if (f) { out.push({ card: formCard(st, p, f, land, r), at: land, kind: 'stat', pid: id }); snap.formAt = atMs; }
    } else if (prev.st) { snap.ms = prev.ms ? { ...prev.ms, ...snap.ms } : snap.ms; }
    seen[id] = snap;
  }
  for (const id of Object.keys(seen)) if (!starred.has(id)) delete seen[id];

  // deliver, within the limits
  const cards = [];
  const days = { ...(news.days || {}) }, lastNote = { ...(news.lastNote || {}) }, sets = { ...(news.sets || {}) };
  const order = { status: 0, feat: 1, vsUs: 2, league: 3, stat: 4 };
  out.filter(x => x.card).sort((a, b) => order[a.kind] - order[b.kind] || a.at - b.at).forEach(x => {
    const dk = dayKey(x.at);
    if (x.kind === 'stat') {
      if ((days[dk]?.stat || 0) >= STARRED.perDay) return;
      if (x.pid && lastNote[x.pid] != null && x.at - lastNote[x.pid] < STARRED.gapDays * DAY) return;
    }
    if (x.kind === 'league' && (days[dk]?.league || 0) >= STARRED.leagueFeatsPerDay) return;
    const card = _deliverAt(x.card, x.at);
    if (!card) return;
    cards.push(card);
    days[dk] = { ...(days[dk] || {}), [x.kind]: (days[dk]?.[x.kind] || 0) + 1 };
    if (x.kind === 'stat' || x.kind === 'vsUs') lastNote[x.pid] = x.at;
    if (x.card._starSet && x.pid) sets[x.pid] = x.card._starSet;
  });
  const keepDays = Object.fromEntries(Object.entries(days).slice(-10));
  StateManager.mutate(s => { s.starNews = { ...(s.starNews || {}), at: atMs, seen, days: keepDays, lastNote, sets }; });
  return cards;
}

function _teamGames(st) {
  return (st.schedule || []).filter(g => g._committed && !g.isSpring && !g.isPlayoff && g.result !== 'postponed').length;
}
