/**
 * engine/cards/WeatherCards.js
 * CardEngine, weather decisions (§102.5).
 * Moved from engine/CardEngine.js as it was (r290 §122.171, foundation step 2): CardEngine re-exports what it
 * exported; a declaration another area uses is exported from here. Write to state only through StateManager.
 */
import { changeAtmosphere } from '../Atmosphere.js';   // r387 §122.288
import { say, wordsFor, staffTone } from '../Say.js';   // r307 §122.201
import { lastFieldPrep } from '../LastTime.js';   // r408 §122.306
import { composeText } from '../MessageParts.js';   // r317 §122.212
import { fantasyMode } from '../MessageTiers.js';   // r369 §122.270
import * as StateManager from '../../store/StateManager.js';
import { GAME_WEATHER, FIELD_CARE, DAY_REPORT, OWNER_ORDER_TARGET_PENALTY } from '../../data/constants.js';
import * as When from '../When.js';
import { reconcileRoster, applyRosterMutation } from '../RosterEngine.js';
import { queueTrade, tradeWindow, wouldStart } from '../TradeEngine.js';
import { dropPlayer } from '../TransactionEngine.js';
import { formatK } from '../CardTokens.js';
import { weatherContext, MS_HOUR as _H, civilDaysBetween } from '../WeatherClimate.js';
import { dayWord } from '../ComposeFacts.js';   // r443 §122.343
import { forecastForGame } from '../GameWeather.js';
import { rainTotal } from '../WeatherConditions.js';
import { prepCostK } from '../FieldCare.js';
import { MONEY_WARN } from '../OwnerNotes.js';   // r448 §122.348
import * as Development from '../DevelopmentEngine.js';
import * as Finance from '../FinanceEngine.js';
import { isAvailable } from '../PlayerFactory.js';
import * as LeagueTrades from '../LeagueTrades.js';
import { starterRested } from '../PitchingEngine.js';
import { dice, diceSeed, eventRand, withDice } from '../Dice.js';
import { _list } from './AllStarCards.js';
import { _unlogDealt } from './CardLog.js';
import { _cardsWithKey, _clock, _deliverAt, _rosterCard, _withdraw } from './Delivery.js';
import { _deliverWatchCard } from './LeagueTradeCards.js';
import { _who } from './OffseasonCards.js';
import { _voice } from './OwnerCards.js';
import { ALL_POOLS } from './Pools.js';
import { expire } from './Promises.js';
import { _deliverNotice, _deliverResult, _managerName } from './RosterCards.js';
import { _offerCanGo, deliverTradeOffer } from './TradeOffers.js';

/** What's worrying the owner, in words (payroll over target, red ink, cost per win). */
// ─────────────────────────────────────────────────────────────
// WEATHER DECISIONS (§102.5) — who pitches when the weather gets a say
// ─────────────────────────────────────────────────────────────

const _wxPct = (n) => `${n}%`;
/** r317 §122.212 a card's words from composeText, for spreading into it (null: none). */
const _wordsOf = (w) => w ? { subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from, ...(w._partsRound ? { _partsRound: w._partsRound } : {}) } : null;


/**
 * Rain or storms likely during tonight's game (the GM's own forecast, read
 * three hours before first pitch): start the scheduled starter as planned, or
 * hold that pitcher a day and start the next one in the rotation. A delay of ARM_COOL_MIN or more ends the
 * night of whoever is on the mound — a start cut short spends a turn.
 * Yes: the two swap places in the rotation (the one held pitches next time).
 */
export function deliverRainStartCard(info, atMs) {
  const state = StateManager.get();
  const sp = state.players[info.starterId], alt = state.players[info.altId];
  if (!sp || !alt) return null;
  const what = info.kind === 'storms' ? 'storms' : info.kind === 'snow' ? 'snow' : 'rain';
  const at = info.city ? ` in ${info.city}` : '';
  // r317 §122.212 the manager's words through the season's memory (composeText); the facts in every version
  const W = `${what[0].toUpperCase()}${what.slice(1)}`, pct = _wxPct(info.chance), fp = _clock(info.gameTime), cool = GAME_WEATHER.ARM_COOL_MIN;
  // r357 §122.258 "tonight" only for a night game (first pitch at 5 or later); a day game is "today"
  const TD = new Date(info.gameTime).getHours() >= 17 ? 'tonight' : 'today', TDc = TD[0].toUpperCase() + TD.slice(1);
  const w = _wordsOf(composeText(state, atMs, { id: 'wx_rain_start', from: 'staff:manager', body: '{@sky} {@rule} {@hold} {@or}',
    subject: [`${W} likely ${TD} — start ${sp.name}?`, `${W} ${TD}: hold ${sp.name}?`, `${sp.name}'s start and the ${what}`, `${TDc}'s ${what}, and ${sp.name}`],
    preview: [`${pct} chance of ${what} during the game${at}. Hold ${sp.name} a day and start ${alt.name}?`, `${pct} chance of ${what} ${TD}. ${alt.name} instead of ${sp.name}?`, `The ${what} could cut ${sp.name}'s start short.`],
    parts: {
      sky: [`The forecast for ${TD}${at} gives a ${pct} chance of ${what} during the game (first pitch ${fp}).`,
            `${TDc}'s forecast${at}: a ${pct} chance of ${what} during the game, which starts at ${fp}.`,
            `There's a ${pct} chance of ${what} during ${TD}'s game${at} (first pitch ${fp}).`,
            `We're looking at a ${pct} chance of ${what} once ${TD}'s game${at} gets going at ${fp}.`],
      rule: [`If play stops for ${cool} minutes or more, the pitcher on the mound doesn't go back out — a start cut short still counts as that pitcher's start.`,
             `A stoppage of ${cool} minutes or more ends the outing for whoever's pitching, and a start cut short still counts as their start.`,
             `Any delay of ${cool} minutes or more and the pitcher on the mound is done; that short start still uses their turn.`],
      hold: [`We can hold ${_who(sp)} a day and give the ball to ${_who(alt)} ${TD}; ${sp.name} would start the next game, on an extra day's rest.`,
             `I could start ${_who(alt)} ${TD} and push ${_who(sp)} to the next game, with an extra day's rest.`,
             `Holding ${_who(sp)} a day means ${_who(alt)} goes ${TD} and ${sp.name} pitches the next game, on an extra day of rest.`],
      or: [`Or start ${sp.name} as planned and take our chances with the weather.`, `Or we keep ${sp.name} on schedule and hope it holds off.`, `Or ${sp.name} goes as planned, and we see what the weather does.`],
    } }));
  return _deliverAt(_rosterCard(state, {
    cardId: 'wx_rain_start', tag: 'WEATHER', sender: _managerName(state), avatar: '🌧', type: 'urgent',
    _rosterKey: info.key, _wxGameTime: info.gameTime,
    ...(w || { subject: `${W} likely ${TD} — start ${sp.name}?`, preview: `${pct} chance of ${what} during the game${at}.`,
               body: `The forecast for ${TD}${at} gives a ${pct} chance of ${what} during the game (first pitch ${fp}). Or start ${sp.name} as planned.` }),
    yesLabel: `Hold ${sp.name}, start ${alt.name}`, noLabel: `Start ${sp.name}`,
    autoResolve: 'no', expiresAtMs: info.gameTime - 30 * 60_000,
    _raw: { onYes: 'wx_hold_starter', onNo: null, starterId: info.starterId, altId: info.altId },
  }), atMs);
}


/**
 * A doubleheader is on our schedule (a makeup): two starts in one day. Game
 * two goes to the next starter in the rotation (everyone's turn comes a day
 * early), or it's a bullpen game — the long reliever opens, the bullpen covers
 * the rest, and the rotation stays on schedule.
 */
export function deliverDoubleheaderCard(info, atMs) {
  const state = StateManager.get();
  const lr = state.players[info.longId], nx = state.players[info.nextId];
  if (!lr) return null;
  const day = info.dayLabel;   // the baseball calendar's date, as the schedule shows it
  return _deliverAt(_rosterCard(state, {
    cardId: 'wx_doubleheader', tag: 'WEATHER', sender: _managerName(state), avatar: '⚾', type: 'normal',
    _rosterKey: info.key, _wxDate: info.date,
    subject: `Doubleheader ${day} — who starts game two?`,
    preview: `${info.makeupOf ? `The makeup of ${info.makeupOf} makes it two games ${day}. ` : `Two games ${day}. `}${nx ? `${nx.name} in turn, or a bullpen game?` : 'The next starter, or a bullpen game?'}`,
    body: `${info.makeupOf ? `The rainout of ${info.makeupOf} is being made up ${day}` : `We play two ${day}`} against the ${info.opp} — two starts in one day. `
        + `Game two can go to the next starter in the rotation${nx ? `, ${_who(nx)}` : ''}: every starter's turn comes a day sooner after that. `
        + `Or we make it a bullpen game: ${_who(lr)}, our long reliever, opens and the bullpen covers the rest — the rotation stays on schedule, and the relievers carry the load for a day.`,
    yesLabel: `Bullpen game — ${lr.name} opens`, noLabel: nx ? `${nx.name} starts game two` : 'Next starter goes',
    autoResolve: 'no', expiresAtMs: info.firstPitch - 60 * 60_000,
    _raw: { onYes: 'wx_bullpen_game', onNo: null, longId: info.longId },
  }), atMs);
}


/**
 * r170 the groundskeeper reads the forecast for one of our home games (FIELD_CARE.prep.leadH ahead):
 * the extra crew and the full tarp setup for that game, at a price by the forecast — answered before
 * the game's weather is settled. It won't stop a storm; if the rain misses us, the money is spent.
 */
export function deliverFieldPrepCard(info, atMs) {
  let state = StateManager.get();
  // r328 §122.228 the GM walked the field with the crew lately (the day report's option): this crew costs less
  const walk = state.userTeam?.fieldWalk;
  const walked = walk && atMs - walk.atMs < DAY_REPORT.walkDays * 86_400_000 && atMs >= walk.atMs;
  if (walked) {
    info = { ...info, costK: Math.max(1, info.costK - DAY_REPORT.walkOffK), walked: true };
    StateManager.mutate(s => { delete s.userTeam.fieldWalk; });
    state = StateManager.get();
  }
  // r443 §122.343 written as it arrives, from the forecast then (Rebuild.rebuildFieldPrep at release); this is the first draft
  return _deliverAt({ ..._fieldPrepCard(state, info, atMs), _rebuild: 'field_prep', _prepInfo: { gameTime: info.gameTime, opp: info.opp, drainage: info.drainage, walked: !!info.walked } }, atMs);
}

/** A first pitch as the reader meets it: "7:05 PM" today, "tomorrow at 7:05 PM", "on April 3 at 7:05 PM". */
function _pitchAt(gameTime, atMs) {
  if (civilDaysBetween(atMs, gameTime) === 0) return _clock(gameTime);
  const w = dayWord(gameTime, atMs);
  return `${/^[A-Z]/.test(w) ? 'on ' : ''}${w} at ${_clock(gameTime)}`;
}

/** The groundskeeper's offer for one home game, from a forecast (`info`) as of `atMs`. */
export function _fieldPrepCard(state, info, atMs) {
  // r443 §122.343 the first pitch as the reader meets it: a game tomorrow says so (the offer lands up to a day ahead)
  const pitch = _pitchAt(info.gameTime, atMs);
  const what = info.kind === 'storms' ? 'storms' : info.kind === 'snow' ? 'snow' : 'rain';
  const wet = info.wetIn >= FIELD_CARE.prep.wetIn;
  const inches = (x) => `${(Math.round(x * 10) / 10).toFixed(1)} inch${Math.round(x * 10) === 10 ? '' : 'es'}`;
  // r307 §122.201 the groundskeeper's words from the message's own dice, in the groundskeeper's tone with the GM (the
  // facts in every version: the chance, the price, what it does, what it won't, the answer before first pitch)
  const pickV = (xs) => say(xs, staffTone(state, 'groundskeeper'), wordsFor(state, `wx:field:${state.seasonNum || 1}:${info.gameTime}`));
  const cost = formatK(info.costK);
  // r317 §122.212 the groundskeeper's words through the season's memory (composeText); the facts in every version
  const head = info.chance >= FIELD_CARE.prep.minChance ? `${what[0].toUpperCase()}${what.slice(1)} in the forecast` : 'A wet field';
  const already = wet ? `, and we've already taken ${inches(info.wetIn)} of rain in the last day` : '';
  const fw = _wordsOf(composeText(state, atMs, { id: 'field_prep', from: 'dept:grounds', was: lastFieldPrep(state, atMs),   // (r408 §122.306 what the last one came to)
    body: `{@sky}{@last} {@offer}${info.walked ? ` What we caught walking the field together takes ${formatK(DAY_REPORT.walkOffK)} off it.` : ''} {@limit}${info.drainage ? ' The drainage we put in already helps; this is on top of it.' : ''} {@close}`,
    subject: [`${head} for the ${info.opp} game: the extra crew?`, `The extra crew for the ${info.opp} game?`, `${head}: the ${info.opp} game`, `Rain prep for the ${info.opp} game`],
    preview: [`${_wxPct(info.chance)} chance of ${what}${wet ? `, and the field is already wet` : ''}. The extra crew and the full tarp setup: ${cost}.`,
              `${_wxPct(info.chance)} chance of ${what}. The extra crew: ${cost}.`, `The extra crew and the full tarp, ${cost}?`],
    parts: {
      sky: [`The forecast for the game against the ${info.opp} (first pitch ${pitch}) gives a ${_wxPct(info.chance)} chance of ${what}${already}.`,
            `There's a ${_wxPct(info.chance)} chance of ${what} for the ${info.opp} game ${/^(tomorrow|on )/.test(pitch) ? pitch : `at ${pitch}`}${already}.`,
            `The ${info.opp} game (${pitch}) has a ${_wxPct(info.chance)} chance of ${what} in the forecast${already}.`],
      offer: [`For ${cost} I can bring in the extra crew and set up the full tarp. If it rains before the game, the field is ready sooner. If play stops, we're back on the field faster. The infield stays firmer either way.`,
              `With ${cost} for the extra crew and the full tarp, a rain before the game clears sooner, a stoppage ends sooner, and the infield stays firmer.`,
              `${cost} gets us the extra crew and the full tarp: the field is ready sooner after rain, we're back faster after a stoppage, and the infield holds up.`,
              `The extra crew and the full tarp cost ${cost}. They get the field ready sooner after rain, shorten any stoppage, and keep the infield firm.`],
      // r408 §122.306 the last time, as the radar had it for that game (LastTime.lastFieldPrep): nothing when it isn't known
      last: [{ when: { againLast: 'yes', againWas: 'rained' }, text: ` Last time we brought the crew in, the rain came and the field was ready for it.` },
             { when: { againLast: 'yes', againWas: 'rained' }, text: ` The extra crew earned its money the last time: the rain came.` },
             { when: { againLast: 'yes', againWas: 'dry' }, text: ` Last time we paid for the crew, the rain missed us.` },
             { when: { againLast: 'yes', againWas: 'dry' }, text: ` The last time we brought them in, it stayed dry, so that money was spent for nothing.` },
             { when: { againLast: 'no', againWas: 'rained' }, text: ` Last time we went with the regular crew, the rain came.` },
             { when: { againLast: 'no', againWas: 'rained' }, text: ` We got rained on the last time we went without the extra crew.` },
             { when: { againLast: 'ignored', againWas: 'rained' }, text: ` Last time this went unanswered, we had the regular crew, and the rain came.` },
             { when: { againLast: 'no', againWas: 'dry' }, text: ` Last time we went without the extra crew, the rain missed us.` },
             { when: { againLast: 'ignored', againWas: 'dry' }, text: ` Last time this went unanswered, the regular crew had it, and the rain missed us.` }],
      limit: [`It won't stop lightning or a downpour, and if the rain misses us, the money is spent.`, `It can't stop lightning or a real downpour, and if the rain misses, the money is spent anyway.`,
              `Lightning or a downpour beats any crew, and if it stays dry, we've spent the money.`],
      close: [`I need an answer ${FIELD_CARE.prep.closeH} hours before first pitch.`, `I'll need to know ${FIELD_CARE.prep.closeH} hours before first pitch.`, `Let me know by ${FIELD_CARE.prep.closeH} hours before first pitch.`,
              { tone: 'warm', text: `Let me know ${FIELD_CARE.prep.closeH} hours before first pitch, and we'll take care of the rest.` },
              { tone: 'warm', text: `Just let me know ${FIELD_CARE.prep.closeH} hours before first pitch; the crew is ready either way.` },
              { tone: 'cool', text: `Answer by ${FIELD_CARE.prep.closeH} hours before first pitch.` },
              { tone: 'cool', text: `${FIELD_CARE.prep.closeH} hours before first pitch, I need an answer.` }],
    } }));
  return _rosterCard(state, {
    cardId: 'field_prep', tag: 'WEATHER', sender: 'Head Groundskeeper', avatar: '🌱', type: 'normal',
    _rosterKey: `wx:field:${state.seasonNum || 1}:${info.gameTime}`, _fieldGameTime: info.gameTime, _fieldCostK: info.costK,
    ...(fw || { subject: `${head} for the ${info.opp} game: the extra crew?`, preview: `The extra crew and the full tarp setup: ${cost}.`, body: `The forecast for the ${info.opp} game gives a ${_wxPct(info.chance)} chance of ${what}. The extra crew and the full tarp: ${cost}.` }),
    yesLabel: `Bring In the Crew (${formatK(info.costK)})`, noLabel: "We'll Manage",
    autoResolve: 'no', expiresAtMs: info.gameTime - FIELD_CARE.prep.closeH * 3_600_000,
    yesMsg: pickV(['The extra crew is booked.', 'The extra crew is on its way.']), noMsg: pickV(['The regular crew it is.', 'We\'ll manage with the regular crew.']),
    _raw: { onYes: 'field_prep', onNo: null },
  });
}


/**
 * r170 the groundskeeper's pitch for new drainage (mid-season, after a wet stretch at home): the work
 * is done while we're on the road and counts from the day it's finished.
 */
export function deliverDrainageCard(info, atMs) {
  const state = StateManager.get();
  const days = FIELD_CARE.drainage.workDays;
  const onRoad = info.startAt <= atMs;
  return _deliverAt(_rosterCard(state, {
    cardId: 'field_drainage', tag: 'WEATHER', sender: 'Head Groundskeeper', avatar: '🌱', type: 'normal',
    _rosterKey: `wx:drainage:${state.seasonNum || 1}:${info.level}`, _drainage: { level: info.level, startAt: info.startAt, readyAt: info.readyAt, costK: info.costK },
    subject: 'New drainage for the field?',
    preview: `${info.wet} home games postponed or delayed lately. ${formatK(info.costK)}, done while we're on the road.`,
    body: `We've had ${info.wet} home games postponed, delayed or started late for the weather in the last six weeks. `
        + `New drainage${info.level > 1 ? ` (phase ${info.level} of ${FIELD_CARE.drainage.max})` : ''} would let the field take more rain before we have to stop or call a game, get us back on the field faster after a delay, and keep the infield firmer. Every home game from then on. `
        + `It costs ${formatK(info.costK)} from club funds (${formatK(state.userTeam.finances?.funds || 0)} today). `
        + `The work takes ${days} days, and we'd do it ${onRoad ? 'now, while we\'re on the road'
            : info.startAt - atMs <= 3 * 86_400_000 ? 'on the next road trip, starting the day after this homestand'
            : `on the long road trip coming up in about ${Math.round((info.startAt - atMs) / 86_400_000)} days`}; it's ready before we're home again.`,
    yesLabel: `Put In the Drainage (${formatK(info.costK)})`, noLabel: 'Not Now',
    autoResolve: 'no', expiresAtMs: Math.max(atMs + 86_400_000, Math.min(atMs + 3 * 86_400_000, info.startAt)),
    yesMsg: 'The drainage work is on the schedule.', noMsg: "Understood. We'll make do.",
    _raw: { onYes: 'field_drainage', onNo: null },
  }), atMs);
}


/**
 * §122.51 (phase 3) A message from the grounds crew about one of our home games' weather (WeatherMessages):
 * news that needs no answer — "Understood". Each moment once (its key). Near game time it gets past quiet
 * hours (`urgent`). It stays until the day after the game.
 * r328 §122.228 with `reportDay` (every one now) it's a line in the day's report, not a message of its own: in the
 * report on its way or waiting, or, after the report is answered, a short report of its own (DayReportCards).
 */
export function deliverCrewMessage(info, atMs) {
  const state = StateManager.get();
  if (_cardsWithKey(state, info.key).length) return null;
  return _deliverAt(_rosterCard(state, {
    tag: 'WEATHER', sender: info.sender || 'Head Groundskeeper', avatar: '🌧', type: info.urgent ? 'urgent' : 'normal',
    _rosterKey: info.key, _wxGameTime: info.gameTime, _wxCrew: true, ...(info.urgent ? { _urgent: true } : {}), ...(info.calledOff ? { _wxCalledOff: true } : {}),
    // r328 §122.228 a line in the day's report (DayReportCards.foldDayReports): which report, whether it must be told
    ...(info.reportDay ? { _reportDay: info.reportDay, _reportMust: !!info.must, _reportHome: !!info.home, _reportChance: info.chance ?? null } : {}),
    subject: info.subject, preview: info.preview || info.body, body: info.body,
    yesLabel: 'Understood', noLabel: null, autoResolve: 'skip', expiresAtMs: info.expiresAtMs ?? info.gameTime + 18 * 3_600_000,
    _raw: {},
  }), atMs);
}


/**
 * §122.51 (phase 3b) A weather decision at one of our home games, on a clock: batting practice ('bp'),
 * calling the game off ('calloff'), the crowd during a long delay ('comps'), extra hands when the field
 * runs long ('hands'), going ahead in light rain ('rain'). It stands in for that moment's message
 * (WeatherMessages.decisionWords). Unanswered by its deadline, the club does the default and it costs
 * a little more (and counts toward the owner's patience with our weather calls).
 *   info: { key, kind, gameTime, subject, body, yesLabel, noLabel, expiresAtMs, sender?, urgent?, chance?, costK? }
 */
export function deliverWeatherDecision(info, atMs) {
  const state = StateManager.get();
  if (_cardsWithKey(state, info.key).length) return null;
  return _deliverAt(_rosterCard(state, {
    tag: 'WEATHER', sender: info.kind === 'antics' ? _managerName(state) : info.sender || 'Head Groundskeeper', avatar: '🌧', type: info.urgent ? 'urgent' : 'normal',
    _rosterKey: info.key, _wxGameTime: info.gameTime, _wxDecision: info.kind, ...(info.urgent ? { _urgent: true } : {}),
    _wxChance: info.chance ?? null, _wxCostK: info.costK ?? null,
    subject: info.subject, preview: info.preview || info.body, body: info.body,
    yesLabel: info.yesLabel, noLabel: info.noLabel, autoResolve: 'roster', expiresAtMs: info.expiresAtMs,
    yesMsg: info.yesMsg || null, noMsg: info.noMsg || null,
    ...(info.choices ? { _choices: info.choices, _noRec: true } : {}), ...(info.playerId ? { _wxPlayer: info.playerId } : {}),
    _wxRevenueK: info.revenueK ?? null,
    _raw: { onYes: `wx_${info.kind}_yes`, onNo: `wx_${info.kind}_no`, onAuto: `wx_${info.kind}_auto` },
  }), atMs);
}


const _WX_DECISION = /^wx_(bp|calloff|comps|hands|rain|sth|raincheck|booth|antics)_(yes|no|auto)$/;

const WX_CALLS = Object.freeze({ windowDays: 30, poorCount: 3, ownerTrust: -3, autoAtmo: -1, compsAtmo: 1, noCompsAtmo: -1, cagesMorale: -1,
  // §122.56 the crowd during a delay
  sthYesAtmo: 1, sthNoAtmo: -2, raincheckYesAtmo: 2, raincheckNoAtmo: -3, boothAtmo: 1, boothMorale: -1,
  anticsAtmo: 2, anticsMorale: 1, anticsNoMorale: -1, anticsHurtChance: 0.1 });


/**
 * A home weather decision taken (or left to its deadline). What it sets on the game, the game's weather
 * reads at its next look (`wxReplan`: GameEngine plans it again — and, in a held start, plays it again).
 */
function _applyWeatherDecision(kind, choice, instance, atMs) {
  const st = StateManager.get();
  const gt = instance._wxGameTime;
  const i = (st.schedule || []).findIndex(g => g.gameTime === gt && g.isHome && !g._committed && !g.cancelled);
  const auto = choice === 'auto', yes = choice === 'yes';
  let poor = auto && kind !== 'bp';
  StateManager.mutate(s => {
    const g = i >= 0 ? s.schedule[i] : null;
    const u = s.userTeam;
    const atmo = (n) => { changeAtmosphere(s, n, { source: 'weather', atMs }); };   // r387 §122.288
    const pay = (k, label) => { if (k && u.finances) Finance.post(u.finances, -k, 'facilities', label, atMs); };
    if (kind === 'bp' && g) { g.wxBp = yes ? 'cages' : 'field'; g.wxReplan = true; if (yes) u.morale = Math.max(0, (u.morale ?? 50) + WX_CALLS.cagesMorale); }
    if (kind === 'calloff' && g) {
      if (yes) { g.wxGmCallAt = atMs; g.wxReplan = true; poor = (instance._wxChance ?? 100) < 50; }
      else g.wxWaited = { atMs, chance: instance._wxChance ?? null, auto };
    }
    // §122.56 the crowd during a delay: free food and drink, the stands open and selling, or closed (the default).
    if (kind === 'comps') {
      const pick = yes ? (instance._pick || 'free') : 'close';
      if (pick === 'free') { pay(instance._wxCostK, 'Food and drink for the crowd'); atmo(WX_CALLS.compsAtmo); }
      else if (pick === 'sell') { if (instance._wxRevenueK && u.finances) Finance.post(u.finances, instance._wxRevenueK, 'gate', 'Concessions through the delay', atMs); }
      else atmo(WX_CALLS.noCompsAtmo);
    }
    if (kind === 'sth') { if (yes) { pay(instance._wxCostK, 'A season-ticket holder\'s credit'); atmo(WX_CALLS.sthYesAtmo); } else atmo(WX_CALLS.sthNoAtmo); }
    if (kind === 'raincheck') { if (yes) { pay(instance._wxCostK, 'Rain checks'); atmo(WX_CALLS.raincheckYesAtmo); } else atmo(WX_CALLS.raincheckNoAtmo); }
    if (kind === 'booth' && yes) {
      if (instance._wxRevenueK && u.finances) Finance.post(u.finances, instance._wxRevenueK, 'cards', 'A sponsored segment in the TV booth', atMs);
      atmo(WX_CALLS.boothAtmo); u.morale = Math.max(0, (u.morale ?? 50) + WX_CALLS.boothMorale);
    }
    if (kind === 'antics') {
      if (yes) {
        atmo(WX_CALLS.anticsAtmo); u.morale = Math.min(100, (u.morale ?? 50) + WX_CALLS.anticsMorale);
        // (a small chance somebody tweaks something out there: out of sorts for a few games)
        const r = dice(diceSeed(s), 'wx-antics', instance.instanceId)();
        const regulars = (u.lineupSlots || []).map(x => x?.playerId).filter(id => id && s.players[id]);
        // (r352 §122.253 a leg: speed; and the trainers tell the GM — ConditionNotes)
        if (r < WX_CALLS.anticsHurtChance && regulars.length) Development.setCondition(s, regulars[Math.floor(r / WX_CALLS.anticsHurtChance * regulars.length)], { amount: 2, games: 3, reason: 'delay',
          subRating: 'speed', lead: 'Playing through a tweak from the rain delay', what: 'a tweaked leg from the fun on the tarp', tell: true, atMs });
      } else u.morale = Math.max(0, (u.morale ?? 50) + WX_CALLS.anticsNoMorale);
    }
    if (kind === 'hands' && g && yes) { pay(instance._wxCostK, 'Extra grounds crew'); g.wxExtraHands = true; g.wxSayAt = atMs; g.wxReplan = true; }
    if (kind === 'rain' && g && yes) { g.wxStartInRain = true; g.wxSayAt = atMs; g.wxReplan = true; }
    if (auto && kind !== 'bp') atmo(WX_CALLS.autoAtmo);
    if (auto && u.wxStanding) poor = false;   // (r331 §122.232 standing orders: the crew's call, not a poor one of ours)
  });
  _noteWeatherCall({ kind, choice, poor, gameTime: gt, ...(kind === 'comps' ? { pick: yes ? (instance._pick || 'free') : 'close' } : {}) }, atMs);   // (r408 §122.306 the game, for what came of it)
}


/**
 * §122.51 noteWeatherCall({ kind, choice, poor }, atMs) — a weather call at home, for the owner's patience:
 * three poor ones in a month (left unanswered, calling off a game the forecast gave a fair chance, waiting out
 * one it gave none and losing it late) and the owner says so, and trusts the GM a little less.
 */
export function noteWeatherCall(call, atMs) { _noteWeatherCall(call, atMs); }

function _noteWeatherCall(call, atMs) {
  if (fantasyMode(StateManager.get())) return;   // r369 §122.270 Fantasy: the staff make the weather calls; the owner doesn't count them
  StateManager.mutate(s => { s.userTeam.wxCalls = [...(s.userTeam.wxCalls || []), { atMs, ...call }].slice(-40); });
  const st = StateManager.get();
  const poor = (st.userTeam.wxCalls || []).filter(c => c.poor && !c.counted && c.atMs > atMs - WX_CALLS.windowDays * 86_400_000);
  if (poor.length < WX_CALLS.poorCount) return;
  const what = { calloff: (c) => (c.choice === 'yes' ? 'calling off a game the forecast gave a fair chance' : 'waiting out a forecast that showed no game, then losing it late'),
                 comps: () => 'leaving the crowd waiting with nothing', hands: () => 'leaving the crew short when the field ran long', rain: () => 'leaving a held start without an answer',
                 sth: () => 'leaving an upset season-ticket holder waiting', raincheck: () => 'leaving the crowd without an answer on rain checks',
                 booth: () => 'leaving the broadcast without an answer', antics: () => 'leaving the manager without an answer' };
  const words = [...new Set(poor.map(c => (c.choice === 'auto' ? 'leaving the grounds crew without an answer' : (what[c.kind] || (() => 'a weather call'))(c))))];
  const owner = st.userTeam.ownerName || 'Ownership';
  StateManager.mutate(s => {
    for (const c of s.userTeam.wxCalls || []) if (c.poor && !c.counted && c.atMs > atMs - WX_CALLS.windowDays * 86_400_000) c.counted = true;
    s.userTeam.ownerTrust = Math.max(0, Math.min(100, (s.userTeam.ownerTrust ?? 60) + WX_CALLS.ownerTrust));
  });
  // r331 §122.232 the GM's answer: standing orders for the crew (a call left unanswered is the crew's, not a poor one,
  // from now on), or own it with the owner (a little trust back now)
  const standing = !!st.userTeam.wxStanding;
  _deliverResult(`wx:owner:${st.seasonNum || 1}:${Math.round(atMs / 60_000)}`, {
    tag: 'OWNER', sender: owner, avatar: '💼', _gmReason: 'weather',
    subject: 'Our weather calls',
    body: `${poor.length} weather calls at home this month have gone against us: ${_list(words)}. That's money and goodwill we didn't need to lose. I expect better judgment.`,
  }, standing
    ? { yes: { label: ['Own It With the Owner', 'Tell Them It Won\'t Happen Again'], onYes: 'result_option', fields: { _resultOpt: 'owner_own' } }, no: { label: ['Let the Record Speak', 'Say Nothing More'] } }
    : { yes: { label: ['Give the Crew Standing Orders', 'Let the Crew Decide When I Can\'t', 'Standing Orders for the Grounds Crew'], onYes: 'result_option', fields: { _resultOpt: 'wx_standing' } },
        no: { label: ['Own It With the Owner', 'Tell Them It Won\'t Happen Again'], onNo: 'result_option', fields: { _resultOptNo: 'owner_own' } } }, atMs);
}


/**
 * §122.51 (phase 3b) expireGameWeatherDecisions(gameTime, nowMs) — the league clock holds at our first pitch, so a
 * decision during our game (a held start, a delay) reaches its deadline on the game's own clock: by now.
 */
export function expireGameWeatherDecisions(gameTime, nowMs) {
  const st = StateManager.get();
  const due = [...(st.inbox || []).filter(c => !c.resolved), ...(st.scheduledCards || [])]
    .filter(c => c._wxDecision && c._wxGameTime === gameTime && Number.isFinite(c.expiresAtMs) && c.expiresAtMs <= nowMs)
    .sort((a, b) => a.expiresAtMs - b.expiresAtMs);
  const seed = diceSeed(st);
  for (const c of due) withDice(dice(seed, 'expire', c.instanceId, c.expiresAtMs), () => expire(c.instanceId, c.expiresAtMs));
  return due.length;
}


/** §122.56 withdraw a game's cards that don't belong in a weather hold ("drag the infield?"; §122.57 the anthem, a
 *  ceremony on the field, a sponsor on the field) — still to come, or arrived and unanswered. */
export function withdrawNoWeatherHold(gameTime) {
  const hold = (c) => c._noWeatherHold || c._raw?._noWeatherHold || c.cardId === 'ig_grounds_crew';
  const ofGame = (c) => c._gameTime === gameTime || (c._gameTime == null && c.deliverAtMs >= gameTime - 60_000 && c.deliverAtMs <= gameTime + 8 * 3_600_000);
  return _withdrawDayCards(c => hold(c) && ofGame(c));
}


/** §122.57 our game called off: its game-day cards (before first pitch, during the game) are withdrawn — still to come,
 *  or arrived and unanswered — and never counted as dealt. */
export function withdrawGameDayCards(gameTime) {
  return _withdrawDayCards(c => c._gameTime === gameTime && ['pregame', 'ingame'].includes(c._moment));
}


function _withdrawDayCards(pred) {
  const st = StateManager.get();
  const hit = [...(st.inbox || []).filter(c => !c.resolved), ...(st.scheduledCards || [])].filter(pred);
  if (!hit.length) return 0;
  const ids = new Set(hit.map(c => c.instanceId));
  const seen = new Set((st.inbox || []).filter(c => ids.has(c.instanceId)).map(c => c.instanceId));
  StateManager.mutate(s => {
    s.inbox          = (s.inbox || []).filter(c => c.resolved || !ids.has(c.instanceId));
    s.scheduledCards = (s.scheduledCards || []).filter(c => !ids.has(c.instanceId));
    // §122.71 a card the GM already had in Messages still counts toward how often it comes (its gap, its limit):
    // only one that never arrived is taken off the log. (A pregame card seen, then withdrawn with the rainout, came
    // straight back two days later.)
    for (const c of hit) if (!seen.has(c.instanceId)) _unlogDealt(s, c);
  });
  return hit.length;
}


/**
 * §122.57 retimeGameCards(gameTime, { startAt, endT, delays }) — our game's in-game cards, moved onto the game as it
 * is played: the same time into the game (after a held start), pushed past each delay, and withdrawn when the game is
 * over by then. (Planned the day before against the scheduled first pitch; the weather settles it at first pitch.)
 */
export function retimeGameCards(gameTime, { startAt = null, endT = null, delays = [] } = {}) {
  const st = StateManager.get();
  const cards = (st.scheduledCards || []).filter(c => c._gameTime === gameTime && c._moment === 'ingame');
  if (!cards.length || !Number.isFinite(startAt)) return 0;
  const stops = (delays || []).filter(d => Number.isFinite(d.startT) && Number.isFinite(d.endT) && d.startT >= startAt).sort((a, b) => a.startT - b.startT);
  const end = Number.isFinite(endT) ? endT : startAt + 3 * 3_600_000;
  const moved = new Map(), gone = [];
  for (const c of cards) {
    let at = startAt + (c._ingameAt ?? (c.deliverAtMs - gameTime));
    for (const d of stops) if (d.startT <= at) at += d.endT - d.startT;
    if (at > end - 15 * 60_000) gone.push(c);
    else moved.set(c.instanceId, { deliverAtMs: at, expiresAtMs: Math.max(at + 30 * 60_000, end + 30 * 60_000) });
  }
  StateManager.mutate(s => {
    s.scheduledCards = (s.scheduledCards || []).filter(c => !gone.some(g => g.instanceId === c.instanceId))
      .map(c => moved.has(c.instanceId) ? { ...c, ...moved.get(c.instanceId) } : c)
      .sort((a, b) => a.deliverAtMs - b.deliverAtMs);
    for (const c of gone) _unlogDealt(s, c);
  });
  return moved.size + gone.length;
}


/** §122.57 the season-ticket stories (a like question from the crowd during a delay isn't asked the same day). */
export const STH_CARD_IDS = Object.freeze(Object.values(ALL_POOLS).flat().map(e => e?.card || e).filter(d => d?._sth && !d._retired).map(d => d.id));


/** §122.51 withdraw weather cards still parked (not yet arrived) whose key starts with `prefix`, due after `afterMs` (a decision redid the game's weather). */
export function withdrawScheduledWeather(prefix, afterMs) {
  const st = StateManager.get();
  const ids = new Set((st.scheduledCards || []).filter(c => c.tag === 'WEATHER' && String(c._rosterKey || '').startsWith(prefix) && c.deliverAtMs > afterMs).map(c => c.instanceId));
  if (!ids.size) return 0;
  StateManager.mutate(s => { s.scheduledCards = (s.scheduledCards || []).filter(c => !ids.has(c.instanceId)); });
  return ids.size;
}


/** Withdraw unresolved weather cards whose key starts with `prefix` (the game moved or was called off). */
export function withdrawWeatherCards(prefix) {
  return _withdraw(c => c.tag === 'WEATHER' && String(c._rosterKey || '').startsWith(prefix));
}


/** The weather decisions (inside _applyRosterAction). */
export function _applyWeatherAction(action, instance, atMs) {
  const raw = instance._raw || {};
  const dm = action.match(_WX_DECISION);
  if (dm) { _applyWeatherDecision(dm[1], dm[2], instance, atMs); return; }
  if (action === 'wx_hold_starter') {
    // Still tonight's game, not started, both men able: they swap places in the rotation.
    const st = StateManager.get();
    const g = st.schedule?.[st.currentGameIndex || 0];
    const rot = st.userTeam.rotation;
    if (!g || g._committed || g.gameTime !== instance._wxGameTime || (g.plays && g.plays.length) || !rot?.order?.length) return;
    const a = rot.order.indexOf(raw.starterId), b = rot.order.indexOf(raw.altId);
    const alt = st.players[raw.altId];
    if (a < 0 || b < 0 || !alt || !isAvailable(alt) || !starterRested(alt, g.gameTime)) return;
    // Tonight's spot goes to the alternate, the next to the one held; everyone else keeps their order.
    StateManager.mutate(s => {
      const r = s.userTeam.rotation, n = r.order.length, c = r.currentIndex % n;
      const before = [raw.starterId, raw.altId].filter(id => r.order.indexOf(id) < c).length;
      const o = r.order.filter(id => id !== raw.starterId && id !== raw.altId);
      const pos = Math.max(0, c - before);
      o.splice(pos, 0, raw.altId, raw.starterId);
      r.order = o;
      r.currentIndex = pos;
    });
    return;
  }
  if (action === 'wx_bullpen_game') {
    // Game two of that day's doubleheader, if it's still a doubleheader and game two hasn't started.
    const st = StateManager.get();
    const games = (st.schedule || []).filter(g => g.date === instance._wxDate && !g.cancelled).sort((x, y) => x.gameTime - y.gameTime);
    const g2 = games[1];
    const lr = st.players[raw.longId];
    if (games.length < 2 || !g2 || g2._committed || (g2.plays && g2.plays.length) || !lr || !isAvailable(lr) || lr.teamId !== 'user') return;
    StateManager.mutate(s => {
      const x = s.schedule[g2.index];
      if (x) { x.userStarterId = raw.longId; x.keepRotation = true; }
    });
  }
}


function _strainWords(strain) {
  const parts = [];
  if (strain.over > 0.5) parts.push(`payroll is ${formatK(strain.payroll)}, ${Math.round(strain.over)}% over the ${formatK(strain.target)} target`);
  if (strain.projected < 0) parts.push(`at this rate we finish the season ${formatK(-strain.projected)} in the red`);
  if (strain.cpw) parts.push(`we're paying more per win than the league`);
  return parts.length ? parts.join(', and ') : 'the books are tighter than I like';   // (the owner's own words)
}


/** The owner's mood worsened (watching / concerned) — a note in his voice.
 *  r449 §122.349 with what eases him: salary off the payroll, money coming in, or winning (FinanceEngine.patience). */
export function deliverOwnerFinanceCard(stage, strain, atMs) {
  const state = StateManager.get();
  const owner = state.userTeam.ownerName || 'Ownership';
  const concerned = stage === 'concerned';
  const line = _voice(state, stage);
  const strainText = _strainWords(strain);
  const parts = concerned
    ? { said: [line], now: [`Right now ${strainText}.`],
        hold: ['Until the books improve, I won\'t approve adding salary.', 'No new salary gets my approval until this turns around.', 'I\'m not approving any added salary until the books look better.'],
        ease: ['Trimming the payroll would ease my mind, and so would a winning stretch.', 'Salary off the books, or a run of wins, is what would settle me.', 'Get some salary off the payroll, or win, and I\'ll relax.'],
        next: ['If it doesn\'t turn around by the next payday or two, expect me to order a payroll cut.', 'If nothing changes in the next payday or two, I\'ll order a cut myself.', 'Another payday or two like this, and I\'ll be ordering a cut.'] }
    : { said: [line], now: [`Right now ${strainText}.`],
        hold: ['I\'m not asking anything of you yet.', 'There\'s nothing I need from you yet.', 'No orders from me yet.'],
        ease: ['Winning is the best argument you have, and keeping salary in check helps.', 'Win, and watch what you add to the payroll; that keeps me quiet.', 'A winning club and a steady payroll are what keep me happy.'] };
  const out = composeText(state, atMs, { id: `owner_${stage}`, from: 'owner', parts, body: concerned ? '{@said} {@now} {@hold} {@ease} {@next}' : '{@said} {@now} {@hold} {@ease}',
    subject: concerned ? ["I'm concerned about the money", 'The money worries me', 'About the books'] : ["I'm watching the payroll", 'Keeping an eye on the payroll', 'The payroll has my attention'] });
  return _deliverNotice(`owner:${stage}:${state.seasonNum}:${atMs}`, {
    cardId: `owner_${stage}`, tag: 'OWNERSHIP', sender: owner, avatar: '💼', type: concerned ? 'urgent' : 'normal',
    subject: concerned ? "I'm concerned about the money" : "I'm watching the payroll", body: `${line} Right now ${strainText}.`,
    ..._wordsOf(out), preview: line,
    yesLabel: 'Understood', expiresAtMs: atMs + 3 * 86_400_000,
  }, atMs);
}

/**
 * r449 §122.349 a payday with the owner still concerned (his trust slips every one): Finance says so, and what would
 * ease him. No numbers about trust; dollars are fine.
 */
export function deliverOwnerStillConcerned(strain, atMs) {
  const state = StateManager.get();
  const owner = state.userTeam.ownerName || 'Ownership';
  const out = composeText(state, atMs, { id: 'fin_owner_still', from: 'dept:finance', body: '{@still} {@why} {@ease}',
    subject: ['The owner is still watching the money', 'Payday, and the owner is still uneasy', 'Still a worry upstairs'],
    parts: {
      still: [`Payday went out, and ${owner} is still uneasy about the books.`, `Another payday, and the books still have ${owner} worried.`, `${owner} looked at this payday's numbers and is still concerned.`],
      why: [`The worry is the same: ${_strainWords(strain)}.`, `What's bothering ownership: ${_strainWords(strain)}.`, `It comes down to this: ${_strainWords(strain)}.`],
      ease: ['Salary off the payroll, more money coming in, or a winning stretch would ease that, and every payday like this wears on that relationship.',
             'Moving some salary, filling more seats, or winning would help, and each payday like this costs us goodwill upstairs.',
             'What helps: less payroll, more revenue, or wins. Each payday that looks like this one wears on ownership\'s patience.'],
    } });
  if (!out) return null;
  return _deliverNotice(`fin:owner-still:${state.seasonNum}:${atMs}`, {
    cardId: 'fin_owner_still', tag: 'FINANCE', sender: 'Finance', avatar: '💵', type: 'normal',
    ..._wordsOf(out), preview: out.subject,
    yesLabel: 'Understood', expiresAtMs: atMs + 3 * 86_400_000,
  }, atMs);
}

/**
 * The owner orders cuts: move a contract (named) by the next payday. §122 two
 * ways to meet it — the front office finds a taker (a salary dump: the player
 * for nothing back but the savings), or we release the player (waivers: the
 * salary is off the payroll at once). No — the owner remembers.
 */
export function deliverOwnerCutOrder(playerId, amountK, atMs) {
  const state = StateManager.get();
  const p = state.players[playerId];
  const order = state.userTeam.finances?.owner?.order;
  if (!p || !order) return null;
  const owner = state.userTeam.ownerName || 'Ownership';
  const due = When.untilDay(order.dueAt, atMs);   // r149 relative
  const line = _voice(state, 'concerned');
  return _deliverAt(_rosterCard(state, {
    cardId: 'owner_cut_order', tag: 'OWNERSHIP', sender: 'Front Office', relay: owner, avatar: '💼', type: 'urgent',
    _rosterKey: `owner:order:${state.seasonNum}:${order.dueAt}`, _targetPlayerId: playerId,
    // r317 §122.212 the front office's words through the season's memory (composeText); the facts in every version
    ...(_wordsOf(composeText(state, atMs, { id: 'owner_cut_order', from: 'dept:front_office', body: `${owner} sent word this morning: "${line}" {@ask} {@which} {@ways} {@stakes}${state.ownerJudge?.money?.warnedMs ? ' {@last}' : ''}`,   // r448 §122.348 after the warning: what keeping it means
      subject: [`${owner} wants ${formatK(amountK)} off the payroll`, `A payroll cut: ${formatK(amountK)}`, `${owner}'s order: ${formatK(amountK)} off the payroll`, `${formatK(amountK)} off the payroll, by order`],
      preview: [`${owner} sent word: "${line}" Due ${due.startsWith('in ') ? due : `by ${due}`}.`, `${formatK(amountK)} off the payroll, due ${due.startsWith('in ') ? due : `by ${due}`}.`, `Ownership wants ${formatK(amountK)} cut.`],
      parts: {
        ask: [`Ownership wants ${formatK(amountK)} a year off the payroll by the payday ${due === 'today' || due === 'tomorrow' || due.startsWith('in ') ? due : `on ${due}`}.`,
              `The order is ${formatK(amountK)} a year off the payroll, due by the payday ${due === 'today' || due === 'tomorrow' || due.startsWith('in ') ? due : `on ${due}`}.`,
              `They want ${formatK(amountK)} a year gone from the payroll by the payday ${due === 'today' || due === 'tomorrow' || due.startsWith('in ') ? due : `on ${due}`}.`],
        which: [`The obvious contract is ${_who(p)}, at ${formatK(p.contractSalary)} a year.`, `The contract that fits is ${_who(p)}'s: ${formatK(p.contractSalary)} a year.`, `${_who(p)}, at ${formatK(p.contractSalary)} a year, is the obvious one.`],
        ways: [`We can find a club to take it — it's a salary dump, nothing much comes back but the savings — or release the player: waivers, and the salary comes off the payroll at once.`,
               `A club could take it as a salary dump (little comes back but the savings), or we release the player through waivers and the salary is off at once.`,
               `Either another club takes it in a salary dump, with nothing much back, or we put the player on waivers and the salary comes off right away.`],
        stakes: [`Or tell ownership we're keeping that contract and take the hit with them. Missing the deadline costs their trust and shrinks next season's payroll target.`,
                 `Keeping the contract is also an answer, and ownership will hold it against us: a missed deadline costs their trust and next season's payroll target.`,
                 `Or we keep it and take the heat; missing the deadline costs ownership's trust and shrinks next season's payroll target.`],
        ...(state.ownerJudge?.money?.warnedMs ? { last: [`This time it's more than trust: ${owner} already warned you, and another missed order ends your job.`,
                 `Remember the warning: if this order is missed too, ${owner} makes a change at GM.`,
                 `After the last warning, missing this one costs you the job.`] } : {}),
      } })) || { subject: `${owner} wants ${formatK(amountK)} off the payroll`, preview: `Due ${due}.`, body: `${owner} sent word this morning: "${line}" Ownership wants ${formatK(amountK)} a year off the payroll.` }),
    _choices: [
      { key: 'dump', label: `Move ${p.name} to another club`, sub: 'A salary dump: the contract goes, nothing much comes back' },
      { key: 'release', label: `Release ${p.name}`, sub: `Waivers: ${formatK(p.contractSalary)} a year off at once; any club can claim` },
    ],
    yesLabel: `Move ${p.name}`, noLabel: `Keep ${p.name}`,
    autoResolve: 'no', expiresAtMs: order.dueAt,
    _raw: { onYes: 'fin_dump_yes', onNo: 'fin_dump_no', onAuto: 'fin_dump_no' },
  }), atMs);
}


/** The cut order came due — met or missed. */
export function deliverOwnerOrderResult(result, atMs) {
  const state = StateManager.get();
  const owner = state.userTeam.ownerName || 'Ownership';
  const send = (key, fields, at, choices) => {
    if (!choices) return _deliverNotice(key, fields, at);
    const { noLabel, _result, yesLabel, ...rest } = fields;
    return _deliverResult(key, rest, choices, at);
  };
  return send(`owner:orderResult:${state.seasonNum}:${result.dueAt}`, {
    cardId: result.met ? 'owner_order_met' : 'owner_order_missed', tag: 'OWNERSHIP', sender: owner, avatar: '💼',
    type: result.met ? 'good' : 'urgent',
    // r317 §122.212 the owner's words through the season's memory (composeText)
    ...(_wordsOf(composeText(state, atMs, { id: result.met ? 'owner_order_met' : 'owner_order_missed', from: 'owner', body: result.warned ? '{@said}{@warn}' : '{@said}',   // r448 §122.348 the first missed order is a warning
      subject: result.met ? ['Thank you for the payroll cut', 'The payroll cut, done', 'You delivered on the payroll'] : ["The payroll wasn't cut", 'The payroll cut didn\'t happen', 'About the payroll cut'],
      preview: result.met ? [`${formatK(result.cutK)} off the payroll, as I asked…`, `Payroll down ${formatK(result.cutK)}…`, 'You made the cut…']
                          : [`I asked for ${formatK(result.amountK)} off the payroll. It didn't happen…`, `${formatK(result.amountK)} asked, and not delivered…`, 'The cut didn\'t happen…'],
      parts: { said: result.met ? [
        `Payroll came down ${formatK(result.cutK)}, as I asked. I appreciate it — and I remember who delivered.`,
        `You took ${formatK(result.cutK)} off the payroll, as I asked. That's noted, and appreciated.`,
        `${formatK(result.cutK)} off the payroll. Thank you; I won't forget who made it happen.`,
        `The books look better: ${formatK(result.cutK)} lighter on the payroll. Well done.`,
      ] : [
        `I asked for ${formatK(result.amountK)} off the payroll and got ${formatK(Math.max(0, result.cutK))}. You've lost a good deal of my trust, and next season's payroll target will be smaller for it.`,
        `${formatK(result.amountK)} was the order; ${formatK(Math.max(0, result.cutK))} came off. That costs you my trust, and next season's payroll target shrinks because of it.`,
        `I wanted ${formatK(result.amountK)} gone from the payroll. I got ${formatK(Math.max(0, result.cutK))}. My trust in you is down, and next season's payroll target will be smaller.`,
        // r333 §122.234 more ways to say it (two missed orders in one season read 62% alike)
        `The deadline came and went: ${formatK(Math.max(0, result.cutK))} cut against the ${formatK(result.amountK)} I ordered. Expect a smaller payroll target next season, and less trust from me.`,
        `When I order a cut, I expect it made. ${formatK(result.amountK)} ordered, ${formatK(Math.max(0, result.cutK))} done. Next season's target comes down, and so does my faith in this front office.`,
      ], ...(result.warned ? { warn: MONEY_WARN } : {}) } })) || { subject: result.met ? 'Thank you for the payroll cut' : "The payroll wasn't cut", preview: '', body: result.met ? `Payroll came down ${formatK(result.cutK)}.` : `I asked for ${formatK(result.amountK)} off the payroll and got ${formatK(Math.max(0, result.cutK))}.` }),
    yesLabel: 'Understood', expiresAtMs: atMs + 3 * 86_400_000,
    // r331 §122.232 missed: show the owner a plan for next season (some trust back), or stand by the roster (the record
    // answers for it: a winning one earns a little back, a losing one costs more)
    ...(result.met ? {} : { noLabel: 'x', _result: true }),
  }, atMs, result.met ? null : { yes: { label: ['Show the Owner a Plan', 'A Plan for Next Season\'s Payroll', 'Put a Plan in Writing'], onYes: 'result_option', fields: { _resultOpt: 'owner_plan' } },
                                no: { label: ['Stand by the Roster', 'Let the Record Answer', 'Defend the Payroll'], onNo: 'result_option', fields: { _resultOptNo: 'owner_stand' } } });
}


/**
 * r334 §122.235 too late in the season for a cut (OWNER_CUT_LATE_SHARE): no contract to move, the owner takes it out of
 * next season's payroll target instead (once a season). The same answer as a missed order: a plan, or stand by the roster.
 */
export function deliverOwnerLateCut(strain, atMs) {
  const state = StateManager.get();
  const owner = state.userTeam.ownerName || 'Ownership';
  const pct = Math.round(OWNER_ORDER_TARGET_PENALTY * 100);
  const where = _strainWords(strain);
  return _deliverResult(`owner:lateCut:${state.seasonNum}`, {
    cardId: 'owner_late_cut', tag: 'OWNERSHIP', sender: owner, avatar: '💼', type: 'urgent',
    ...(_wordsOf(composeText(state, atMs, { id: 'owner_late_cut', from: 'owner', body: '{@where} {@late} {@cost}',
      subject: ['Next season\'s payroll target', 'The payroll, next season', 'Too late to cut this year'],
      preview: ['It\'s too late to cut this season…', 'Next season\'s target comes down…', 'The books, and next season…'],
      parts: {
        where: [`Right now ${where}.`, `Look at the books: ${where}.`, `Where we stand: ${where}.`],
        late: ['It\'s too late in the season for moving a contract to save much.', 'Moving a contract this late wouldn\'t save enough to matter.', 'There isn\'t enough season left for a cut to help.'],
        cost: [`So it comes out of next season instead: the payroll target will be ${pct}% smaller.`, `Next season's payroll target will be ${pct}% smaller for it.`, `I'm taking ${pct}% off next season's payroll target.`],
      } })) || { subject: 'Next season\'s payroll target', preview: '', body: `Right now ${where}. Next season's payroll target will be ${pct}% smaller.` }),
    expiresAtMs: atMs + 3 * 86_400_000, _gmReason: 'money',
  }, { yes: { label: ['Show the Owner a Plan', 'A Plan for Next Season\'s Payroll', 'Put a Plan in Writing'], onYes: 'result_option', fields: { _resultOpt: 'owner_plan' } },
       no: { label: ['Stand by the Roster', 'Let the Record Answer', 'Defend the Payroll'], onNo: 'result_option', fields: { _resultOptNo: 'owner_stand' } } }, atMs);
}


/** The cut-order decision (inside _applyRosterAction). */
export function _applyFinanceAction(action, instance, atMs) {
  if (action === 'fin_call_club') { _callClubAboutSalary(instance, atMs); return; }
  if (action !== 'fin_dump_yes' && action !== 'fin_release') return;   // keeping the contract: the order stands, the owner decides at the deadline
  const st = StateManager.get();
  const pid = instance._targetPlayerId;
  const p = st.players[pid];
  if (!p || p.teamId !== 'user' || !(st.userTeam.rosterIds || []).includes(pid)) return;
  if (action === 'fin_release' || instance._pick === 'release') {   // §122 waivers: the salary is off at once
    StateManager.mutate(s => { dropPlayer(s, pid, 'user', atMs, { reason: 'payroll' }); });
    const rec = reconcileRoster(StateManager.get(), 'user');
    StateManager.mutate(s => applyRosterMutation(s, rec));
    return;
  }
  // The taker (§78.5): the club whose owner has the most payroll room for him.
  const taker = [...(st.leagueTeams || [])]
    .map(t => ({ t, room: Finance.payrollRoom(st, t.id) }))
    .filter(x => x.room >= (p.contractSalary || 0))
    .sort((a, b) => b.room - a.room)[0]?.t;
  if (!taker) {
    // §122 no taker: releasing is still on the table.
    const key = `owner:noTaker:${instance.instanceId}`;
    if (!_cardsWithKey(st, key).length) _deliverAt(_rosterCard(st, {
      cardId: 'owner_no_taker', tag: 'OWNERSHIP', sender: 'Scouting', avatar: '📞', type: 'urgent',
      _rosterKey: key, _targetPlayerId: pid,
      subject: `No club can take ${p.name}'s contract`,
      preview: `We called around — nobody has ${formatK(p.contractSalary || 0)} of room right now. Release ${p.name}?`,
      body: `We called every club about ${p.name} (${formatK(p.contractSalary || 0)} a year). Nobody's owner has the payroll room for that contract right now. `
          + `We can still release the player: waivers, and the salary comes off the payroll at once (any club can put in a claim over the next 72 hours). Or keep the contract, and the payroll has to come down another way.`,
      yesLabel: `Release ${p.name}`, noLabel: `Keep ${p.name}`,
      autoResolve: 'no', expiresAtMs: st.userTeam.finances?.owner?.order?.dueAt || atMs + 2 * 86_400_000,
      _raw: { onYes: 'fin_release', onNo: 'fin_dump_no', onAuto: 'fin_dump_no' },
    }), atMs);
    return;
  }
  StateManager.mutate(s => {
    s.transactions = [...(s.transactions || []), queueTrade({ incomingIds: [], outgoingIds: [pid] }, taker.id, atMs)];
  });
}


/**
 * §83 we call a club whose owner is cutting payroll: if it has a deal we and
 * both owners can live with, its offer comes in; if not, word comes back.
 */
function _callClubAboutSalary(instance, atMs) {
  const st = StateManager.get();
  const team = (st.leagueTeams || []).find(t => t.id === instance._aboutTeamId);
  if (_salaryCallOffer(st, team, atMs)) return;
  _deliverWatchCard(`fin:called:${instance.instanceId}`, {
    subject: `${team?.name || 'The club'} — nothing that fits`,
    preview: 'We made the call. Nothing on their roster works for both sides right now.',
    body: `We talked to ${team?.name || 'them'} about their payroll. Nothing they are willing to move fits what we need and what our owner will carry right now.`,
    spec: { type: 'club', teamId: team?.id || null }, what: `a deal with ${team?.name || 'them'}`,
    atMs: atMs + 3 * 3600_000, cardId: 'fin_called_back',
  });
}


/**
 * §91 a club cutting payroll offers the biggest salary it can move that
 * would start for us, in a deal that takes money off its books. True when an
 * offer went out.
 */
export function _salaryCallOffer(st, team, atMs, { intro = null } = {}) {
  const cands = !team || !tradeWindow(st).open ? [] : (team.rosterIds || []).map(id => st.players[id])
    .filter(p => LeagueTrades.movable(p, atMs, st) && Finance.isPaid(p) && wouldStart(p, st, 'user'))
    .sort((a, b) => (b.contractSalary || 0) - (a.contractSalary || 0)).slice(0, 5);
  for (const p of cands) {
    const a = LeagueTrades.askingOffer(st, team.id, p.id, atMs, { premium: false, shedK: Math.round((p.contractSalary || 0) * 0.5) });
    if (!a) continue;
    const offer = LeagueTrades.userOffer(a.deal);
    if (!_offerCanGo(st, offer, team.id, atMs)) continue;
    deliverTradeOffer(offer, team.id, {
      kind: 'sell', room: a.room, subject: `${team.name}: ${p.name} is available`,
      intro: intro || ((who) => `${team.name} called back about the conversation we started: ${who} is available, and they need the payroll room.`),
      atMs: atMs + (2 + eventRand() * 3) * 3600_000,
    });
    return true;
  }
  return false;
}


/**
 * r443 §122.343 The groundskeeper's offer is written as it arrives (the release funnel, Rebuild.rebuildDue): the forecast
 * then, the price from it. The first draft was written when the game came into the lead (FIELD_CARE.prep.leadH ahead), and
 * the offer may land hours later: a forecast of 100% in the message over a 20% one on the radar (the audit's 46).
 * If the forecast has cleared and the field is dry, the offer is no longer one: the groundskeeper says so (a thank-you,
 * no cost), never a silence and never a number that isn't the radar's.
 */
export function rebuildFieldPrep(state, card, atMs) {
  const pi = card._prepInfo;
  const g = pi && (state.schedule || []).find(x => x.gameTime === pi.gameTime && x.isHome);
  if (!g || g._committed || g.cancelled) return card;
  const ctx = weatherContext(state);
  let fc, wetIn = 0;
  try {
    fc = forecastForGame(ctx, atMs, g);
    const park = ctx.map.parks.user;
    wetIn = park ? rainTotal(ctx, park.x, park.y, atMs - 24 * _H, atMs, 30) : 0;
  } catch { return card; }
  const still = fc.chance >= FIELD_CARE.prep.minChance || wetIn >= FIELD_CARE.prep.wetIn;
  if (still) {
    const costK = Math.max(1, prepCostK(fc.chance, wetIn) - (pi.walked ? DAY_REPORT.walkOffK : 0));
    const fresh = _fieldPrepCard(state, { ...pi, chance: fc.chance, kind: fc.kind, label: fc.label, wetIn, costK }, atMs);
    const { subject, preview, body, yesLabel, noLabel, yesMsg, noMsg, _fieldCostK, _raw } = fresh;
    return { ...card, subject, preview, body, yesLabel, noLabel, yesMsg, noMsg, _fieldCostK, _raw, _rebuilt: true };
  }
  const opp = pi.opp || 'visiting', pct = _wxPct(fc.chance);
  const pick = (k, xs) => say(xs, staffTone(state, 'groundskeeper'), wordsFor(state, `wx:field-clear:${pi.gameTime}:${k}`));
  const fp = _pitchAt(pi.gameTime, atMs);
  return { ...card, _rebuilt: true,
    subject: pick('s', [`The forecast cleared for the ${opp} game`, `The ${opp} game looks dry now`, `No extra crew needed for the ${opp} game`]),
    preview: pick('p', [`Down to ${pct} chance of rain. The regular crew has it.`, `${pct} chance now, and the field is dry. No extra crew.`, `The rain has moved off: ${pct}. The regular crew will do.`]),
    body: [pick('a', [`The forecast for the ${opp} game (first pitch ${fp}) has come down to a ${pct} chance of rain, and the field is dry.`,
                      `The ${opp} game (${fp}) is down to a ${pct} chance of rain now, and the field is dry.`,
                      `The rain that was in the forecast for the ${opp} game (${fp}) has backed off to ${pct}, and the field is dry.`]),
           pick('b', [`I won't ask you for the extra crew. The regular crew has it covered.`, `No need for the extra crew; the regular crew has this.`, `The extra crew isn't needed: the regular crew can handle it.`]),
           pick('c', [`If that changes before the game, you'll hear from me.`, `I'll tell you if the radar turns.`, `I'm watching it, and I'll write if it turns.`])].join(' '),
    yesLabel: 'Thank You', noLabel: null, autoResolve: 'skip', _noRec: true, _fieldCostK: 0, _raw: { onYes: null, onNo: null },
    yesMsg: pick('y', ['Glad to hear it.', 'Good. The field is ready.', 'Thanks. We\'re set.']), noMsg: null };
}
