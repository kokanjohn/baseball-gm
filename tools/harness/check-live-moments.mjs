// r383 §122.284 the live messages: a quick decision during one of our games (engine/LiveMoments.js, data/cards-live.js,
// Compose.deliverLiveMoments). Each moment on plays made to order: it fires on the real thing and not without it; the
// pick: one to three at home, 25 minutes apart, one at most on the road and from the play, spring's own, a season's
// limit and a gap across seasons; the messages: a GM reason, a window of 5–15 minutes, a cautious default with a small
// loss, no gendered words; and a stretch of real games: they land during the game, and an unanswered one is settled
// at its deadline (the loss applied), none in Essentials or Fantasy.
//   node tools/harness/check-live-moments.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as LM from '../../engine/LiveMoments.js';
import { LIVE } from '../../data/constants.js';
import { LIVE_POOL } from '../../data/cards-live.js';
import { INGAME_POOL } from '../../data/cards-pool.js';
import { gmReason as gmReasonOf } from '../../engine/GmLine.js';
import { liveUntil } from './drive.mjs';
import { withHistory } from '../../engine/MessageHistory.js';
import { dice } from '../../engine/Dice.js';
import { expire } from '../../engine/cards/Promises.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const MIN = 60_000, DAY = 86_400_000;
const GEN = /\b(he|him|his|she|her|hers|himself|herself)\b/i;

seedRandom(383);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const ourIds = S().userTeam.lineupSlots.map(s => s.playerId);
const opp = S().leagueTeams[0];
const theirId = opp.rosterIds.find(id => !['SP', 'RP'].includes(S().players[id].pos));
const t0 = Date.UTC(2027, 4, 10, 23);

/**
 * Plays made to order: `innings` full innings, each half three outs, every play three minutes apart. `script` adds plays
 * at { inning, half } ({ type, ours, rbi, runs }); the score follows the runs.
 */
function plays({ home = true, innings = 9, script = [] } = {}) {
  const out = []; let t = t0, us = 0, them = 0;
  const usHalf = home ? 'BOT' : 'TOP';
  for (let inn = 1; inn <= innings; inn++) for (const half of ['TOP', 'BOT']) {
    const ourBat = half === usHalf;
    for (const s of script.filter(x => x.inning === inn && x.half === half)) {
      t += 3 * MIN;
      if (s.runs) { if (ourBat) us += s.runs; else them += s.runs; }
      out.push({ _timestamp: t, inning: inn, half, type: s.type, batterId: s.batterId || (ourBat ? ourIds[0] : theirId), rbi: s.rbi || 0, runs: s.runs || 0,
                 outsAfter: s.outsAfter ?? 0, _basesAfter: s.bases || {}, cumOurScore: us, cumTheirScore: them });
    }
    for (let o = 1; o <= 3; o++) { t += 3 * MIN; out.push({ _timestamp: t, inning: inn, half, type: 'strikeout', batterId: ourBat ? ourIds[1] : theirId, outsAfter: o, cumOurScore: us, cumTheirScore: them }); }
    out.push({ _timestamp: t + 1000, inning: inn, half, type: 'inning_end', cumOurScore: us, cumTheirScore: them });
  }
  return out;
}
const G = (o = {}) => ({ isHome: o.home ?? true, isSpring: !!o.spring, opponent: opp.name, opponentId: opp.id, gameTime: t0, plays: plays(o), attendance: o.attendance ?? 20000, weather: { tempF: o.temp ?? 70 }, _rival: !!o.rival });
const kinds = (ms) => ms.map(m => m.kind);

console.log('\n[1] from the plays');
{
  const nh = LM.playMoments(S(), G());
  check('a no-hitter through seven at home (theirs bat in the top)', kinds(nh).includes('noHitter') && nh.find(m => m.kind === 'noHitter').at === G().plays.find(p => p.type === 'inning_end' && p.inning === 7 && p.half === 'TOP')._timestamp);
  const nhR = LM.playMoments(S(), G({ home: false }));
  check('…and on the road (theirs bat in the bottom)', nhR.find(m => m.kind === 'noHitter')?.at === G({ home: false }).plays.find(p => p.type === 'inning_end' && p.inning === 7 && p.half === 'BOT')._timestamp);
  const hit = LM.playMoments(S(), G({ script: [{ inning: 3, half: 'TOP', type: 'single' }] }));
  check('no no-hitter after a hit against us', !kinds(hit).includes('noHitter'));
  check('extra innings: the 11th over and tied, the 12th next', LM.playMoments(S(), G({ innings: 12 })).find(m => m.kind === 'extra')?.facts.inning === '12th');
  check('…none through the 10th', !kinds(LM.playMoments(S(), G({ innings: 10 }))).includes('extra'));
  const blow = LM.playMoments(S(), G({ script: [{ inning: 2, half: 'BOT', type: 'hr', runs: 8, rbi: 1 }] }));
  check('a blowout after the top of the 7th, we\'re up', blow.find(m => m.kind === 'blowout')?.angle === 'up');
  check('no blowout by six', !kinds(LM.playMoments(S(), G({ script: [{ inning: 2, half: 'BOT', type: 'hr', runs: 6, rbi: 1 }] }))).includes('blowout'));
  const tie = LM.playMoments(S(), G({ script: [{ inning: 2, half: 'BOT', type: 'hr', runs: 1, rbi: 1 }, { inning: 4, half: 'TOP', type: 'hr', runs: 1, rbi: 1 }] }));
  check('tied into the 7th: beer one more inning', tie.find(m => m.kind === 'tieBeer')?.facts.score === '1–1');
  check('…not 0–0', !kinds(nh).includes('tieBeer'));
  // a milestone ball: a first, and a round number
  const p0 = S().players[ourIds[0]];
  SM.mutate(s => { s.players[ourIds[0]].careerStats = { ...(s.players[ourIds[0]].careerStats || {}), hr: 0 }; s.players[ourIds[0]].stats = { ...(s.players[ourIds[0]].stats || {}), hr: 0 }; });
  const first = LM.playMoments(S(), G({ script: [{ inning: 3, half: 'BOT', type: 'hr', runs: 1, rbi: 1 }] })).find(m => m.kind === 'milestoneBall');
  check('a first home run in the league', first?.angle === 'first' && first.pid === p0.id && /first home run/.test(first.facts.which));
  SM.mutate(s => { s.players[ourIds[0]].careerStats.hr = 99; });
  const round = LM.playMoments(S(), G({ script: [{ inning: 3, half: 'BOT', type: 'hr', runs: 1, rbi: 1 }] })).find(m => m.kind === 'milestoneBall');
  check('a 100th career home run', round?.angle === 'round' && round.facts.which === '100th career home run');
  SM.mutate(s => { s.players[ourIds[0]].careerStats.hr = 40; });
  check('…not the 41st', !kinds(LM.playMoments(S(), G({ script: [{ inning: 3, half: 'BOT', type: 'hr', runs: 1, rbi: 1 }] }))).includes('milestoneBall'));
  check('a grand slam of ours at home', kinds(LM.playMoments(S(), G({ script: [{ inning: 5, half: 'BOT', type: 'hr', runs: 4, rbi: 4 }] }))).includes('grandSlam'));
  check('…two hit by pitches: the benches empty', kinds(LM.playMoments(S(), G({ script: [{ inning: 2, half: 'BOT', type: 'hbp' }, { inning: 6, half: 'BOT', type: 'hbp' }] }))).includes('benches'));
  check('…one doesn\'t', !kinds(LM.playMoments(S(), G({ script: [{ inning: 2, half: 'BOT', type: 'hbp' }] }))).includes('benches'));
  const rally = LM.playMoments(S(), G({ script: [{ inning: 1, half: 'TOP', type: 'hr', runs: 2, rbi: 2 }, { inning: 8, half: 'BOT', type: 'walk', bases: { first: 1, second: 1 } }] }));
  check('a late rally: down two in the 8th, two on', rally.find(m => m.kind === 'rally')?.facts.down === 'down two');
}

console.log('\n[2] from the park');
{
  const cap = S().userTeam.finances.market.capacity;
  const r = () => 0.99;   // (no rare ones)
  check('a full house', kinds(LM.parkMoments(S(), G({ attendance: cap }), r)).includes('crowd'));
  check('…not a usual crowd', !kinds(LM.parkMoments(S(), G({ attendance: cap * 0.8 }), r)).includes('crowd'));
  check('a cold night', LM.parkMoments(S(), G({ temp: 40 }), r).find(m => m.kind === 'weather')?.angle === 'cold');
  check('a hot night', LM.parkMoments(S(), G({ temp: 95 }), r).find(m => m.kind === 'weather')?.angle === 'hot');
  check('rival fans with a rival', kinds(LM.parkMoments(S(), G({ rival: true }), r)).includes('rivalFans') && !kinds(LM.parkMoments(S(), G(), r)).includes('rivalFans'));
  check('none of the park\'s on the road', LM.parkMoments(S(), G({ home: false, attendance: cap, temp: 40 }), r).length === 0);
  const all = LM.parkMoments(S(), G(), () => 0.001);
  check('the rare ones on their chance (and the season\'s, not spring\'s)', ['proposal', 'bees', 'fanOnField', 'celebrity', 'videoBoard', 'ig_suite_complaint'].every(k => kinds(all).includes(k)) && !kinds(all).includes('ig_sp_tv_crew'));
  const g = G();
  check('…each during the game', all.every(m => m.at > g.plays[0]._timestamp && m.at < g.plays.at(-1)._timestamp));
}

console.log('\n[3] the pick');
{
  const g = G({ attendance: S().userTeam.finances.market.capacity, temp: 40, rival: true, script: [{ inning: 5, half: 'BOT', type: 'hr', runs: 4, rbi: 4 }] });
  const cands = [...LM.playMoments(S(), g), ...LM.parkMoments(S(), g, () => 0.001)];
  let most = 0, spaced = true, road = true, spring = true;
  for (let i = 0; i < 200; i++) {
    const r = dice(i, 'pick');
    const p = LM.pickMoments(cands, S(), g, r);
    most = Math.max(most, p.length);
    for (let j = 1; j < p.length; j++) if (p[j].at - p[j - 1].at < LIVE.spacingMin * MIN) spaced = false;
    const pr = LM.pickMoments(cands, S(), { ...g, isHome: false }, dice(i, 'road'));
    if (pr.length > 1 || pr.some(m => !LIVE.road.includes(m.kind))) road = false;
    const ps = LM.pickMoments(cands, S(), { ...g, isSpring: true }, dice(i, 'spring'));
    if (ps.some(m => !LIVE.spring.includes(m.kind))) spring = false;
  }
  check('at most three a home game', most === 3, `most ${most}`);
  check(`each ${LIVE.spacingMin} minutes or more apart`, spaced);
  check('the road: one at most, from the play', road);
  check('spring: its own kinds only', spring);
  const crowd = [{ kind: 'crowd', at: t0 + 30 * MIN }];
  SM.mutate(s => { s.live = { season: s.seasonNum || 1, n: { crowd: LIVE.perSeason.crowd }, lastEver: {} }; });
  check('a kind at its season\'s limit: none', LM.pickMoments(crowd, S(), G(), () => 0).length === 0);
  SM.mutate(s => { s.live = { season: (s.seasonNum || 1) - 1, n: { crowd: 99 }, lastEver: { bees: t0 - 30 * DAY } }; });
  check('…a new season, the count starts over', LM.pickMoments(crowd, S(), G(), () => 0).length === 1);
  check('the gap holds across seasons (bees a month ago: none)', LM.pickMoments([{ kind: 'bees', at: t0 + 30 * MIN }], S(), G(), () => 0).length === 0);
  SM.mutate(s => { delete s.live; });
}

console.log('\n[4] the messages');
{
  const ig = INGAME_POOL.map(e => e?.card || e).filter(d => d?._isInGame && !d._retired);
  const lvKinds = new Set(LIVE_POOL.map(d => d._live));
  const want = ['noHitter', 'milestoneBall', 'extra', 'blowout', 'benches', 'crowd', 'grandSlam', 'tieBeer', 'rally', 'proposal', 'bees', 'fanOnField', 'celebrity', 'videoBoard', 'weather', 'lastTrain', 'rivalFans'];
  check('a message for every kind', want.every(k => lvKinds.has(k)), want.filter(k => !lvKinds.has(k)).join(', '));
  check('the park\'s own in-game ones are all live', LIVE.parkOwn.every(k => ig.some(d => d.id === k)) && ig.every(d => LIVE.parkOwn.includes(d.id)));
  check('each a GM reason', LIVE_POOL.every(d => gmReasonOf(d)), LIVE_POOL.filter(d => !gmReasonOf(d)).map(d => d.id).join(', '));
  // r394 §122.292 missing costs nothing, and neither does saying no: a live message only helps when answered yes
  const loses = (e) => Object.entries(e || {}).some(([k, v]) => ['atmo', 'atmosphere', 'morale', 'ownerTrust', 'budget', 'funds'].includes(k) && v < 0);
  check('each a cautious default, with nothing lost for leaving it', LIVE_POOL.every(d => d.autoResolve === 'no' && !d.autoResolveTax));
  check('…and nothing lost for a no (the park\'s own too)', [...LIVE_POOL, ...ig].every(d => !loses(d.noEffect) && !d._budgetCostNo), [...LIVE_POOL, ...ig].filter(d => loses(d.noEffect)).map(d => d.id).join(', '));
  check('each a window of 5–15 minutes', Object.values(LIVE.window).every(m => m >= 5 && m <= 15) && want.every(k => LIVE.window[k]));
  const text = JSON.stringify(LIVE_POOL);
  check('no gendered words', !GEN.test(text.replace(/\\'/g, "'")), (text.match(GEN) || [])[0]);
  check('several versions of every opening', LIVE_POOL.every(d => (d.parts.open || []).length >= 3));
}

console.log('\n[5] real games');
{
  const first = S().schedule.find(g => !g.isSpring).gameTime;
  await liveUntil(first + 12 * DAY);
  const mail = withHistory(S()).filter(c => c._live || /^lv_/.test(c.cardId || ''));
  const games = S().schedule.filter(g => g._committed && Number.isFinite(g.endedAt));
  check('live messages came', mail.length >= 3, `${mail.length}`);
  const during = mail.every(c => games.some(g => c.arrivedAtMs >= g.gameTime && c.arrivedAtMs <= g.endedAt + 5 * MIN));
  check('each during one of our games', during);
  const per = games.map(g => mail.filter(c => c.arrivedAtMs >= g.gameTime && c.arrivedAtMs <= g.endedAt + 5 * MIN).length);
  check('three at most a game', per.every(n => n <= 3), JSON.stringify(per));
  const auto = mail.filter(c => c.choice === 'auto');
  check('an unanswered one settled at its deadline, the staff\'s way', auto.length > 0 && auto.every(c => c.autoChoice === 'no' && (!Number.isFinite(c.expiresAtMs) || c.resolvedAtMs === c.expiresAtMs)));
  // r394 §122.292 a missed one changes nothing: not the crowd, the clubhouse, the owner, the money or the GM's record
  {
    const now = clock.get(), id = 'chk-live-missed';
    SM.mutate(s => { s.inbox.push({ instanceId: id, cardId: 'lv_bees', _live: 'bees', type: 'urgent', resolved: false, arrivedAtMs: now - MIN, expiresAtMs: now,
      yesLabel: 'Yes', noLabel: 'No', yesEffect: { atmo: 2 }, noEffect: { atmo: -1, morale: -1 }, autoResolve: 'no', autoResolveTax: { atmo: -1, ownerTrust: -1 }, _raw: {} }); });
    const snap = () => JSON.stringify([S().userTeam.atmosphere, S().userTeam._atmoCarry, S().userTeam.ownerTrust, S().userTeam.finances?.funds,
      S().userTeam.roster?.map(p => p.morale), (S().gmRecord?.log || []).length]);
    const before = snap();
    expire(id, now);
    const c = S().inbox.find(x => x.instanceId === id);
    check('a missed one closes and costs nothing', c?.resolved && c.choice === 'auto' && c._missed && snap() === before);
  }
  check('the season\'s count kept', Object.values(S().live?.n || {}).reduce((a, n) => a + n, 0) === mail.length, JSON.stringify(S().live?.n));
}

console.log('\n[6] Essentials and Fantasy: the staff\'s');
{
  for (const mode of ['important', 'fantasy']) {
    SM.mutate(s => { s.settings = { ...(s.settings || {}), messageMode: mode }; });
    const before = withHistory(S()).filter(c => /^lv_/.test(c.cardId || '')).length;
    const at = S().schedule.find(g => !g._committed && g.gameTime > Date.now()).gameTime;
    await liveUntil(at + 5 * 3_600_000);
    check(`none in ${mode}`, withHistory(S()).filter(c => /^lv_/.test(c.cardId || '')).length === before);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
