// r391 §122.289 asking before deciding (engine/AskAdvice.js, engine/cards/AskCards.js, the Ask buttons in the message
// view). Who can be asked about what (a department by the decision's kind, Finance when the money is short, the owner
// always), where not (Essentials, Fantasy, a live message, a roster call, one already asked or answered); the read (the
// crowd by the atmosphere's own rules, the money, the owner); the answer (a message a little later, in words, never a
// number; the owner's small-question cost); and the sponsor deals' new costs (r391).
//   node tools/harness/check-ask-advice.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { askable, readOf } from '../../engine/AskAdvice.js';
import { askAbout } from '../../engine/cards/AskCards.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { buildCardContext } from '../../engine/GameEngine.js';
import * as POOLS from '../../data/cards-pool.js';
import { LIVE_POOL } from '../../data/cards-live.js';
import { ASK, MESSAGE_MODES } from '../../data/constants.js';
import { gmReason } from '../../engine/GmLine.js';
import { readFileSync } from 'fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const MIN = 60_000, DAY = 86_400_000;

seedRandom(391);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const pool = Object.values(POOLS).filter(Array.isArray).flat().map(e => e?.card || e).filter(d => d?.id);
const def = (id) => pool.find(d => d.id === id) || LIVE_POOL.find(d => d.id === id);
const deliver = (id, extra = {}) => {   // (straight into the inbox: the delivery lanes' timing isn't what's tested here)
  const inst = _createInstance(def(id), buildCardContext(), S());
  if (!inst) return null;
  SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: Date.now(), expiresAtMs: Date.now() + 2 * DAY, ...extra }); });
  return S().inbox.find(x => x.instanceId === inst.instanceId);
};

console.log('\nWho can be asked');
const ad = deliver('ad1');
const a1 = askable(S(), ad);
check(`a sponsor deal: Marketing, and the owner (${a1?.staff.name})`, a1?.staff.name === 'Marketing' && !!a1.owner);
const fix = deliver('pg30_elevator');
check(`a fix at the park: Operations (${askable(S(), fix)?.staff.name})`, askable(S(), fix)?.staff.name === 'Operations');
check('not a live message', !askable(S(), { ...ad, _live: 'crowd' }));
check('not a roster call', !askable(S(), { ...ad, tag: 'ROSTER' }));
check('not a notice (one answer)', !askable(S(), { ...ad, noLabel: null }));
for (const m of [MESSAGE_MODES.IMPORTANT, MESSAGE_MODES.FANTASY]) {
  SM.mutate(s => { s.settings.messageMode = m; });
  check(`none in ${m}`, !askable(S(), ad));
}
SM.mutate(s => { s.settings.messageMode = MESSAGE_MODES.NORMAL; });
const near = { ...ad, expiresAtMs: Date.now() + 20 * MIN };
check('a deadline too close: it says the answer may come late', askable(S(), near)?.late === true);

console.log('\nThe read');
const r0 = readOf(S(), ad);
check(`selling the wall: money in, the crowd a little down (lean: ${r0.lean})`, r0.yes.k > 0 && r0.yes.raw < 0 && r0.no.raw === 0);
const gesture = deliver('pg30_sth_seats');
SM.mutate(s => { s.userTeam.atmosphere = 60; s.userTeam._atmoBoosts = {}; });
const fresh = readOf(S(), gesture);
SM.mutate(s => { s.userTeam._atmoBoosts = { comfort: [Date.now() - DAY, Date.now() - 2 * DAY] }; });
const tired = readOf(S(), gesture);
check(`the same kind lately: the crowd feels it less (${fresh.yes.crowd.toFixed(2)} → ${tired.yes.crowd.toFixed(2)})`, tired.yes.crowd < fresh.yes.crowd && tired.notes.tiredOf);
SM.mutate(s => { s.userTeam.atmosphere = 92; s.userTeam._atmoBoosts = {}; });
const topped = readOf(S(), gesture);
check(`a park already near the top: the crowd feels it less (${topped.yes.crowd.toFixed(2)})`, topped.yes.crowd < fresh.yes.crowd && topped.notes.topped);
SM.mutate(s => { s.userTeam.atmosphere = 60; });

console.log('\nThe answer');
const t0 = Date.now(), trust0 = S().userTeam.ownerTrust;
const r1 = askAbout(ad.instanceId, 'staff', t0);
const asked = S().inbox.find(c => c.instanceId === ad.instanceId);
const wait = (r1?.atMs - t0) / MIN;
check(`asked: Marketing answers in ${Math.round(wait)} minutes`, !!r1 && wait >= ASK.delayMin[0] && wait <= ASK.delayMin[1] && asked._asked?.who === 'staff');
check('…free (the owner untouched)', S().userTeam.ownerTrust === trust0);
check('…once a decision', !askAbout(ad.instanceId, 'owner', t0) && !askable(S(), asked));
const parked = JSON.stringify(S()).includes(`ask:${ad.instanceId}`);
check('the answer is on its way (parked for its time)', parked);
const small = deliver('pg30_elevator');
const r2 = askAbout(small.instanceId, 'owner', t0);
check(`the owner on a small call: a little trust (${trust0} → ${S().userTeam.ownerTrust})`, !!r2?.cost && S().userTeam.ownerTrust === trust0 + ASK.ownerSmallTrust);
const big = deliver('sp_complaint');
const before = S().userTeam.ownerTrust;
const r3 = askAbout(big.instanceId, 'owner', t0);
check('the owner on the owner\'s own call: free', !!r3 && !r3.cost && S().userTeam.ownerTrust === before);
clock.set(t0 + ASK.delayMin[1] * MIN + 5 * MIN);
const { liveUntil } = await import('./drive.mjs');
await liveUntil(t0 + ASK.delayMin[1] * MIN + 10 * MIN);
const answers = (S().inbox || []).filter(c => /^ask_answer/.test(c.cardId));
check(`the answers arrived (${answers.length})`, answers.length === 3, answers.map(c => c.cardId).join(', '));
const strip = (c) => String(c.body).replace(/"[^"]*"/g, '');
check('in words: no numbers in an answer', answers.every(c => !/\d/.test(strip(c))), answers.map(strip).find(b => /\d/.test(b)));
check('no gendered words, no stats named', answers.every(c => !/\b(he|she|him|her|his|hers)\b|atmosphere|points?\b|morale|trust\b/i.test(strip(c))));
const own = answers.find(c => c.cardId === 'ask_answer_owner' && /need me|hired you|decide this one yourself/.test(c.body));
check('the owner\'s small-question answer says so', !!own, answers.filter(c => c.cardId === 'ask_answer_owner').map(c => c.body).join(' | '));
check('every answer is the GM\'s for a reason', answers.every(c => gmReason(c).reason));
for (const c of answers) console.log(`      ${c.sender}: ${c.body}`);

console.log('\nThe sponsor deals (r391)');
const A = (e) => (e?.atmo ?? 0) + (e?.atmosphere ?? 0);
const sold = ['ad1', 'ad2', 'ad4', 'ad5', 'm3', 'fn2'].map(def);
check('selling ads costs a little of the park\'s feel; passing costs nothing with the crowd', sold.every(d => A(d.yesEffect) < 0 && A(d.noEffect) === 0), sold.filter(d => !(A(d.yesEffect) < 0 && A(d.noEffect) === 0)).map(d => d.id).join(', '));
check('…the brewery the fans will like stays a small plus', A(def('fr4').yesEffect) === 1);
const service = ['jersey_patch_wear', 'pg30_sponsor_field', 'pg_sponsor_unhappy', 'pg30_scoreboard_ad'].map(def);
check('keeping a sponsor happy is the owner\'s concern, not the crowd\'s', service.every(d => A(d.yesEffect) <= 0 && (d.noEffect?.ownerTrust || 0) < 0));
check('each says what it costs, in words', ['ad1', 'ad2', 'ad4', 'ad5', 'm3', 'jersey_patch_wear', 'pg_sponsor_unhappy'].every(id => def(id).parts?.feel?.length >= 2 && /\{@feel\}/.test(def(id).body)));

console.log('\nThe park fixes (r392), the fan and community gestures (r395), tickets and the crowd (r396), the press (r397)');
{
  const { kindOf } = await import('../../engine/Atmosphere.js');
  const LATER = new Set(['ms_4_followup', 'wtn_uniforms',   // (a report either way, a uniform pick: their own steps)
    'od_sth_town_hall',   // (r394 the hard questions: a chance it goes badly, the backfire step)
    'pg_fan_moment', 'sth_upgrade', 'mo_take_fans',   // (r394 small and quick, nothing to give up: kept small, +1 or +2)
    'lv_blowout', 'mem_favor_sponsor', 'fr4',
    'ig_injury_report_leak', 'lv_celebrity', 'tier_dynasty_recognition']);   // (r397 two quick live calls; the league's dynasty honor, a big moment, left alone)   // (r396 a quick live call, +1; a partner's thank-you for an earlier yes, +1; the brewery the fans like, +1)
  const money = (e) => (e?.funds || 0) + (e?.budget || 0) * 1000 + (e?.local || 0) * 1000 + (e?.gate?.price || 0) * 1000;   // (r396 a ticket price up or down)
  const costs = (d, side) => { const e = (side === 'yes' ? d.yesEffect : d.noEffect) || {}, o = (side === 'yes' ? d.noEffect : d.yesEffect) || {};
    return (side === 'yes' && d._budgetCost) || Object.entries(e).some(([k, v]) => !['atmo', 'atmosphere'].includes(k) && typeof v === 'number' && v < 0)
      || money(o) + (side === 'no' && d._revenueToken ? 1 : 0) > money(e)
      || (d._followup?.backfire && d._followup.on === side)   // (r397 a chance it goes wrong)
      || !!(side === 'yes' ? d.onYes : d.onNo)   // (r397 a roster step: a suspension, a visit)
      || Object.entries(o).some(([k, v]) => !['atmo', 'atmosphere'].includes(k) && typeof v === 'number' && v > 0); };   // (r397 the other answer's gain for the clubhouse, the owner or the manager, given up)   // (r396 the yes that brings in revenue, _revenueToken)   // (or the other answer brings in more money: the crowd's answer gives it up)
  const comfort = [...pool, ...LIVE_POOL].filter(d => d && !d._retired && ['comfort', 'fans', 'community', 'deals', 'press'].includes(kindOf({ _raw: d })) && !LATER.has(d.id) && (d.yesEffect || d.noEffect));
  const free = comfort.filter(d => ['yes', 'no'].some(sd => A(sd === 'yes' ? d.yesEffect : d.noEffect) > 0 && A(sd === 'yes' ? d.yesEffect : d.noEffect) > A(sd === 'yes' ? d.noEffect : d.yesEffect) && !costs(d, sd)));
  check(`every fix at the park and every gesture that lifts the crowd costs something (${comfort.length} checked)`, free.length === 0, free.map(d => d.id).join(', '));
  const priced = comfort.filter(d => d._budgetCost && typeof d._budgetCost === 'string');
  const says = (d) => JSON.stringify([d.parts, d.body, d.yesLabel]).includes(`{${d._budgetCost}}`);   // (r404 or the answer that costs it says so: a result's response)
  check(`…and one with a price says the price (${priced.length})`, priced.every(says), priced.filter(d => !says(d)).map(d => d.id).join(', '));
  check('no fixed dollar amount in the vendor\'s bill (sized to the club)', !JSON.stringify(def('ig_sp_vendor_walkout')).includes('$1,500'));
}

console.log('\nThe message view');
const src = readFileSync(new URL('../../ui/screens/InboxScreen.js', import.meta.url), 'utf8');
check('Ask buttons in the message view, wired', /function _askHtml\(card, state\)/.test(src) && /data-ask-who/.test(src) && /askAbout\(btn\.dataset\.askCard, btn\.dataset\.askWho\)/.test(src));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
