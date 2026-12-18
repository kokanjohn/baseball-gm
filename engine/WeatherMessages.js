/**
 * engine/WeatherMessages.js
 * §122.51 (phase 3) The grounds crew's messages about a home game's weather:
 * which moments of the game's weather story (GameWeatherStory) become a
 * message, and the words. Pure: the story's events and a few facts about the
 * game in, messages out. The clock (GameEngine) delivers them at their moments.
 *
 * What gets told: any change to the start is always told (the GM's rule), and
 * so is every delay, restart, call and crew problem. The rest (the tarp on and
 * off with the start unaffected, a change in the chance alone, a heads-up, a
 * late watch, "we're under way") is told most of the time, not always, so a
 * game day carries a believable number of messages and never a flood: each
 * moment once, at most two cover-ups told before the game.
 *
 * Words: plain and short, the crew's own voice; times are clock times (an
 * estimate is a time — the GM's call, §122.51); last names only; no explainer.
 */

import { hash01 } from './WeatherNoise.js';

const MUST = new Set(['outlook', 'start_delayed', 'start_estimate', 'start_on_time', 'start_doubt', 'crew_trouble',
                      'delay', 'resume_estimate', 'resumed', 'called', 'clearing',
                      'gap', 'calloff_ask']);   // (phase 3b: moments that are decisions at home)
/** r328 §122.228 a home moment that must be told: it brings the day's report, or comes on its own once that's answered. */
// (r333 §122.234 and a first pitch that came five minutes or more late: when no hold was told, it's the only word of it)
export const mustTell = (kind, e = null) => MUST.has(kind) || (kind === 'first_pitch' && (e?.lateMin ?? 0) >= 5);
const OPTIONAL_KEEP = 0.7;   // an optional moment is told this often
const URGENT_BEFORE_MIN = 120;   // from this long before first pitch, a message gets past quiet hours

const _t = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const _what = (wx) => (wx === 'storms' ? 'storms' : wx === 'snow' ? 'snow' : wx === 'mix' ? 'sleet and snow' : 'rain');
const _cap = (s) => s[0].toUpperCase() + s.slice(1);
const _mins = (n) => (n >= 60 ? `${Math.floor(n / 60)} hr${n % 60 ? ` ${n % 60} min` : ''}` : `${n} min`);
const _ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const _pick = (seed, id, opts) => opts[Math.floor(hash01(seed, 7501, _h(id)) * opts.length)];
function _h(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

/**
 * pickTold(events, seed) — the story's moments that become messages (home game).
 * The postponement is the schedule's own message (GameEngine._postponeGame), not the story's.
 */
export function pickTold(events, seed) {
  let tarps = 0;
  return events.filter(e => {
    if (e.kind === 'postponed') return false;
    if (mustTell(e.kind, e)) return true;
    if ((e.kind === 'tarp_on' || e.kind === 'tarp_off') && !e.inGame) {
      if (e.estStart != null) return true;   // (the start rides on it)
      if (e.kind === 'tarp_on' && ++tarps > 2) return false;
    }
    if (e.kind === 'tarp_on' && e.inGame) return false;   // (the delay message says it)
    if (e.kind === 'tarp_off' && e.inGame && e.estResume != null) return true;
    if (e.kind === 'update' && e.proj !== e.prevProj) return true;
    return hash01(seed, 7502, _h(e.id)) < OPTIONAL_KEEP;
  });
}

/**
 * crewMessage(e, game) → { subject, preview, body, urgent } — the words for one moment.
 * game: { gameTime, opp (club name), seed, delays? (the sim's, for the inning: [{ startT, inning, half }]),
 *         ruling? (the sim's: { outcome: 'final'|'suspended', innings }) }
 */
export function crewMessage(e, game) {
  const g = game, est = e.estStart ?? e.estResume;
  const at = (ms) => _t(ms);
  const urgent = e.at >= g.gameTime - URGENT_BEFORE_MIN * 60_000;
  const vs = g.opp ? ` against the ${g.opp}` : '';
  let np = 0;   // (r307 each pick its own draw: the subject and the body don't move together)
  const pick = (opts) => _pick(g.seed, np++ ? `${e.id}:${np}` : e.id, opts);
  const inningOf = () => {
    const d = (g.delays || []).find(x => x.startT === e.at);
    return d?.inning ? `${d.half === 'TOP' ? 'the top of' : d.half === 'BOT' ? 'the bottom of' : ''} the ${_ord(d.inning)}`.replace(/^ /, '') : null;
  };
  let subject, body;
  switch (e.kind) {
    case 'outlook': {
      const w = _what(e.wx);
      // r317 §122.212 the season's most frequent crew message: more ways to say each piece (the facts in every one)
      const start = e.proj === 'doubt' ? pick(['As it looks now, we may not get this one in.', 'Right now I don\'t like our chances of playing.', 'We may not get this one in.'])
        : e.proj === 'delayed' && e.estStart ? pick([`As it looks now, first pitch could slip to about ${at(e.estStart)}.`, `First pitch might slide to around ${at(e.estStart)}.`, `We could be looking at a ${at(e.estStart)} start.`])
        : pick(['As it looks now, we start on time.', 'I expect we start on time.', 'It shouldn\'t touch the start.', 'We should go on schedule.']);
      if (e.field) {
        subject = e.field === 'snow' ? 'Snow on the field' : 'A soaked field';
        body = `${e.field === 'snow' ? 'Snow is covering the field' : 'The field took a lot of rain'} ahead of today's game${vs}. ${start}`;
        break;
      }
      subject = pick([`${_cap(w)} in the forecast today`, `Keeping an eye on the ${w}`, `${_cap(w)} on the radar`, `Today's ${w}`, `Watching the ${w}`]);
      const ch = e.chance != null ? e.chance : null;
      body = pick([
        `The radar has ${w} reaching us around ${at(e.rainAt)}${ch != null ? `, with a ${ch}% chance during the game${vs}` : ''}.`,
        `There's ${w} due here about ${at(e.rainAt)}${ch != null ? `. The chance of it during the game${vs}: ${ch}%` : ''}.`,
        `${_cap(w)} should get here around ${at(e.rainAt)}${ch != null ? `, a ${ch}% chance it hits during the game${vs}` : ''}.`,
        `I'm watching ${w} on the radar, here by about ${at(e.rainAt)}${ch != null ? `; ${ch}% it reaches us during the game${vs}` : ''}.`,
      ]) + ` ${start}`;
      break;
    }
    case 'update': {
      const worse = (e.proj === 'doubt') || (e.proj === 'delayed' && e.prevProj === 'ontime') || (e.chance ?? 0) > (e.prevChance ?? 0);
      subject = worse ? pick(['The forecast is getting worse', 'The radar looks worse', 'Worse news on the weather']) : pick(['The forecast is improving', 'The radar looks better', 'Better news on the weather']);
      const start = e.proj === 'doubt' ? pick(['Right now I don\'t see a window to get this one in.', 'I don\'t see a window right now.'])
        : e.proj === 'delayed' && e.estStart ? pick([`It could push first pitch to about ${at(e.estStart)}.`, `First pitch might move to around ${at(e.estStart)}.`])
        : pick(['We should start on time.', 'The start looks safe.', 'We should go on time.']);
      body = `${e.chance != null ? `Now a ${e.chance}% chance of rain during the game (was ${e.prevChance}%). ` : ''}${e.rainAt ? `The radar has it here around ${at(e.rainAt)}. ` : ''}${start}`;
      break;
    }
    case 'clearing':
      subject = pick(['The rain is missing us', 'Looks dry for the game', 'The rain is passing by', 'Dry, it looks like']);
      body = pick(['The rain on the radar is sliding past.', 'That band is going north of us.', 'The rain is tracking away from the park.', 'It looks like the rain misses us.'])
           + `${e.chance != null ? pick([` Down to a ${e.chance}% chance during the game.`, ` The chance during the game is down to ${e.chance}%.`]) : ''} ` + pick(['We should be fine.', 'We\'re in good shape.', 'No problem for the game.']);
      break;
    case 'tarp_on':
      // r307 §122.201 more ways to say it (the facts kept: why, and the estimate)
      subject = pick(['The tarp is on', 'Tarp on the field', 'Under the tarp', 'Covering the field', 'The tarp is out']);
      body = `${e.reason === 'lightning' ? pick(['Lightning in the area', 'Lightning nearby', 'There\'s lightning close by']) : pick(['Rain is here', 'The rain arrived', 'It\'s raining', 'It started coming down'])}${pick([', so the tarp is on the field.', '. The tarp is on.', ', and we\'ve covered the field.', '. We have the field covered.'])}`
           + `${e.estStart ? pick([` We're looking at about ${at(e.estStart)} for first pitch.`, ` First pitch is looking like ${at(e.estStart)}.`]) : ''}`;
      break;
    case 'tarp_off':
      subject = pick(['The tarp is coming off', 'Pulling the tarp', 'The rain has passed']);
      if (e.inGame) { body = `${pick(['The rain has moved through.', 'The rain is gone.', 'It\'s cleared out.'])} We'll have the field ready${est ? ` and play going by about ${at(est)}` : ' soon'}.`; break; }
      body = `${pick(['The rain has moved through.', 'The rain is gone.', 'It\'s cleared out.'])} `
           + (e.estStart ? `The field will be ready for a first pitch around ${at(e.estStart)}.` : 'The field will be ready for first pitch.');
      break;
    case 'crew_trouble':
      subject = 'The field is taking longer';
      body = `${pick(['There was more water under the tarp than we figured.', 'We\'re having trouble with the tarp.', 'The infield needs more work than we planned.'])}`
           + ` Another ${e.mins} minutes or so.${est ? ` ${e.inGame ? 'Play' : 'First pitch'} now about ${at(est)}.` : ''}`;
      break;
    case 'start_delayed':
      subject = pick([`First pitch delayed: about ${at(e.estStart)}`, `A late start: about ${at(e.estStart)}`, `First pitch around ${at(e.estStart)}`]);
      body = pick([`We won't start on time${vs}. Estimated first pitch: ${at(e.estStart)}.`, `We're not starting on time${vs}. Look for first pitch around ${at(e.estStart)}.`,
                   `No on-time start${vs}. Our best estimate for first pitch: ${at(e.estStart)}.`, `The start${vs} is pushed back. We're aiming for about ${at(e.estStart)}.`,
                   `We'll be late getting going${vs}: first pitch around ${at(e.estStart)}, as it looks now.`]);
      break;
    case 'start_estimate': {
      const later = e.estStart > e.prevEst;
      subject = `New estimate: first pitch ${at(e.estStart)}`;
      body = later ? `It's taking longer than we figured. Now looking at ${at(e.estStart)} (was ${at(e.prevEst)}).`
                   : `Better than we figured. Now looking at ${at(e.estStart)} (was ${at(e.prevEst)}).`;
      break;
    }
    case 'start_on_time':
      subject = pick(['Back on schedule', 'On time after all']);
      body = pick([`We'll start on time after all${vs}.`, `Good news: we'll start on time${vs}.`]);
      break;
    case 'start_doubt':
      subject = pick(['This one is in doubt', 'Today\'s game is in doubt', 'We may not play today']);
      body = pick(['The radar doesn\'t show a window. We may not get this game in.', 'I don\'t see a break on the radar. This one may not happen.', 'No window on the radar. We might not get this one in.']);
      break;
    case 'first_pitch':
      subject = pick(['We\'re under way', 'First pitch is in', 'Play ball']);
      body = pick([`First pitch went at ${at(e.at)}, ${_mins(e.lateMin)} late.`, `We got going at ${at(e.at)}, ${_mins(e.lateMin)} late.`]);
      break;
    case 'heads_up':
      subject = pick(['Rain on the way', 'Weather coming in', 'Here it comes', 'Rain close']);
      body = `${pick(['Rain is', 'The weather is', 'The band is'])} about ${Math.max(5, Math.round((e.eta - e.at) / 60_000))} minutes out. ${pick(['Expect the tarp.', 'The crew is ready with the tarp.', 'We\'ll have the tarp out.'])}`;
      break;
    case 'delay': {
      const inn = inningOf();
      const kindW = e.reason === 'lightning' ? 'Lightning' : e.reason === 'snow' ? 'Snow' : 'Rain';
      subject = pick([`${kindW} delay`, `A ${kindW.toLowerCase()} delay${inn ? ` in ${inn}` : ''}`, `Stopped for ${kindW === 'Lightning' ? 'lightning' : kindW === 'Snow' ? 'snow' : 'rain'}`]);
      body = `${pick([`Play is stopped${inn ? ` in ${inn}` : ''} and the tarp is on.`, `We've stopped${inn ? ` in ${inn}` : ''}, and the tarp is on.`, `The umpires stopped it${inn ? ` in ${inn}` : ''}. The tarp's out.`])}`
           + `${e.estResume ? pick([` We're estimating play resumes around ${at(e.estResume)}.`, ` Our estimate for play to resume: ${at(e.estResume)}.`]) : pick([' No window on the radar yet.', ' The radar doesn\'t show a window yet.'])}`;
      break;
    }
    case 'resume_estimate': {
      const later = e.prevEst == null || e.estResume > e.prevEst;
      subject = `Delay update: about ${at(e.estResume)}`;
      body = later ? `It's lasting longer than we figured. Play now about ${at(e.estResume)}${e.prevEst ? ` (was ${at(e.prevEst)})` : ''}.`
                   : `Better than we figured. Play now about ${at(e.estResume)} (was ${at(e.prevEst)}).`;
      break;
    }
    case 'resumed':
      subject = pick(['Play resumes', 'Back to baseball', 'We\'re playing again']);
      body = pick([`Back on the field after ${_mins(e.mins)}.`, `We're back on the field after ${_mins(e.mins)}.`]);
      break;
    case 'called': {
      const r = g.ruling;
      subject = r?.outcome === 'suspended' ? 'The game is suspended' : 'The game has been called';
      body = r?.outcome === 'suspended' ? 'There\'s no window to finish tonight. It will be completed later.'
           : `There's no window to finish.${r?.innings ? ` It goes in the books after ${r.innings} innings.` : ''}`;
      break;
    }
    case 'late_watch':
      subject = pick(['More rain late', 'Another band later']);
      body = pick([`More rain is on the radar for around ${at(e.eta)}. If this one runs long, we may see the tarp again.`, `There's another band on the radar for around ${at(e.eta)}. A long game could see the tarp again.`]);
      break;
    default:
      return null;
  }
  return { subject, preview: body.length > 140 ? `${body.slice(0, 137)}…` : body, body, urgent };
}

/** The postponement, in the crew's words: why, and where the game went. */
export function postponedMessage({ reason, calledBy, makeup, spring, cancelled }) {
  const why = reason === 'lightning' ? 'storms' : reason === 'snow' ? 'snow' : reason === 'wet field' ? 'a soaked field' : 'rain';
  const how = calledBy === 'forecast' ? `With ${why} coming, today's game is off.`
    : calledBy === 'field' ? `The field can't be played on: ${why}.` : `We couldn't get the game in: ${why}.`;
  const then = spring || cancelled ? 'It won\'t be made up.' : makeup ? `It's made up ${makeup}.` : '';
  return { subject: 'Today\'s game is postponed', body: `${how} ${then}`.trim(), urgent: true };
}

/**
 * §122.51 (phase 3b) decisionWords(kind, e, game) — the words for a decision that stands in for a moment:
 *   bp      — the morning look, with rain due during batting practice (e: the outlook)
 *   calloff — the forecast shows no game (e: { chance })
 *   comps   — the crowd during a long wait: free food and drink, the stands open, or closed (e: { waitMin, inGame }, game.costK)
 *   sth     — a season-ticket holder wants a credit after the delay (game.costK)
 *   raincheck — a game called official before nine: rain checks for the crowd? (e: { innings }, game.costK)
 *   booth   — the TV booth wants a player during a delay (e: { player }, game.revenueK)
 *   antics  — the manager asks the GM's blessing: players entertaining the crowd (game.manager)
 *   hands   — the field running long (e: the crew_trouble moment, game.costK)
 *   rain    — a held start that could go ahead in light rain (e: the gap moment)
 * → { subject, body, yesLabel, noLabel, yesMsg, noMsg, sender? }
 */
/** r408 §122.306 a line on the last call of this kind (null: none yet, or not known yet). Reference only: the sky is the radar's. */
function lastWords(kind, last, pick) {
  if (!last) return null;
  const L = {
    calloff: last.choice === 'yes'
      ? { rained: ['Last time we called one early, the rain came as forecast.', 'The last early call was the right one: it rained through the game.'],
          cleared: ['Last time we called one early, the rain held off.', 'The last time we called one early, it stayed mostly dry.'] }[last.went]
      : { got_in: ['Last time we waited it out, we got the game in.', 'The last time we waited, the game got in.'],
          long_delay: ['Last time we waited it out, we got it in after a long delay.', 'The last time we waited, the crowd sat through a long delay before we got it in.'],
          shortened: ['Last time we waited it out, the game was called early.', 'The last time we waited, the rain cut the game short.'],
          lost: ['Last time we waited it out, the game was lost anyway, with the fans already in.', 'The last time we waited, we lost the game anyway after the gates opened.'] }[last.went],
    comps: { free: ['Last time we put out free food and drink.', 'Last time the food and drink were on us.'],
             sell: ['Last time we kept the stands open and selling.', 'Last time the stands stayed open and selling.'],
             close: ['Last time we closed the stands.', 'Last time the stands closed for the wait.'] }[last.pick || (last.choice === 'yes' ? 'free' : 'close')],
    sth: last.choice === 'yes' ? ['Last time we gave the credit.', 'The last one who asked got the credit.'] : ['Last time we said no to a credit.', 'The last one who asked went without a credit.'],
    raincheck: last.choice === 'yes' ? ['Last time we honored the tickets.', 'Last time the tickets were good for a future game.'] : ['Last time we gave no rain checks.', 'Last time there were no rain checks.'],
  }[kind];
  return L ? pick(L) : null;
}

export function decisionWords(kind, e, game) {
  const g = game, at = _t;
  let np = 0;
  const pick = (opts) => _pick(g?.seed ?? 0, `dw:${kind}:${e?.id ?? e?.at ?? ''}:${np++}`, opts);   // r307 §122.201 its own hash, like the story's
  const k = (n) => `$${n}K`;
  // r408 §122.306 the last call of this kind, and what came of it (LastTime.lastWeatherCall, from the game's records)
  const lastLine = () => { const w = lastWords(kind, g?.last, pick); return w ? ` ${w}` : ''; };
  switch (kind) {
    case 'bp': {
      const o = crewMessage(e, game);
      return { subject: pick(['Rain before the game: batting practice?', 'Batting practice: the cages or the field?', 'Rain due during batting practice']),
        // r318 §122.214–215 the line: batting practice is the coaches'; the field is the GM's. The question is the field.
        body: `${o.body} ` + pick([`The rain is due during batting practice, and the coaches have it on the field. I can tarp the field at the first drop and send them to the cages, or keep it open until they're done, and any rain it takes is more work before first pitch.`,
                                   `It should hit during batting practice, which the coaches have on the field. Either I tarp it at the first drop and they finish in the cages, or the field stays open until they're done and takes the rain, and that's more work before first pitch.`]),
        yesLabel: 'Tarp It at the First Drop', noLabel: 'Keep the Field Open',
        yesMsg: 'The tarp goes on at the first drop; batting practice finishes in the cages.', noMsg: 'The field stays open for batting practice.',
        // r328 §122.228 the groundskeeper's line: the crew's own call, told in the day's report
        callSubject: pick(['Batting practice and the rain', 'Rain due during batting practice', 'The tarp and batting practice']),
        call: { yes: pick([`It should hit during batting practice, so the tarp goes on at the first drop and the coaches finish in the cages. That keeps the field dry for first pitch.`,
                                         `The rain is due during batting practice. We'll tarp at the first drop and send them to the cages; better that than a wet field at first pitch.`]),
                no: pick([`It may brush us during batting practice, but it looks light. We'll keep the field open until they're done and handle what it takes.`,
                                        `If it comes during batting practice, it should be light, so the field stays open for the coaches. Anything it takes, we'll have dried out by first pitch.`]) } };
    }
    case 'calloff':
      return { subject: 'Call off today\'s game?',
        body: `The radar shows no window for this one${e.chance != null ? `: a ${e.chance}% chance of rain during the game` : ''}. Call it now and it's made up later. Wait it out and the fans come in; if we still lose it, that's crew overtime and an unhappy crowd.` + lastLine(),
        yesLabel: 'Call It Off', noLabel: 'Wait It Out',
        yesMsg: 'The game is called off.', noMsg: 'We wait it out.' };
    case 'comps': {
      // §122.56 one card for the crowd: free food and drink, the stands open and selling, or closed.
      const what = e.inGame ? 'play resumes' : 'first pitch';
      return { sender: 'Stadium Ops', subject: pick(['The crowd during the delay', 'The stands during the delay', 'Keeping the crowd happy']),
        body: pick([`We're looking at about ${e.waitMin} minutes before ${what}.`, `It's about ${e.waitMin} minutes until ${what}.`])
            + ` We can put out free food and drink (about ${k(g.costK)}), keep the stands open and selling (staff overtime, but the sales cover it), or close the stands until ${what}.` + lastLine(),
        choices: [{ key: 'free', label: `Free Food and Drink (${k(g.costK)})` }, { key: 'sell', label: 'Keep the Stands Open' }],
        yesLabel: `Free Food and Drink (${k(g.costK)})`, noLabel: 'Close the Stands',
        yesMsg: 'Done.', noMsg: 'The stands close until play starts.' };
    }
    case 'sth':
      return { sender: 'Guest Services', subject: 'A season-ticket holder wants a credit',
        body: `A season-ticket holder is at guest services after sitting through the delay${g.opp ? ` against the ${g.opp}` : ''} and wants a credit toward a future game. A credit is about ${k(g.costK)}. If we say no, they won't keep quiet about it.` + lastLine(),
        yesLabel: `Give the Credit (${k(g.costK)})`, noLabel: 'Decline',
        yesMsg: 'The credit is on their account.', noMsg: 'Guest Services will let them know.' };
    case 'raincheck':
      return { sender: 'Ticket Office', subject: 'Rain checks for today\'s crowd?',
        body: `The game went in the books after ${e.innings} innings. We don't owe rain checks for an official game, but the crowd only saw part of it. Honoring today's tickets at a future game would cost about ${k(g.costK)}.` + lastLine(),
        yesLabel: `Honor the Tickets (${k(g.costK)})`, noLabel: 'No Rain Checks',
        yesMsg: 'Today\'s tickets are good for a future game.', noMsg: 'No rain checks.' };
    case 'booth':
      return { sender: 'Media Relations', subject: 'The TV booth wants a guest',
        body: `The broadcast has a long delay to fill and wants ${e.player} in the booth for a few minutes. The sponsor pays ${k(g.revenueK)} for the segment. Players don't always love it in the middle of a game.`,
        yesLabel: `Send ${e.player} Up`, noLabel: 'Not Today',
        yesMsg: `${e.player} is headed up.`, noMsg: 'The booth will manage.' };
    case 'antics':
      return { sender: g.manager || 'The Manager', subject: 'The players want to entertain the crowd',
        body: 'A few of the players want to go out during the delay: a slide on the tarp, signing along the rail. The crowd would love it. There\'s a small risk somebody tweaks something. Your call.',
        yesLabel: 'Let Them Go Out', noLabel: 'Keep Them Inside',
        yesMsg: 'They\'re heading out.', noMsg: 'They stay inside.' };
    case 'hands': {
      const o = crewMessage(e, game);
      return { subject: 'The field is taking longer: extra hands?',
        body: `${o.body} For ${k(g.costK)} I can bring in extra hands and cut the extra time about in half.`,
        yesLabel: `Extra Hands (${k(g.costK)})`, noLabel: "We'll Wait",
        yesMsg: 'Extra hands are on the way.', noMsg: "We'll wait it out." };
    }
    case 'rain':
      return { subject: 'Start in the light rain?',
        body: `It's down to a light rain, but it's hanging around. We can pull the tarp and go at about ${at(e.gapStart)} and play through it, or wait for it to stop: about ${at(e.estStart)}. Playing in it means a slick ball and a soft field, and if it picks up, we stop again.`,
        yesLabel: `Start at ${at(e.gapStart)}`, noLabel: 'Wait for It to Stop',
        yesMsg: 'We go in the rain.', noMsg: 'We wait for it to stop.' };
    default:
      return null;
  }
}

// ─────────────────────────────────────────────────────────────
// §122.58 (phase 4) ON THE ROAD — the traveling party's word about the host park's weather
// ─────────────────────────────────────────────────────────────
//
// Updates only, nothing to decide (the host club makes every call), from our Travel Coordinator. The start's
// every change is told, and so are a delay, play resuming and a game called or suspended. A heads-up comes when
// the host park's forecast puts the start in question. The reason is given sometimes, not always: we hear what
// the home club tells us (§122.51 — "the home GM doesn't always hear what's happening at another club's park").

export const AWAY_SENDER = 'Travel Coordinator';

const AWAY_MUST = new Set(['start_delayed', 'start_estimate', 'start_on_time', 'start_doubt', 'delay', 'resume_estimate', 'resumed', 'called']);
const AWAY_DETAIL = 0.55;   // a message carries the why this often

/**
 * pickToldAway(events, seed) — the story's moments we hear about on the road. The postponement is its own
 * message (awayPostponedMessage). A heads-up (the morning outlook, a forecast turning) only when the start is in
 * question; "the rain is missing them" only after a heads-up; first pitch after a held start; a field problem
 * as the new estimate it brings.
 */
export function pickToldAway(events, seed) {
  let warned = false, held = false;
  const out = [];
  for (const e of events) {
    let tell = AWAY_MUST.has(e.kind);
    if (e.kind === 'outlook' || e.kind === 'update') {
      tell = (e.proj === 'delayed' || e.proj === 'doubt') && !(e.kind === 'update' && e.proj === e.prevProj);
      if (tell) warned = true;
    }
    if (e.kind === 'clearing') tell = warned;
    if (e.kind === 'crew_trouble') tell = (e.estStart ?? e.estResume) != null;
    if (e.kind === 'start_delayed') held = true;
    if (e.kind === 'first_pitch') tell = held || (e.lateMin ?? 0) >= 5;
    if (tell) out.push(e);
  }
  return out;
}

/**
 * awayMessage(e, game) → { subject, preview, body, urgent } — the words for one moment on the road.
 * game: { gameTime, city (the host's), seed, delays?, ruling? }
 */
export function awayMessage(e, game) {
  const g = game, at = _t, city = g.city || 'their park';
  const urgent = e.at >= g.gameTime - URGENT_BEFORE_MIN * 60_000;
  const pick = (opts) => _pick(g.seed, `away:${e.id}`, opts);
  const why = hash01(g.seed, 7511, _h(e.id)) < AWAY_DETAIL;   // (this one says why)
  const reason = e.reason === 'lightning' ? 'lightning in the area' : e.reason === 'snow' ? 'snow' : 'rain';
  const inning = () => {
    const d = (g.delays || []).find(x => x.startT === e.at);
    return d?.inning ? `${d.half === 'TOP' ? 'the top of ' : d.half === 'BOT' ? 'the bottom of ' : ''}the ${_ord(d.inning)}` : null;
  };
  let subject, body;
  switch (e.kind) {
    case 'outlook':
    case 'update':
      subject = pick([`Weather in ${city} today`, `Watching the weather in ${city}`]);
      body = e.proj === 'doubt'
        ? `${why && e.rainAt ? `Their forecast has ${_what(e.wx)} from about ${at(e.rainAt)}, and the` : 'The'} home club isn't sure they'll get today's game in.`
        : `${why && e.rainAt ? `Their forecast has ${_what(e.wx)} reaching the park around ${at(e.rainAt)}. ` : ''}The home club expects first pitch to slip${e.estStart ? `, maybe to about ${at(e.estStart)}` : ''}.`;
      break;
    case 'clearing':
      subject = `The weather is missing ${city}`;
      body = 'The home club expects to start on time after all.';
      break;
    case 'start_delayed':
      subject = `First pitch delayed in ${city}: about ${at(e.estStart)}`;
      body = why ? `There's ${reason} at the park, so they're holding the start. Their estimate is ${at(e.estStart)}.`
                 : `The home club is holding the start. Their estimate is ${at(e.estStart)}.`;
      break;
    case 'start_estimate':
    case 'crew_trouble': {
      const est = e.estStart ?? e.estResume, prev = e.prevEst ?? null;
      const inGame = e.kind === 'crew_trouble' && e.inGame;
      subject = `New estimate in ${city}: ${inGame ? 'play' : 'first pitch'} ${at(est)}`;
      const cause = e.kind === 'crew_trouble' ? (why ? 'Their grounds crew is having trouble getting the field ready. ' : '')
        : why ? (prev != null && est > prev ? 'The weather is hanging on longer than they figured. ' : 'The weather is clearing sooner than they figured. ') : '';
      body = `${cause}They now have ${inGame ? 'play resuming' : 'first pitch'} at about ${at(est)}${prev != null ? ` (was ${at(prev)})` : ''}.`;
      break;
    }
    case 'start_on_time':
      subject = `Back on schedule in ${city}`;
      body = 'The home club says we start on time after all.';
      break;
    case 'start_doubt':
      subject = `Today's game in ${city} is in doubt`;
      body = why ? 'There\'s no window on their radar. The home club may not get this one in.' : 'The home club may not get this one in.';
      break;
    case 'first_pitch':
      subject = `Under way in ${city}`;
      body = `First pitch went at ${at(e.at)}${e.lateMin ? `, ${_mins(e.lateMin)} late` : ''}.`;
      break;
    case 'delay': {
      const inn = inning();
      subject = why ? `${e.reason === 'lightning' ? 'Lightning' : e.reason === 'snow' ? 'Snow' : 'Rain'} delay in ${city}` : `Play stopped in ${city}`;
      body = `Play is stopped${inn ? ` in ${inn}` : ''}${why ? ` (${reason})` : ''}.${e.estResume ? ` Their estimate for play to resume: ${at(e.estResume)}.` : ' No estimate from the home club yet.'}`;
      break;
    }
    case 'resume_estimate':
      subject = `Delay update in ${city}: about ${at(e.estResume)}`;
      body = `They now have play resuming at about ${at(e.estResume)}${e.prevEst ? ` (was ${at(e.prevEst)})` : ''}.`;
      break;
    case 'resumed':
      subject = `Play resumes in ${city}`;
      body = `Back on the field after ${_mins(e.mins)}.`;
      break;
    case 'called': {
      const r = g.ruling;
      subject = r?.outcome === 'suspended' ? `Suspended in ${city}` : `Called in ${city}`;
      body = r?.outcome === 'suspended' ? 'There\'s no window to finish tonight. It will be completed later.'
           : `There's no window to finish.${r?.innings ? ` It goes in the books after ${r.innings} innings.` : ''}`;
      break;
    }
    default:
      return null;
  }
  return { subject, preview: body.length > 140 ? `${body.slice(0, 137)}…` : body, body, urgent, sender: AWAY_SENDER };
}

/** The postponement on the road: the home club's call, sometimes why, and where the game went. */
export function awayPostponedMessage({ city, reason, makeup, spring, cancelled, seed = '', id = '' }) {
  const why = hash01(seed, 7512, _h(String(id))) < AWAY_DETAIL;
  const w = reason === 'lightning' ? 'storms' : reason === 'snow' ? 'snow' : reason === 'wet field' ? 'a soaked field' : 'rain';
  const then = spring || cancelled ? 'It won\'t be made up.' : makeup ? `It's made up ${makeup}.` : '';
  return { subject: `Today's game in ${city || 'their park'} is postponed`,
           body: `${why ? `The home club called it for ${w}.` : 'The home club called it off.'} ${then}`.trim(), urgent: true, sender: AWAY_SENDER };
}
