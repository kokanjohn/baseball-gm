/**
 * tools/harness/check-rehab.mjs
 * DEV/TEST ONLY — r305 §122.198 Rehab between the diagnosis and the return (the design: §122.197).
 *
 *   - A Grade 2 injury on the IL: the Team Physician's report midway, then about three days before eligible the
 *     decision: a rehab game (two more days; the return message says it went well) or straight back.
 *   - Asked about in Compose during the stay: the reply is the rehab report (the work now, the eligible date), and
 *     the midway report isn't sent (no saying it twice). The decision still comes.
 *   - Straight back with a setback: at the moment they'd have been cleared, the physician says they felt it again,
 *     and the IL runs about a third of the stay longer; then the return message. Unanswered: the rehab game.
 *   - The setback odds are about one in five (the draws), and they're drawn when the GM chooses.
 *   - A Grade 1 injury and a season-ender get no rehab messages. Every message is gender-neutral.
 *
 *   node tools/harness/check-rehab.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';
import * as CE from '../../engine/CardEngine.js';
import { placeOnILUpdate } from '../../engine/InjuryEngine.js';
import { rehabFits, rehabMoments, setbackDays } from '../../engine/Rehab.js';
import { dice, diceSeed } from '../../engine/Dice.js';
import { REHAB, PLAYER_GROUP } from '../../data/constants.js';
import { voiceProblems } from './voice-rules.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;
const GEN = /\b(he|him|his|she|her|hers|guys?|men|man)\b/i;

seedRandom(305);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
clock.set(S().schedule.find(g => !g.isSpring).gameTime - 8 * 3600_000);
await liveUntil(clock.get());

const ours = () => S().userTeam.rosterIds.map(id => S().players[id]).filter(p => p && p.group !== PLAYER_GROUP.IL && !p.isInjured);
const hitters = () => ours().filter(p => !['SP', 'RP'].includes(p.pos));
const arms = () => ours().filter(p => p.pos === 'RP');
/** Put a player on the IL as the diagnosis would (backdated to now), with a severity and a stay. */
function hurt(p, severity, days, label = 'Hamstring strain') {
  const now = clock.get();
  SM.mutate(s => {
    const q = s.players[p.id];
    Object.assign(q, placeOnILUpdate({ ...q, isInjured: true, injury: { status: 'evaluating', injuredAt: now, days, severity, label, typeId: 'x', diagnosed: true } }));
    q.injury = { ...q.injury, severity, label, diagnosed: true, injuredAt: now, eligibleAt: now + days * DAY };
  });
  return S().players[p.id];
}
const msgs = (id, cardId) => [...(S().inbox || [])].filter(c => c._targetPlayerId === id && (!cardId || c.cardId === cardId));
const neutral = (c) => !GEN.test(`${c.subject} ${c.preview} ${c.body} ${c.yesMsg || ''} ${c.noMsg || ''}`);
const answer = (c, choice) => CE.resolve(c.instanceId, choice);
async function ask(playerId) {
  const at = clock.get();
  CE.deliverComposeCard('doc_health', 'physician', { topicLabel: 'A player\'s health', arg: { playerId }, nowMs: at });
  const pending = (S().scheduledCards || []).filter(c => c.isCompose && c._composeTopic === 'doc_health').sort((a, b) => b._sentAtMs - a._sentAtMs)[0];
  await liveUntil(pending.deliverAtMs + 1000);
  return CE.getInbox().find(c => c.instanceId === pending.instanceId);
}

// ── A Grade 2 hamstring, 20 days: the midway report, the decision, the rehab game ──
const [h1, h2] = hitters();
const a = hurt(h1, 'moderate', 20);
check(`a Grade 2 injury on the IL gets rehab (${a.name})`, rehabFits(a));
const m = rehabMoments(a);
await liveUntil(m.midAt + 3_600_000);
const mid = msgs(a.id, 'rehab_mid');
check(`midway: the physician's report (${mid.length})`, mid.length === 1 && mid[0].sender === 'Team Physician' && /eligible/.test(mid[0].body), mid[0]?.body);
check('…in the physician\'s voice, gender-neutral', mid.every(c => neutral(c) && voiceProblems(c, () => null).length === 0), mid[0]?.body);
await liveUntil(m.askAt + 3_600_000);
const ch = msgs(a.id, 'rehab_choice');
check(`three days before eligible: a rehab game, or straight back (${ch.length})`, ch.length === 1 && /simulated game/.test(ch[0].body) && /one in five/.test(ch[0].body) && ch[0].yesLabel === 'Play the Rehab Game');
check('…gender-neutral', ch.every(neutral), ch[0]?.body);
const before = S().players[a.id].injury.eligibleAt;
answer(ch[0], 'yes');
check('the rehab game: two more days on the IL', S().players[a.id].injury.eligibleAt === before + REHAB.gameDays * DAY && S().players[a.id].injury.rehab.choice === 'game');
await liveUntil(S().players[a.id].injury.eligibleAt + 3_600_000);
const ret = msgs(a.id, 'il_return');
check(`then cleared: the return message says the rehab game went well (${ret.length})`, ret.length === 1 && /rehab game went well/.test(ret[0].body), ret[0]?.body);
check('…one midway report and one decision in all', msgs(a.id, 'rehab_mid').length === 1 && msgs(a.id, 'rehab_choice').length === 1);

// ── Asked in Compose during the stay: the reply is the report, the midway isn't sent ──
const b = hurt(h2, 'significant', 36, 'Oblique strain');
await liveUntil(clock.get() + 3 * DAY);
const reply = await ask(b.id);
check(`asked about ${b.name}: the reply is the rehab report, with the date`, !!reply && /eligible/.test(reply.body) && /treatment|resting|calming/i.test(reply.body), reply?.body);
check('…stamped on the player', (S().players[b.id]._docAskedAt ?? 0) >= b.injury.injuredAt);
const mb = rehabMoments(S().players[b.id]);
await liveUntil(mb.midAt + 3_600_000);
check('…the midway report isn\'t sent (asked already)', msgs(b.id, 'rehab_mid').length === 0 && S().players[b.id].injury.rehab?.mid === 'asked');
await liveUntil(mb.askAt + 3_600_000);
check('…the decision still comes', msgs(b.id, 'rehab_choice').length === 1);

// ── Straight back with a setback ──
const c0 = arms()[0];
const c = hurt(c0, 'moderate', 18, 'Elbow inflammation');
const mc = rehabMoments(c);
await liveUntil(mc.askAt + 3_600_000);
const cc = msgs(c.id, 'rehab_choice')[0];
check('a pitcher\'s decision: pitch against our bench', /pitch against our bench/.test(cc?.body || ''), cc?.body);
answer(cc, 'no');
check('straight back: no extra days, the setback drawn now', S().players[c.id].injury.rehab.choice === 'skip' && typeof S().players[c.id].injury.rehab.setback === 'boolean'
  && S().players[c.id].injury.eligibleAt === c.injury.eligibleAt);
SM.mutate(s => { s.players[c.id].injury.rehab.setback = true; });   // (the check needs the setback)
const elig = S().players[c.id].injury.eligibleAt, add = setbackDays(S().players[c.id].injury);
await liveUntil(elig + 3_600_000);
const sb = msgs(c.id, 'rehab_setback');
check(`at the moment they'd be cleared: felt it again, about ${add} more days (${sb.length})`, sb.length === 1 && S().players[c.id].injury.status === 'il'
  && S().players[c.id].injury.eligibleAt === elig + add * DAY && new RegExp(`${add} more days`).test(sb[0].body), sb[0]?.body);
check('…no return message yet', msgs(c.id, 'il_return').length === 0);
await liveUntil(S().players[c.id].injury.eligibleAt + 3_600_000);
check('…then cleared once (no second decision)', msgs(c.id, 'il_return').length === 1 && msgs(c.id, 'rehab_choice').length === 1 && msgs(c.id, 'rehab_setback').length === 1);

// ── Unanswered: the rehab game ──
const d0 = arms()[1];
const d = hurt(d0, 'moderate', 16, 'Shoulder strain');
const md = rehabMoments(d);
await liveUntil(md.askAt + 3_600_000);
const dEl = S().players[d.id].injury.eligibleAt;
await liveUntil(dEl + 1000);
check('unanswered: the rehab game (two more days)', S().players[d.id].injury.rehab?.choice === 'game' && S().players[d.id].injury.eligibleAt === dEl + REHAB.gameDays * DAY);

// ── No rehab for a Grade 1 or a season-ender ──
const [e0, f0] = hitters();
const e = hurt(e0, 'minor', 10, 'Ankle sprain'), f = hurt(f0, 'season', 200, 'Torn ligament');
check('a Grade 1 and a season-ender get no rehab', !rehabFits(e) && !rehabFits(f));
await liveUntil(clock.get() + 11 * DAY);
check('…and no rehab messages', msgs(e.id).every(c => !/^rehab_/.test(c.cardId)) && msgs(f.id).every(c => !/^rehab_/.test(c.cardId)));

// ── The odds ──
const seed = diceSeed(S());
let n = 0; for (let i = 0; i < 2000; i++) if (dice(seed, 'rehab', 'p' + (i % 40), 1e12 + i * 7919)() < REHAB.setbackOdds) n++;
check(`straight back: about one in five set back (${(n / 20).toFixed(1)}%)`, n / 2000 > 0.17 && n / 2000 < 0.23);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
