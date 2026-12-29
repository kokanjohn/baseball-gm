/**
 * engine/cards/LeagueNewsCards.js — r427 §122.325 Scouting's word of the roster moves around the league (the user's
 * choices, Dec 20). Each move its own message, read from what really happened (engine/LeagueNews.js), at each of
 * Scouting's sweeps (the starred sweep's times): signings, releases, waivers and claims, trades between other clubs,
 * players going on the IL and coming back, retirements, contracts ended and re-signings.
 *
 * A setting (settings.leagueNews): on in Hardcore unless the GM says otherwise, the kinds on or off, and all players
 * or the notable ones. No cap: every move the GM asked for comes. They sit outside the day plan; their push is a
 * Notifications toggle of its own (PUSH_ALERTS.leagueNews, on in Hardcore until set).
 * r428 §122.326 grouped by club: in one look a club's signings, claims, waivers, releases, IL stays, returns and
 * players leaving are each one message (a lone move stays its own); trades, retirements, ended contracts and
 * re-signings group as before.
 *
 * r438 §122.337 a look's moves come as digests, not one message each: the Director's (the important ones, in a person's
 * voice) and the Desk's, each a line per move (a club's group is one line) and one pick list for what the GM could do
 * (claim, sign, ask a club about a player, star: `ln_digest`). More than DIGEST.max lines run on in further messages that
 * land 30-90 minutes apart, in the waking day. A look with a single move keeps its full message.
 *
 * Who writes: an important one (the player would start for us, or is among the league's best at the role) comes from
 * the Scouting Director, by name, in a person's voice; the rest from the Scouting Desk, "we". With the job open, all
 * from the Desk. A player the GM starred keeps the starred messages for what they cover (available, signed, hurt).
 *
 * The answers: a player who's available gets a claim or a signing (or pass), and a group's list lets the GM pick whom
 * (up to six, the best first; our weakest at the side makes room, and the list says so); an ended contract's players
 * can be signed the same way; a move or an injury at a club gets an ask about a trade (money-free, the trade desk
 * works from it) or a star; a retirement and a re-signing are only acknowledged (the user's choice: some news has no
 * decision in it).
 */
import * as StateManager from '../../store/StateManager.js';
import { PHASE, PLAYER_GROUP } from '../../data/constants.js';
import { canAddStar, starredIds } from '../Starred.js';
import { newsSettings, importanceOf, leagueEvents } from '../LeagueNews.js';
import { composeText } from '../MessageParts.js';
import { _rosterCard, _deliverAt } from './Delivery.js';
import { _addDropChoices } from './PlayerCards.js';
import { termsFor, claimBlocker, signBlocker, roomFor } from '../FreeAgency.js';
import { reserveChoices } from '../CardActions.js';
import { sideOf } from '../TransactionEngine.js';
import { formatK } from '../CardTokens.js';
import { dice, diceSeed } from '../Dice.js';
import { movable } from '../LeagueTrades.js';
import { clubName, clubOf, outOfRace, seasonLine, landAt } from './StarredCards.js';

const DAY = 86_400_000;
export const DESK = 'Scouting Desk';

const list = (xs) => xs.length > 2 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs.join(' and ');
const director = (st) => { const d = st.userTeam?.coachingStaff?.scoutingDirector; return d && !d.vacant && d.name ? d : null; };

/** The answer that fits a player at a club: ask about a trade (we could land them), else star them, else null. */
function answersFor(st, p, at, person) {
  const club = p.teamId && p.teamId !== 'user' && p.group !== PLAYER_GROUP.FREE_AGENT ? clubName(st, p.teamId) : null;
  if (club && st.phase !== PHASE.PLAYOFFS && movable(p, at, st)) {
    return { why: 'deal', onYes: 'lt_ask_player',
      close: person ? [`I can ask ${club} what it would take.`, `Say the word and I'll call ${club} about a deal.`, `I could work the phones with ${club}.`]
                    : [`We can ask ${club} what it would take.`, `Say the word and we'll call ${club} about a deal.`, `We could work the phones with ${club}.`],
      yes: ['Ask About a Trade', `Call ${club}`, 'See What It Would Take'], no: ['Noted', 'Just Noting It', 'Not Now'] };
  }
  if (canAddStar(st, p.id)) {
    return { why: 'roster', onYes: 'star_on',
      close: person ? [`I can add ${p.name} to our starred players.`, `Want ${p.name} on our list? I'll keep watching.`, `${p.name} could go on our starred list, and I'd report on them.`]
                    : [`We can add ${p.name} to our starred players.`, `Want ${p.name} on our list? We'll keep watching.`, `${p.name} could go on our starred list, and we'd report on them.`],
      yes: [`Star ${p.name}`, 'Add to Our List', 'Keep an Eye on Them'], no: ['Noted', 'Not Now', 'Just Noting It'] };
  }
  return null;
}

/** One message from its pieces. `ids` are the players it's about; `p` the one the answers are about. */
let _collect = null;   // r438 §122.337 while a digest is being put together, a message's pieces are kept instead of a card made
function make(st, at, args) {
  if (_collect) { _collect.push({ ...args, at }); return { _collected: true }; }
  const { id, key, ids, p, parts, subject, preview, set = null, fields = {}, person } = args;
  const d = director(st);
  const from = person ? 'staff:scoutingDirector' : 'dept:scouting';
  const words = composeText(st, at, { id, from, parts: { ...parts, ...(set ? { close: set.close } : {}) }, subject, preview,
    body: Object.keys(parts).map(k => `{@${k}}`).join(' ') + (set ? ' {@close}' : '') });
  if (!words) return null;
  const r = dice(diceSeed(st), 'ln-labels', key);
  const one = (xs) => Array.isArray(xs) ? xs[Math.floor(r() * xs.length) % xs.length] : xs;
  return _rosterCard(st, {
    cardId: id, tag: 'SCOUTING', sender: person && d ? `${d.name}, Scouting Director` : DESK, avatar: person ? '📈' : '📋', type: 'normal',
    _rosterKey: `ln:${key}`, _targetPlayerId: p?.id || null, _playerIds: ids, _aroundPlayerId: p?.id || null,
    _leagueNews: true, _tier: 'important', expiresAtMs: at + 2 * DAY,
    ...words,
    ...(set ? {
      yesLabel: one(set.yes), noLabel: one(set.no), autoResolve: 'roster', _gmReason: set.why, _lnSet: set.onYes,
      _raw: { onYes: set.onYes, onNo: null, onAuto: null },
    } : { yesLabel: one(['Noted', 'Good to Know', 'Understood']), noLabel: null, autoResolve: 'skip', _gmReason: 'roster', _raw: {} }),
    ...fields,
  });
}

const best = (st, ids) => ids.map(i => st.players[i]).filter(Boolean).sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || String(a.id).localeCompare(String(b.id)))[0];

// ── the kinds ──────────────────────────────────────────────────────────────────

function availableCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, from = clubName(st, ev.fromId);
  const line = seasonLine(p);
  const nums = line ? [`This season: ${line}.`, `The numbers so far: ${line}.`, `${line}, for the year.`] : [`There isn't much of a season to go on yet.`, `The sample this year is thin.`, `Not much this season to judge by.`];
  if (ev.how === 'waivers') {
    if (!(p.onWaivers || (st.waiverPool || []).includes(p.id))) return null;
    const blocked = !!claimBlocker(st, p.id, null);
    return make(st, at, { id: 'ln_waivers', key: `waivers:${p.id}:${ev.at}`, ids: [p.id], p, person,
      parts: { open: [`${from} put ${nm} on waivers.`, `${nm} is on waivers: ${from} let them go.`, `${nm} just landed on waivers at ${from}.`], nums,
               ask: blocked ? (person ? [`I don't see room to claim ${nm} as the roster stands.`, `As things stand there's no room for a claim.`, `We'd need a roster spot before a claim on ${nm}.`]
                                      : [`We don't have the room to claim ${nm} as the roster stands.`, `As things stand we'd have no room to put in a claim.`, `We'd need a roster spot before we could claim ${nm}.`])
                            : (person ? [`I can put in a claim, and the order decides who gets ${nm}.`, `A claim is ours to make; the waiver order settles it.`, `I could claim ${nm}; whoever's first in the order wins.`]
                                      : [`We can put in a claim, and the order decides who gets ${nm}.`, `A claim is ours to make; the waiver order settles it.`, `We could claim ${nm}; whoever's first in the order wins.`]) },
      subject: [`${nm} is on waivers`, `${from} waived ${nm}`, `${nm}, waived`], preview: [`${nm} is on waivers…`, `${from} let ${nm} go…`],
      fields: blocked ? { yesLabel: 'Understood', noLabel: null, autoResolve: 'skip', _gmReason: 'roster', _raw: {} }
                      : { yesLabel: `Claim ${nm}`, noLabel: 'Pass', autoResolve: 'roster', _gmReason: 'roster', _raw: { onYes: 'claim_next', onNo: null, onAuto: null } } });
  }
  if (p.group !== PLAYER_GROUP.FREE_AGENT) return null;
  const t = termsFor(st, p);
  const ask = `${formatK(t.salary || 0)} a year${t.bonus ? ` and a ${formatK(t.bonus)} bonus` : ''}`;
  const open = ev.how === 'cleared'
    ? [`${nm} cleared waivers and is a free agent.`, `Nobody claimed ${nm}; they're on the market now.`, `${nm} went unclaimed and hit free agency.`]
    : [`${from} released ${nm}.`, `${nm} is a free agent: ${from} let them go.`, `${from} cut ${nm} loose, and they're on the market.`];
  const card = make(st, at, { id: 'ln_market', key: `fa:${p.id}:${ev.at}`, ids: [p.id], p, person,
    parts: { open, nums, ask: [`The ask is ${ask}.`, `They're asking ${ask}.`, `It would take ${ask}.`] },
    subject: [`${nm} is a free agent`, `${nm} is on the market`, `${from} let ${nm} go`], preview: [`${nm} is a free agent…`, `A chance at ${nm}…`],
    fields: { yesLabel: `Sign ${nm} (${formatK(t.salary || 0)})`, noLabel: 'Pass', autoResolve: 'roster', _gmReason: 'roster', _raw: { onYes: 'watch_sign', onNo: null, onAuto: null } } });
  if (card) _addDropChoices(st, card);
  return card;
}

function signedCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, club = clubName(st, ev.toId);
  if (p.teamId !== ev.toId) return null;   // (moved on since)
  const set = answersFor(st, p, at, person);
  const yrs = ev.years ? [`${nm} signed with ${club} for ${ev.years === 1 ? 'a year' : `${ev.years} years`}.`, `${club} signed ${nm} for ${ev.years === 1 ? 'a year' : `${ev.years} years`}.`, `${nm} found a club, ${club}, on a ${ev.years === 1 ? 'one-year' : `${ev.years}-year`} deal.`]
    : [`${nm} signed with ${club}.`, `${club} signed ${nm}.`, `${nm} found a club: ${club}.`];
  return make(st, at, { id: 'ln_signed', key: `signed:${p.id}:${ev.at}`, ids: [p.id], p, set, person,
    parts: { open: yrs }, subject: [`${nm} signed with ${club}`, `${club} signed ${nm}`, `${nm} found a club`], preview: [`${club} signed ${nm}…`, `${nm} signed…`] });
}

function claimedCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, club = clubName(st, ev.toId), from = clubName(st, ev.fromId);
  const set = answersFor(st, p, at, person);
  return make(st, at, { id: 'ln_claimed', key: `claimed:${p.id}:${ev.at}`, ids: [p.id], p, set, person,
    parts: { open: [`${club} claimed ${nm} off waivers from ${from}.`, `${nm} went to ${club} on a waiver claim.`, `${club} won the claim on ${nm}.`] },
    subject: [`${club} claimed ${nm}`, `${nm} went to ${club}`, `A claim on ${nm}`], preview: [`${club} claimed ${nm}…`] });
}

function abroadCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, from = clubName(st, ev.fromId);
  return make(st, at, { id: 'ln_abroad', key: `abroad:${p.id}:${ev.at}`, ids: [p.id], p, person,
    parts: { open: [`${nm} left ${from} for a club in another league.`, `${nm} signed abroad and is gone from ${from}.`, `${from} lost ${nm} to a club in another league.`] },
    subject: [`${nm} left for another league`, `${nm} signed abroad`, `${from} lost ${nm}`], preview: [`${nm} left ${from}…`] });
}

function tradeCard(st, ev, at, person) {
  const sides = Object.entries(ev.sides || {}).map(([team, ids]) => ({ team, names: ids.map(i => st.players[i]?.name).filter(Boolean), ids })).filter(x => x.names.length);
  if (!sides.length) return null;
  const a = sides[0], b = sides[1];
  const clubA = clubName(st, a.team), clubB = clubName(st, b?.team || ev.fromId);
  const open = b
    ? [`${clubA} and ${clubB} made a trade: ${list(a.names)} to ${clubA}, ${list(b.names)} to ${clubB}.`, `${clubA} got ${list(a.names)} from ${clubB} for ${list(b.names)}.`, `A trade: ${list(b.names)} went to ${clubB} and ${list(a.names)} to ${clubA}.`]
    : [`${clubA} got ${list(a.names)} from ${clubB}.`, `${list(a.names)} went from ${clubB} to ${clubA} in a trade.`, `${clubB} traded ${list(a.names)} to ${clubA}.`];
  const p = best(st, ev.ids), set = p ? answersFor(st, p, at, person) : null;
  const who = list((b ? [...a.names, ...b.names] : a.names).slice(0, 3));
  return make(st, at, { id: 'ln_trade', key: `trade:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, set, person,
    parts: { open }, subject: [`${clubA} and ${clubB} traded`, `A trade: ${who}`, `${clubA} made a trade`], preview: [`${clubA} and ${clubB}…`, `A trade: ${who}…`] });
}

function hurtCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, club = clubName(st, ev.teamId), t = clubOf(st, ev.teamId);
  const days = ev.days || 0, len = days >= 45 ? 'a long stay' : days >= 20 ? `about ${Math.round(days / 7)} weeks` : days ? `about ${days} days` : 'some time';
  const set = answersFor(st, p, at, person);
  const parts = { open: [`${nm} is hurt: ${len} out for ${club}.`, `${club} lost ${nm} to an injury, ${len}.`, `${nm} went on the IL for ${club}; it looks like ${len}.`] };
  if (outOfRace(t)) parts.price = [`With ${club} out of the race, the price could come down once ${nm} is healthy.`, `${club} are going nowhere this year; a hurt player there can come cheaper later.`, `Out of the race and with ${nm} hurt, ${club} may listen later.`];
  return make(st, at, { id: 'ln_hurt', key: `hurt:${p.id}:${ev.at}`, ids: [p.id], p, set, parts, person,
    subject: [`${nm} is hurt`, `An injury for ${nm}`, `${club} lost ${nm}`], preview: [`${nm} is hurt…`, `${club} lost ${nm}…`] });
}

function backCard(st, ev, at, person) {
  const p = st.players[ev.ids[0]], nm = p.name, club = clubName(st, ev.teamId);
  const set = answersFor(st, p, at, person);
  return make(st, at, { id: 'ln_back', key: `back:${p.id}:${ev.at}`, ids: [p.id], p, set, person,
    parts: { open: [`${nm} is back from the IL for ${club}.`, `${club} activated ${nm} off the IL.`, `${nm} is healthy again and back with ${club}.`] },
    subject: [`${nm} is back`, `${nm} is off the IL`, `${club} got ${nm} back`], preview: [`${nm} is back…`] });
}

function retiredCard(st, ev, at, person) {
  const names = ev.ids.map(i => st.players[i]?.name).filter(Boolean), club = clubName(st, ev.teamId), who = list(names);
  if (!names.length) return null;
  const p = best(st, ev.ids);
  return make(st, at, { id: 'ln_retired', key: `retired:${ev.teamId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, person,
    parts: { open: [`${who} retired from ${club}.`, `${club} lost ${who} to retirement.`, `${who} of ${club} called it a career.`] },
    subject: [`${who} retired`, `A retirement at ${club}`, `${who} called it a career`], preview: [`${who} retired…`] });
}

function contractsCard(st, ev, at, person) {
  const names = ev.ids.map(i => st.players[i]?.name).filter(Boolean), club = clubName(st, ev.teamId), who = list(names);
  if (!names.length) return null;
  const p = best(st, ev.ids);
  const list_ = pickList(st, ev.ids, 'sign');
  const parts = { open: [`${who} came off the books at ${club} and hit the market.`, `${club} let ${who} go as the contracts ended.`, `The contracts ended for ${who}, and ${club} didn't keep them.`] };
  if (list_.length) parts.ask = person ? [`I can bring one of them in; the asking prices are in the list.`, `One of them could be ours: the list has what each is asking.`, `I'd look at ${list_[0].p.name} first; the others are there to pick from.`]
                                       : [`We can bring one of them in; the asking prices are in the list.`, `One of them could be ours: the list has what each is asking.`, `We'd look at ${list_[0].p.name} first; the others are there to pick from.`];
  return make(st, at, { id: 'ln_contracts', key: `contracts:${ev.teamId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, person, parts,
    subject: [`${club}'s contracts ended`, `${who} hit the market`, `${club} let ${who} go`], preview: [`${who} hit the market…`],
    fields: list_.length ? pickFields(st, list_, 'sign') : {} });
}

function resignedCard(st, ev, at, person) {
  const names = ev.ids.map(i => st.players[i]?.name).filter(Boolean), club = clubName(st, ev.teamId), who = list(names);
  if (!names.length) return null;
  const p = best(st, ev.ids);
  return make(st, at, { id: 'ln_resigned', key: `resigned:${ev.teamId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, person,
    parts: { open: [`${club} re-signed ${who}.`, `${who} will stay with ${club} on new deals.`, `${club} kept ${who}.`] },
    subject: [`${club} re-signed ${who}`, `${who} stays at ${club}`, `${club} kept ${who}`], preview: [`${club} re-signed ${who}…`] });
}

// ── r428 §122.326 a club's moves in one look, in one message ───────────────────

const plain = (st, ids) => ids.map(i => st.players[i]?.name).filter(Boolean);
/** One player's own event out of a club's group (their years, days, how and from). */
const one = (ev, ids = ev.ids) => ({ ...ev, ids: [ids[0]], ...(ev.per?.[ids[0]] || {}) });
const lenWords = (days) => days >= 45 ? 'a long stay' : days >= 20 ? `about ${Math.round(days / 7)} weeks` : days ? `about ${days} days` : 'some time';
const count = (n) => `${n} players`;

/** The players of a group we could claim or sign, best first, at most six (with who makes room when the roster is full). */
function pickList(st, ids, mode) {
  const bad = (p, dropId) => mode === 'claim' ? claimBlocker(st, p.id, dropId) : signBlocker(st, p.id, dropId);
  const out = [];
  const ranked = ids.map(i => st.players[i]).filter(Boolean)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || String(a.id).localeCompare(String(b.id)));
  for (const p of ranked) {
    // r429 §122.327 nobody is dropped for us: with the side full, each way in is its own choice, naming who goes
    if (roomFor(st, p).needsDrop) {
      for (const d of reserveChoices(st, sideOf(p), 3)) if (!bad(p, d.id)) out.push({ p, drop: d });
    } else if (!bad(p, null)) out.push({ p, drop: null });
  }
  return out.slice(0, 6);
}
/** The answer: pick the player (the pick is the player's id, or "id|dropId" when someone has to go; ln_claim / ln_sign act on it). */
function pickFields(st, list_, mode) {
  return {
    yesLabel: mode === 'sign' ? 'Sign a Player' : 'Claim a Player', noLabel: 'Pass', autoResolve: 'roster', _gmReason: 'roster',
    _targetPlayerId: list_[0].p.id, _aroundPlayerId: list_[0].p.id, _needsPick: true,
    _raw: { onYes: mode === 'sign' ? 'ln_sign' : 'ln_claim', onNo: null, onAuto: null },
    _choices: list_.map(({ p, drop }) => {
      const t = mode === 'sign' ? termsFor(st, p) : null;
      const bits = [p.pos, mode === 'sign' ? `${formatK(t.salary || 0)} a year${t.bonus ? ` and a ${formatK(t.bonus)} bonus` : ''}` : seasonLine(p)].filter(Boolean);
      if (drop) bits.push(`${drop.name} goes on waivers to make room`);
      return { key: drop ? `${p.id}|${drop.id}` : p.id, label: `${mode === 'sign' ? 'Sign' : 'Claim'} ${p.name}${drop ? ` — waive ${drop.name}` : ''}`, sub: bits.join('; ') };
    }),
  };
}

function waiversGroup(st, ev, at, person) {
  const live = ev.ids.filter(i => st.players[i]?.onWaivers || (st.waiverPool || []).includes(i));
  if (live.length < 2) return live.length ? availableCard(st, one(ev, live), at, person) : null;
  const club = clubName(st, ev.fromId), who = list(plain(st, live)), list_ = pickList(st, live, 'claim');
  const parts = { open: [`${club} put ${who} on waivers.`, `${who} are on waivers: ${club} let them go.`, `${club} waived ${who}.`] };
  if (list_.length) parts.ask = person ? [`I can put in a claim on one of them; the waiver order decides.`, `A claim is ours to make on any of them, and the order settles it.`, `I'd start with ${list_[0].p.name}; the list has the rest.`]
                                       : [`We can put in a claim on one of them; the waiver order decides.`, `A claim is ours to make on any of them, and the order settles it.`, `We'd start with ${list_[0].p.name}; the list has the rest.`];
  return make(st, at, { id: 'ln_waivers_group', key: `waivers:${ev.fromId}:${live.join('+')}:${ev.at}`, ids: live, p: best(st, live), person, parts,
    subject: [`${club} waived ${count(live.length)}`, `${who} on waivers`, `Waivers at ${club}`], preview: [`${club} waived ${who}…`, `${who} on waivers…`],
    fields: list_.length ? pickFields(st, list_, 'claim') : {} });
}

function marketGroup(st, ev, at, person) {
  const live = ev.ids.filter(i => st.players[i]?.group === PLAYER_GROUP.FREE_AGENT);
  if (live.length < 2) return live.length ? availableCard(st, one(ev, live), at, person) : null;
  const club = clubName(st, ev.fromId), who = list(plain(st, live)), list_ = pickList(st, live, 'sign');
  const parts = { open: [`${club} let ${who} go, and they're free agents now.`, `${who} came off ${club}'s roster and are on the market.`, `${who} are free agents: ${club} released them or they cleared waivers.`] };
  if (list_.length) parts.ask = person ? [`I can bring one of them in; the asking prices are in the list.`, `One of them could be ours: the list has what each is asking.`, `I'd look at ${list_[0].p.name} first; the others are there to pick from.`]
                                       : [`We can bring one of them in; the asking prices are in the list.`, `One of them could be ours: the list has what each is asking.`, `We'd look at ${list_[0].p.name} first; the others are there to pick from.`];
  return make(st, at, { id: 'ln_market_group', key: `fa:${ev.fromId}:${live.join('+')}:${ev.at}`, ids: live, p: best(st, live), person, parts,
    subject: [`${club} let ${count(live.length)} go`, `${who} are free agents`, `On the market from ${club}`], preview: [`${who} are free agents…`, `${club} let ${who} go…`],
    fields: list_.length ? pickFields(st, list_, 'sign') : {} });
}

function signedGroup(st, ev, at, person) {
  const live = ev.ids.filter(i => st.players[i]?.teamId === ev.toId);
  if (live.length < 2) return live.length ? signedCard(st, one(ev, live), at, person) : null;
  const club = clubName(st, ev.toId), who = list(plain(st, live)), p = best(st, live), set = answersFor(st, p, at, person);
  return make(st, at, { id: 'ln_signed_group', key: `signed:${ev.toId}:${live.join('+')}:${ev.at}`, ids: live, p, set, person,
    parts: { open: [`${club} signed ${who}.`, `${who} signed on with ${club}.`, `${club} added ${who}.`] },
    subject: [`${club} signed ${count(live.length)}`, `${club} signed ${who}`, `${who} found a club`], preview: [`${club} signed ${who}…`] });
}

function claimedGroup(st, ev, at, person) {
  const live = ev.ids.filter(i => st.players[i]?.teamId === ev.toId);
  if (live.length < 2) return live.length ? claimedCard(st, one(ev, live), at, person) : null;
  const club = clubName(st, ev.toId), who = list(plain(st, live)), p = best(st, live), set = answersFor(st, p, at, person);
  return make(st, at, { id: 'ln_claimed_group', key: `claimed:${ev.toId}:${live.join('+')}:${ev.at}`, ids: live, p, set, person,
    parts: { open: [`${club} claimed ${who} off waivers.`, `${who} went to ${club} on waiver claims.`, `${club} won the claims on ${who}.`] },
    subject: [`${club} claimed ${count(live.length)}`, `Claims by ${club}`, `${who} went to ${club}`], preview: [`${club} claimed ${who}…`] });
}

function hurtGroup(st, ev, at, person) {
  const club = clubName(st, ev.teamId), t = clubOf(st, ev.teamId), p = best(st, ev.ids), set = answersFor(st, p, at, person);
  const who = list(ev.ids.map(i => `${st.players[i].name} (${lenWords(ev.per?.[i]?.days || 0)})`));
  const parts = { open: [`${club} lost ${who} to injuries.`, `${who} went on the IL for ${club}.`, `${club}'s IL took in ${who}.`] };
  if (outOfRace(t)) parts.price = [`With ${club} out of the race, the price could come down once they're healthy.`, `${club} are going nowhere this year; hurt players there can come cheaper later.`, `Out of the race and with injuries, ${club} may listen later.`];
  return make(st, at, { id: 'ln_hurt_group', key: `hurt:${ev.teamId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, set, parts, person,
    subject: [`${club} lost ${count(ev.ids.length)}`, `Injuries at ${club}`, `${plain(st, ev.ids).slice(0, 2).join(' and ')} hurt`], preview: [`${club} lost ${plain(st, ev.ids).join(', ')}…`] });
}

function backGroup(st, ev, at, person) {
  const club = clubName(st, ev.teamId), who = list(plain(st, ev.ids)), p = best(st, ev.ids), set = answersFor(st, p, at, person);
  return make(st, at, { id: 'ln_back_group', key: `back:${ev.teamId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, set, person,
    parts: { open: [`${who} are back from the IL for ${club}.`, `${club} activated ${who} off the IL.`, `${who} are healthy again and back with ${club}.`] },
    subject: [`${club} got ${count(ev.ids.length)} back`, `${who} are back`, `Returns at ${club}`], preview: [`${who} are back…`] });
}

function abroadGroup(st, ev, at, person) {
  const club = clubName(st, ev.fromId), who = list(plain(st, ev.ids)), p = best(st, ev.ids);
  return make(st, at, { id: 'ln_abroad_group', key: `abroad:${ev.fromId}:${ev.ids.join('+')}:${ev.at}`, ids: ev.ids, p, person,
    parts: { open: [`${who} left ${club} for clubs in another league.`, `${who} signed abroad and are gone from ${club}.`, `${club} lost ${who} to clubs in another league.`] },
    subject: [`${club} lost ${count(ev.ids.length)} abroad`, `${who} left for another league`, `${who} signed abroad`], preview: [`${who} left ${club}…`] });
}

/** A club's group of two or more moves reads as one message; a lone move (or the one left of a group) as before. */
const grouped = (singleFn, groupFn) => (st, ev, at, person) => ev.ids.length > 1 ? groupFn(st, ev, at, person) : singleFn(st, one(ev), at, person);

const BUILD = { available: (st, ev, at, person) => ev.ids.length > 1 ? (ev.how === 'waivers' ? waiversGroup : marketGroup)(st, ev, at, person) : availableCard(st, one(ev), at, person),
  signed: grouped(signedCard, signedGroup), claimed: grouped(claimedCard, claimedGroup), abroad: grouped(abroadCard, abroadGroup), hurt: grouped(hurtCard, hurtGroup), back: grouped(backCard, backGroup),
  traded: tradeCard, retired: retiredCard, contracts: contractsCard, resigned: resignedCard };
/** Types that land soon after they happen (a player to act on); the rest a little later. */
const SOON = new Set(['available', 'hurt', 'signed', 'claimed', 'traded']);
/** What the starred messages already cover for a starred player. */
const STAR_COVERS = new Set(['available', 'signed', 'claimed', 'hurt']);

// ── the sweep ──────────────────────────────────────────────────────────────────

/** The clock event (with the starred sweep): the moves since the last look, as messages. Returns the cards parked. */
export function leagueNewsSweep(atMs) {
  const st = StateManager.get();
  if (!st.userTeam || st.phase === PHASE.SETUP) return [];
  const news = st.leagueNews || {};
  if (news.at == null) {   // the first look: where things stand, no history
    StateManager.mutate(s => { s.leagueNews = { at: atMs, hurt: leagueEvents(st, atMs, atMs, {}).hurt }; });
    return [];
  }
  if (atMs <= news.at) return [];   // (a look never goes back over what an earlier one covered)
  const { events, hurt } = leagueEvents(st, news.at, atMs, news.hurt || {});
  StateManager.mutate(s => { s.leagueNews = { at: atMs, hurt }; });   // (kept up whatever the setting, so turning it on starts from now)
  const cfg = newsSettings(st);
  if (!cfg.on || !events.length) return [];

  const imp = importanceOf(st), starred = new Set(starredIds(st)), hasDirector = !!director(st);
  const r = dice(diceSeed(st), 'league-news', atMs);
  // r438 §122.337 each look: the moves become lines of at most two digests, the Director's (the important ones, by name) and
  // the Desk's. A digest holds up to DIGEST.max lines; a busier look runs on in further messages that land a while apart.
  const lists = { dir: [], desk: [] };
  for (const ev0 of events) {
    if (!cfg.kinds[ev0.group]) continue;
    let ev = { ...ev0, ids: ev0.ids.filter(id => st.players[id] && !(STAR_COVERS.has(ev0.type) && starred.has(id))) };
    const important = ev.ids.some(id => imp(st.players[id]));
    if (cfg.who === 'notable') {
      const ok = (id) => imp(st.players[id]);
      ev = { ...ev, ids: ev.ids.filter(ok), ...(ev.sides ? { sides: Object.fromEntries(Object.entries(ev.sides).map(([k, v]) => [k, v.filter(ok)]).filter(([, v]) => v.length)) } : {}) };
    }
    if (!ev.ids.length) continue;
    const person = important && hasDirector;
    _collect = [];
    try { BUILD[ev.type]?.(st, ev, atMs, person); } finally { var got = _collect; _collect = null; }
    if (!got[0]) continue;
    const top = Math.max(...ev.ids.map(id => st.players[id]?.ovr || 0));
    (person ? lists.dir : lists.desk).push({ ev, a: got[0], person, top, soon: SOON.has(ev.type) });
  }
  const cards = [];
  for (const [who, items] of Object.entries(lists)) {
    if (!items.length) continue;
    items.sort((x, y) => y.top - x.top || x.ev.at - y.ev.at || String(x.ev.ids[0]).localeCompare(String(y.ev.ids[0])));
    let prev = null;
    for (let b = 0; b * DIGEST.max < items.length; b++) {
      const batch = items.slice(b * DIGEST.max, (b + 1) * DIGEST.max);
      const soon = batch.some(x => x.soon);
      const at = b === 0 ? landAt(atMs, r, soon) : afterHours(prev + (DIGEST.gapMin[0] + Math.floor(r() * (DIGEST.gapMin[1] - DIGEST.gapMin[0]))) * 60_000, r);
      prev = at;
      const card = batch.length === 1 ? lone(st, batch[0], at) : digest(st, who === 'dir', batch, at, b, atMs);
      if (!card) continue;
      const parked = _deliverAt(card, at);
      if (parked) cards.push(parked);
    }
  }
  return cards;
}

// ── r438 §122.337 a look's moves in one message ────────────────────────────────

/** Lines per digest, and the minutes between one batch and the next when a busy look needs more than one. */
export const DIGEST = Object.freeze({ max: 6, gapMin: [30, 90], choices: 10, perItem: 3 });

/** A moment in the waking day: a time that falls at night moves to the morning. */
function afterHours(ms, r) {
  const h = new Date(ms).getHours();
  if (h >= 7 && h < 22) return ms;
  const m = new Date(ms);
  if (h >= 22) m.setDate(m.getDate() + 1);
  m.setHours(7, 45, 0, 0);
  return m.getTime() + Math.floor(r() * 90) * 60_000;
}

/** One move on its own in a look: the full message, as before. */
function lone(st, it, at) {
  const card = BUILD[it.ev.type]?.(st, it.ev, at, it.person);
  return card && !card._collected ? card : null;
}

/** What the GM could do about one line: claim, sign, ask a club about a trade, or star. `pid` is the player it's about. */
function answersOf(st, a) {
  const f = a.fields || {}, on = f._raw?.onYes;
  if (f._choices?.length && (on === 'ln_claim' || on === 'ln_sign')) {
    const mode = on === 'ln_sign' ? 'sign' : 'claim';
    return f._choices.map(c => ({ key: `${mode}:${c.key}`, label: c.label, sub: c.sub, pid: String(c.key).split('|')[0] }));
  }
  if ((on === 'claim_next' || on === 'watch_sign') && a.p) {
    const mode = on === 'watch_sign' ? 'sign' : 'claim';
    const list_ = pickList(st, [a.p.id], mode);
    return list_.length ? pickFields(st, list_, mode)._choices.map(c => ({ key: `${mode}:${c.key}`, label: c.label, sub: c.sub, pid: a.p.id })) : [];
  }
  if (a.set && a.p) {
    return a.set.onYes === 'lt_ask_player'
      ? [{ key: `ask:${a.p.id}`, label: `Ask ${clubName(st, a.p.teamId)} about ${a.p.name}`, sub: 'Scouting finds out what it would take', pid: a.p.id }]
      : [{ key: `star:${a.p.id}`, label: `Star ${a.p.name}`, sub: 'Add to our starred players', pid: a.p.id }];
  }
  return [];
}

const first = (v) => Array.isArray(v) ? v[0] : v;
const INTRO = {
  dir:  [['Here\'s what I\'ve been watching around the league.', 'A few things I wanted you to see.', 'Some movement around the league worth your time.'],
         ['More from the same look.', 'A few more I wanted you to see.', 'And a few more from around the league.']],
  desk: [['Here\'s what we\'ve been seeing around the league.', 'Some movement around the league, from our look.', 'A few notes from around the league.'],
         ['More from the same look.', 'A few more from our look.', 'And a few more from around the league.']],
};
const OUTRO = {
  dir:  ['If one of them is worth a move, tell me which and I\'ll get on it.', 'Pick one from the list if you want me to act on it.', 'Say the word on one of these and I\'ll handle it.'],
  desk: ['If one of them is worth a move, tell us which and we\'ll get on it.', 'Pick one from the list if you want us to act on it.', 'Say the word on one of these and we\'ll handle it.'],
};
const pluralMore = (n) => n === 1 ? '1 more' : `${n} more`;

/** Two or more moves in one message: a line each (their own wording), one pick list for what the GM could do. */
function digest(st, person, batch, at, b, lookMs) {
  const d = director(st), who = person ? 'dir' : 'desk', from = person ? 'staff:scoutingDirector' : 'dept:scouting';
  const lines = batch.map(it => {
    const out = composeText(st, at, { id: it.a.id, from: it.a.person ? 'staff:scoutingDirector' : 'dept:scouting', parts: { open: it.a.parts.open }, subject: it.a.subject, body: '{@open}' });
    return out?.body || null;
  });
  if (lines.some(x => !x)) return null;
  // the pick list: what could be done, the player's own lines first, at most `perItem` each and `choices` in all
  const all = [];
  const seen = new Set();
  batch.forEach(it => { for (const c of answersOf(st, it.a).slice(0, DIGEST.perItem)) if (!seen.has(c.key)) { seen.add(c.key); all.push(c); } });
  const rank = (c) => c.key.startsWith('claim') || c.key.startsWith('sign') ? 0 : c.key.startsWith('ask') ? 1 : 2;
  const choices = all.map((c, i) => ({ c, i })).sort((x, y) => rank(x.c) - rank(y.c) || x.i - y.i).map(x => x.c).slice(0, DIGEST.choices);
  const head = first(batch[0].a.subject), n = batch.length - 1;
  const subject = b === 0 ? [`${head}, and ${pluralMore(n)}`, `Around the league: ${head}, and ${pluralMore(n)}`, `${head}, plus ${pluralMore(n)}`]
                          : [`More from the league: ${head}, and ${pluralMore(n)}`, `${head}, and ${pluralMore(n)}, from the same look`, `Also around the league: ${head}, and ${pluralMore(n)}`];
  const ids = [...new Set(batch.flatMap(it => it.ev.ids))];
  const p = best(st, ids);
  const words = composeText(st, at, { id: `ln_digest_${who}`, from, subject, preview: [`${head}…`, `${head}, and ${pluralMore(n)}…`],
    parts: { open: INTRO[who][b ? 1 : 0], lines: [lines.join('\n')], ...(choices.length ? { close: OUTRO[who] } : {}) },
    body: `{@open}\n\n{@lines}${choices.length ? '\n\n{@close}' : ''}` });
  if (!words) return null;
  const r = dice(diceSeed(st), 'ln-labels', `digest:${who}:${lookMs}:${b}`);
  const one = (xs) => xs[Math.floor(r() * xs.length) % xs.length];
  return _rosterCard(st, {
    cardId: 'ln_digest', tag: 'SCOUTING', sender: person && d ? `${d.name}, Scouting Director` : DESK, avatar: person ? '📈' : '📋', type: 'normal',
    _rosterKey: `ln:digest:${who}:${lookMs}:${b}`, _targetPlayerId: choices[0] ? choices[0].pid : (p?.id || null), _playerIds: ids, _aroundPlayerId: p?.id || null,
    _leagueNews: true, _digest: true, _tier: 'important', expiresAtMs: at + 2 * DAY,
    ...words,
    ...(choices.length ? {
      yesLabel: one(['Make a Move', 'Act on One', 'Pick One']), noLabel: one(['Pass', 'Not Now', 'Just Noting It']), autoResolve: 'roster', _gmReason: 'roster',
      _needsPick: true, _choices: choices.map(({ key, label, sub }) => ({ key, label, sub })), _raw: { onYes: 'ln_digest', onNo: null, onAuto: null },
    } : { yesLabel: one(['Noted', 'Good to Know', 'Understood']), noLabel: null, autoResolve: 'skip', _gmReason: 'roster', _raw: {} }),
  });
}
