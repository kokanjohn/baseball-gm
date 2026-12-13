/**
 * tools/harness/check-duplicates.mjs
 * DEV/TEST ONLY — r303 §122.195 No duplicate messages (the audit and the user's choices: §122.194).
 *
 *   - Reading alike: every live message (each angle as it reads) against every other, by the words that set it
 *     apart (rarer words weigh more; the body and the subject each); a pair over LIMIT fails the build unless it's
 *     declared below: DISTINCT (a deliberate variant, and why) or FLAGGED (found by this check, waiting on the
 *     user's decision: reported, not failed). A new message that reads like an old one stops here.
 *   - The measure finds the duplicates the audit found: with the retired ones put back, most of the merged pairs
 *     read alike. (Not all: the mayor's first pitch and Opening Day's shared a day, not words. So the standing rule
 *     stays: before writing a new message, read the existing ones on its topic.)
 *   - The merges: each retired one names its survivor; each survivor's angles read right (the sender, whose history
 *     it is, the effects); the situations pick the angles (the owner's discount after a no in a rebuild, once a
 *     season; the owner on the air after the season's first big win; the road's morning show; the cold arm's off-day
 *     session; rivalry night for a real rival at home, not a friendly club; the schools' seats in a losing year with
 *     soft crowds; a career day in March and September; the mayor's first pitch never on Opening Day).
 *
 *   node tools/harness/check-duplicates.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { aroundCandidates, AROUND_DEFS } from '../../engine/AroundGame.js';
import { citySituations } from '../../engine/City.js';
import { levelWith } from '../../engine/Rivals.js';
import { compose, withAngle, partsProblems } from '../../engine/MessageParts.js';
import { ballDate } from '../../engine/BallDate.js';
import { readdirSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;

// ── Every message definition (follow-ups aside: each belongs to its parent) ──
const root = new URL('../../data/', import.meta.url);
const defs = [];
{
  const seen = new Set();
  const walk = (x, follow) => {
    if (Array.isArray(x)) return x.forEach(y => walk(y, follow));
    if (!x || typeof x !== 'object') return;
    if (x.id && (x.body || x.parts)) { if (!seen.has(x)) { seen.add(x); defs.push({ d: x, follow }); } return; }
    if (x.card && x.type) return walk(x.card, true);
    Object.values(x).forEach(y => walk(y, follow));
  };
  for (const f of readdirSync(root).filter(f => /^cards-.*\.js$/.test(f))) {
    const m = await import(new URL(f, root));
    for (const [k, v] of Object.entries(m)) walk(v, /FOLLOW/.test(k));
  }
}

// ── Reading alike: TF-IDF over the words that set a message apart ──
const flat = (v) => typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? (v.text ?? Object.values(v).map(flat).join(' ')) : '';
const stem = (w) => w.replace(/'s$/, '').replace(/ies$/, 'y').replace(/(es|s)$/, '').replace(/(ing|ed)$/, '');
const terms = (text) => { const m = new Map(); for (const w of String(text).toLowerCase().replace(/\{[a-z_@]+\}/g, ' ').match(/[a-z']{4,}/g) || []) { const s = stem(w); m.set(s, (m.get(s) || 0) + 1); } return m; };
const LIMIT = 0.5;
function readings(withRetired) {
  const out = [];
  for (const { d, follow } of defs) {
    if ((d._retired && !withRetired) || follow || /^compose_/.test(d.id)) continue;   // (a Compose reply answers the GM's own question)
    for (const a of [null, ...Object.keys(d._angles || {})]) {
      const r = withAngle(d, a);
      const body = terms(flat([r.subject, r.subject, r.body, r.parts])), subj = terms(flat(r.subject));
      if (body.size >= 10) out.push({ id: d.id + (a ? `@${a}` : ''), base: d.id, body, subj: subj.size >= 2 ? subj : null });
    }
  }
  for (const field of ['body', 'subj']) {   // the weights: rarer words count more
    const list = out.filter(r => r[field]);
    const df = new Map();
    for (const r of list) for (const w of r[field].keys()) df.set(w, (df.get(w) || 0) + 1);
    for (const r of list) {
      const tot = [...r[field].values()].reduce((a, b) => a + b, 0);
      const v = new Map(); let n = 0;
      for (const [w, c] of r[field]) { const x = (c / tot) * Math.log(list.length / df.get(w)); v.set(w, x); n += x * x; }
      r[`${field}V`] = v; r[`${field}N`] = Math.sqrt(n) || 1;
    }
  }
  return out;
}
const cos = (a, b, f) => { if (!a[`${f}V`] || !b[`${f}V`]) return 0; let s = 0; for (const [w, x] of a[`${f}V`]) { const y = b[`${f}V`].get(w); if (y) s += x * y; } return s / (a[`${f}N`] * b[`${f}N`]); };
const score = (a, b) => Math.max(cos(a, b, 'body'), cos(a, b, 'subj'));
const key = (a, b) => [a, b].sort().join(' ~ ');

/** Deliberate variants that read alike, each with why (a pair of ids, or of id@angle). */
const DISTINCT = {
  [key('ag_foul_ball', 'lv_milestone_ball')]: 'r383 a fan and a ball: hit by a foul ball (the morning after), and a milestone ball to trade for (live)',
  [key('ag_crowd_record', 'lv_crowd')]: 'r383 a big crowd: the record the morning after, and the lines during the game (live)',
  [key('ag_complaints', 'ag_spring_complaints')]: 'r383 fans\' complaints: the home park, and the spring park',
  [key('lv_milestone_ball', 'wt_winterball')]: 'r383 shared baseball words: a milestone ball in a game, and winter ball',
  [key('s3', 's3h')]: 'the extension ask, a pitcher\'s and a hitter\'s',
  [key('gm_hello_notes', 'gm_later_notes')]: 'another GM\'s notes swap: when we\'re new, and later',
  [key('gm_hello_dinner', 'gm_new_dinner')]: 'a GM\'s dinner: when we\'re new to the league, and when they are',
  [key('coach_pressure_pitching', 'coach_pressure_hitting')]: 'ownership on a coach: the pitching coach, and the hitting coach',
  [key('m2', 'm2_hi')]: 'the documentary: a rebuild, and an established club (the tiers)',
  [key('fn5', 'sp10')]: 'over budget: travel mid-season, and spring\'s spending',
  [key('bg5', 'bg6')]: 'a homestand opener: the field, and a fan activation',
  [key('rd4', 'sc1')]: 'subjects alike only (a long trip; a scout\'s)',
  // r308 §122.202 found once the most-seen went into versions (their words spread wider)
  [key('em_family_b', 'od1')]: 'a player going home: an emergency, and a visit on the off day',
  // r309 §122.203
  [key('op3', 'rd5')]: 'a hotel problem: the visiting club\'s here (league hospitality), and ours on the road',
  [key('fn1', 'fn5')]: 'the budget running hot: cutting scouting travel ahead of it, and the team travel already over',
  [key('od2', 'rd6')]: 'words alike only (the off day\'s work; a road clubhouse with no cage)',
  [key('d3', 'ill3')]: 'words alike only (a missed charter; the manager out with the flu)',
  // r310 §122.204
  [key('jersey_patch_wear', 'm3')]: 'the jersey patch: the offer, and later the sponsor on a worn patch',
  [key('b1', 'c4')]: 'the bullpen: another arm, and a new bullpen catcher',
  [key('ad2', 'sp_complaint')]: 'the scoreboard sponsor: the offer, and later its complaint',
  [key('pg_sponsor_unhappy', 'sp_renew')]: 'the presenting sponsor: five minutes on game day, and the renewal terms',
  // r311 §122.205
  [key('em_family_b', 'pl_family_emergency')]: 'a family emergency: the night call, how long (a start skipped or not); and how publicly we say so',
  [key('ms_1', 'sp6')]: 'alternate jerseys: the vendor\'s contract, and a late shipment',
  [key('pg30_sp_media_backlog', 'sp9')]: 'spring media: too many at the gate, and a media day for fans',
  // r312 §122.206
  [key('gm_later_golf', 'od6')]: 'golf with another GM: in camp, a club we\'ve never traded with; and an off day in the season',
  [key('gm_hello_golf', 'gm_later_golf')]: 'a GM\'s golf: when we\'re new, and later, a club we\'ve never traded with',
  [key('gm_hello_notes', 'gm_new_scouts')]: 'a GM\'s notes swap: when we\'re new, and when they are',
  [key('gm_later_notes', 'gm_new_scouts')]: 'a GM\'s notes swap: later, and when they\'re new',
  [key('fd_tickets_giveaway', 'fd_tickets_opener')]: 'the Ticket Office on the first day: the caps, and half-price seats',
  [key('fd_open_practice', 'mo_spo_returning_fans')]: 'words alike only (the first day\'s open practice; the fans back in spring)',
  [key('mo_od_first_pitch', 'mo_spo_ceremonial')]: 'the ceremonial first pitch: Opening Day, and the spring opener',
  [key('wt_scouts_october', 'wt_studio')]: 'October: the scouts at the postseason, and you in a postseason studio',
  // r313 §122.207
  [key('op4', 'sp4')]: 'vendors: the equipment vendor\'s raise, and a new food vendor',
  [key('pg30_sp_concessions_hiring', 'wt_party')]: 'words alike only (concessions short-staffed; a party for the staff)',
  [key('gm_hello_golf', 'od6')]: 'golf with another GM: in our first camp, and on an in-season off day',
  [key('em_family', 'em_family_b')]: 'the night\'s family emergency: a hitter\'s parent, and a starter\'s sibling (one a season)',
  // r319 §122.217 the new sets: distinct situations that share words
  [key('ag_il_travel', 'rd4')]: 'words alike only (an injured player on the trip; a long trip wearing on the team)',
  [key('ag_il_travel', 'sc1')]: 'words alike only (an injured player on the trip; a scouting trip abroad)',
  [key('od_family_day', 'rd3')]: 'families: the players\' families on our field on an off day; a player\'s family at a road series',
  [key('od_family_day', 'pl_medical_family')]: 'words alike only (a family day at the park; a family member in the hospital)',
  [key('fd_open_practice', 'od_open_house')]: 'the season-ticket holders shown the park: a camp workout in the first spring; tours on an off day in the season',
  [key('mo_spo_returning_fans', 'od_open_house')]: 'the season-ticket holders: early gates at spring home games; tours on an off day in the season',
  // r320 §122.219 the homestand's prep
  [key('od_hs_staffing', 'wt_party')]: 'words alike only (extra game-day staff for a big homestand; the owner\'s winter dinner for the staff)',
  [key('ev_terms', 'od_hs_vendor')]: 'the same fee-or-share shape, different deals: an event\'s gate at the park vs. a vendor\'s sales on our concourse during our homestand',
  [key('fd_hc_swing', 'tr1')]: 'a swing rebuilt: in the first spring, and a program away in the season',
  // r327 §122.227 road days' sets
  // (r357 §122.258 the family trip lost its "charter": it no longer reads like the scouting trip, and reads near the family day)
  [key('ag_family_trip', 'od_family_day')]: 'families, different days: the families on a long road trip (Travel); a family afternoon at our park on an off day (Fan Relations)',
  // r330 §122.231 two older pairs at the line once the filler left the corpus (0.50): different situations
  [key('em_family', 'od1')]: 'a family emergency in the night; the off-day flight home (both: a player\'s family)',
  [key('gm_hello_manager', 'gm_later_mend')]: 'another GM\'s hello, and mending it with them later (both: that GM\'s words)',
  // r322 §122.221 Hardcore's new sets (shared with Normal): distinct situations that share words
  [key('ag_promo_order', 'fd_mgr_order')]: 'words alike only (the order for a promotion night\'s giveaway; the manager\'s batting order)',
  [key('ag_promo_order@gone', 'mon_pg_giveaway')]: 'bobbleheads, different problems: a planned night\'s bobblehead of a player who has left the club; a pallet from a canceled promotion given away today',
  [key('ag_charity_visit@youth', 'wt_clinic')]: 'clinics: our players at the youth league\'s fields in the season; the pitching coach\'s winter clinic for the high school coaches',
  [key('ag_sponsor_host', 'fr5')]: 'suites, different asks: a sponsor wants a player at its suite after a game; a developer wants to name the GM\'s suite',
  [key('ag_sponsor_host', 'ig_suite_complaint')]: 'a sponsor\'s suite: a player asked up after the game; a complaint about the catering during it',
  [key('ag_sponsor_host', 'pg30_suite_overlap')]: 'corporate suites: a sponsor\'s clients meeting a player; two accounts booked into one suite',
  [key('ag_sponsor_host@road', 'gm_new_dinner')]: 'dinners: a sponsor\'s client dinner on the road; a new GM\'s invitation in the first days',
  [key('pg30_sth_seats', 'sth_group_conflict')]: 'a season-ticket holder\'s seats sold to a group: one fan at the gate today, and a 40-seat corporate block (the user kept both, r316)',
};
/** Found by this check, waiting on the user's decision: reported, not failed. (r303's four were merged in r304.) */
const FLAGGED = {
};

const live = readings(false);
const pairs = [];
for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
  const a = live[i], b = live[j];
  if (a.base === b.base) continue;   // (one message's angles)
  const s = score(a, b);
  if (s >= LIMIT) pairs.push({ s, k: key(a.id, b.id), kb: key(a.base, b.base) });
}
const undeclared = pairs.filter(p => !DISTINCT[p.k] && !DISTINCT[p.kb] && !FLAGGED[p.k] && !FLAGGED[p.kb]);
check(`no two messages read alike (${live.length} readings; ${pairs.length} over ${LIMIT}, each declared)`, undeclared.length === 0,
  undeclared.slice(0, 8).map(p => `${p.k} ${p.s.toFixed(2)}`).join('; '));
for (const [k, why] of Object.entries(FLAGGED)) console.log(`NOTE  for the user's decision: ${k} (${why})`);
const stale = [...Object.keys(DISTINCT), ...Object.keys(FLAGGED)].filter(k => !pairs.some(p => p.k === k || p.kb === k));
check(`…every declared pair still reads alike (none stale)`, stale.length === 0, stale.join('; '));

// ── The measure finds the audit's duplicates ──
const all = readings(true);
const R = (id) => all.find(r => r.id === id);
const MERGED = [   // [survivor (its angle), retired]
  ['ag_crowd_hot', 'mon_packed_prices'], ['ag_crowd_soft', 'mon_soft_promo'], ['ag_crowd_soft@owner', 'o4'], ['ag_scout', 'bg1'],
  ['rd5', 'bg3'], ['rd4', 'bg8'], ['fn5', 'bg4'], ['ag_media_win@owner', 'o2'], ['ag_media_win@road', 'rd2'],
  ['tier_media_feature@favor', 'mem_favor_media'], ['ag_form_arm_cold@offday', 'od3'], ['city_council_seats@soft', 'mon_soft_community'],
  ['city_reading@career', 'x5'], ['riv_series@home', 'mon_pg_rival'],
  // r304 §122.196 the check's own finds, merged (the user's go)
  ['x3@firstday', 'fd_mgr_captain'], ['sc2', 's2'], ['fr3', 'm1'], ['wt_scouts_october', 'wtn_series'],
  ['b2@released', 's5'],   // r305 §122.198 (found by reading, not by the measure)
];
const caught = MERGED.filter(([a, b]) => R(a) && R(b) && score(R(a), R(b)) >= LIMIT);
check(`the measure finds most of the audit's duplicates (${caught.length} of ${MERGED.length}; not: ${MERGED.filter(m => !caught.includes(m)).map(m => m[1]).join(', ')})`, caught.length >= 10);

// ── The merges ──
const byId = new Map(defs.map(({ d }) => [d.id, d]));
const retired = MERGED.map(([, b]) => byId.get(b));
check(`the merged-away messages are retired, each naming its survivor (${retired.length})`,
  retired.every((d, i) => d?._retired && String(d._retiredWhy || '').includes(MERGED[i][0].split('@')[0])));
const survivors = [...new Set(MERGED.map(([a]) => a.split('@')[0]))].map(id => byId.get(id));
check(`the survivors are right in parts, every angle (${survivors.length})`, survivors.every(d => d && partsProblems(d).length === 0),
  survivors.flatMap(d => partsProblems(d)).slice(0, 4).join('; '));
const read = (id, angle) => compose(byId.get(id), {}, 0, angle);
const soft = read('ag_crowd_soft', null), owner = read('ag_crowd_soft', 'owner');
check('the soft gate: the ticket office\'s promotion (mon_soft_promo\'s effects); the owner\'s discount (o4\'s), from the owner',
  soft.sender === 'Ticket Office' && soft.yesEffect.gate.price === -0.25 && owner.sender === '{owner_name}' && owner._from === 'owner'
  && owner.yesEffect.gate.homeGames === 10 && owner.noEffect.ownerTrust === -2 && /15%/.test(owner.body));
const hot = read('ag_crowd_hot');
check('the sellouts: ten home games at 10% (mon_packed_prices\'s effects)', hot.yesEffect.gate.homeGames === 10 && hot.noEffect.morale === 1 && /ten/.test(hot.body + hot.yesMsg));
const mo = read('ag_media_win', 'owner'), mr = read('ag_media_win', 'road');
check('a big win: the owner\'s ask (o2: the GM on the air, the radio remembered); the road\'s morning show (rd2)',
  mo._from === 'owner' && mo.onYes === 'media_boost' && mo.party === 'radio' && /radio/.test(mo.body) && /\{road_city\}/.test(mr.body) && /\{leader_player_name\}/.test(mr.body));
const off = read('ag_form_arm_cold', 'offday');
check('a cold arm on an off day: the session today (od3)', /today|this afternoon/.test(off.body) && /off day|day off|Nobody is here/i.test(off.body));
const fav = read('tier_media_feature', 'favor'), feat = read('tier_media_feature');
check('a media feature: the long-form piece; a warm outlet\'s favor its angle (its party named, no cost)',
  /\{media_outlet\}/.test(feat.body) && feat._budgetCost === 'misc_cost_xs' && /\{party_name/.test(fav.body) && fav._budgetCost == null && fav.partyAsk === 'offer');
const seats = read('city_council_seats', 'soft'), career = read('city_reading', 'career');
check('the city: the schools\' seats in a soft, losing year (mon_soft_community); a career day, three players named (x5)',
  seats._from === 'party:schools' && seats.yesEffect.gate.homeGames === 3 && seats._budgetCost == null
  && career._group?.n === 3 && /\{group_players\}/.test(career.body) && career.yesEffect.ovr === -1);
const night = read('riv_series', 'home'), heads = read('riv_series');
check('a rival in our park: rivalry night, an ask (mon_pg_rival); otherwise the manager\'s word (r330: a call to their GM, the press, or Thank You)',
  !night._toastOnly && night.sender === 'Marketing' && night._budgetCost === 'misc_cost_xs' && night.yesEffect.gate.fill === 0.06 && !night.onYes
  && !heads._toastOnly && heads.onYes === 'rival_word' && heads.noLabel === 'Thank You');

// ── The situations pick the angles ──
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(303);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
SM.mutate(s => { s.phase = 'REGULAR_SEASON'; });
const base0 = structuredClone(S());
const reset = () => SM.mutate(s => { for (const k of Object.keys(s)) delete s[k]; Object.assign(s, structuredClone(base0)); });
const reg = S().schedule.filter(g => !g.isSpring && !g.isPlayoff);
const homes = reg.filter(g => g.isHome);
const cand = (st, next, atMs, kind) => aroundCandidates(st, { nextGame: next }, atMs).find(c => c.kind === kind);

// the gate: four soft home games just played
const capacity = S().userTeam.finances.market.capacity;
const playHomes = (fill, sellout = false) => {
  const last = homes[3];
  SM.mutate(s => { for (const g of s.schedule.filter(x => homes.slice(0, 4).some(h => h.gameTime === x.gameTime))) { g._committed = true; g.attendance = Math.round(capacity * fill); g.sellout = sellout; g.endedAt = g.gameTime + 3 * HOUR; } s.currentGameIndex = s.schedule.findIndex(x => x.gameTime === last.gameTime) + 1; });
  return last.gameTime + 4 * HOUR;
};
let at = playHomes(0.5);
let next = S().schedule.find(g => g.gameTime > at);
const c1 = cand(S(), next, at, 'crowd');
check(`soft crowds: the ticket office (${c1?.id}, ${c1?.angle ?? 'no angle'})`, c1?.id === 'ag_crowd_soft' && !c1.angle);
SM.mutate(s => { s.prestigeTier = 1; s.inbox = [...(s.inbox || []), { instanceId: 'x-no', cardId: 'ag_crowd_soft', _from: 'dept:ticket_office', arrivedAtMs: at - 20 * DAY, resolved: true, choice: 'no', _season: s.seasonNum || 1 }]; });
const c2 = cand(S(), next, at, 'crowd');
check(`…told no, in a rebuild: the owner's discount (${c2?.angle})`, c2?.angle === 'owner' && c2.also.includes('crowd:owner'));
SM.mutate(s => { s.around = { season: s.seasonNum || 1, done: { 'crowd:owner': at - 30 * DAY }, n: {} }; });
check('…once a season', cand(S(), next, at, 'crowd')?.angle == null);
SM.mutate(s => { s.prestigeTier = 3; s.around = null; });
check('…not for an established club', cand(S(), next, at, 'crowd')?.angle == null);

// a big win: the owner the first time a season, then the road's morning show
reset();
const g9 = reg[10], nextRoad = reg.slice(11).find(g => !g.isHome), nextHome = reg.slice(11).find(g => g.isHome);
const win = (st) => { const g = st.schedule.find(x => x.gameTime === g9.gameTime); g._committed = true; g.result = 'W'; g.score = { us: 6, them: 0 }; g.endedAt = g.gameTime + 3 * HOUR; g.boxScore = { linescore: { 9: { top: 0, bot: 0 } } }; };
SM.mutate(win);
at = g9.gameTime + 5 * HOUR;
const m1 = cand(S(), nextRoad, at, 'media');
check(`the season's first big win: the owner wants the GM on the air (${m1?.id}, ${m1?.angle})`, m1?.id === 'ag_media_win' && m1.angle === 'owner');
SM.mutate(s => { s.around = { season: s.seasonNum || 1, done: { 'media:owner': at - 20 * DAY }, n: {} }; });
const m2 = cand(S(), nextRoad, at, 'media'), m3 = cand(S(), nextHome, at, 'media');
check(`…later, a road series next: that city's morning show (${m2?.angle}); at home, PR's requests (${m3?.angle ?? 'no angle'})`, m2?.angle === 'road' && m3 && !m3.angle);

// rivalry night: a rival at home, not a friendly club, not on the road
reset();
const rivalClub = S().leagueTeams.find(t => ['rival', 'bitter'].includes(levelWith(S(), t.id, clock.get())));
const friendClub = S().leagueTeams.find(t => levelWith(S(), t.id, clock.get()) === 'friendly');
const opener = (teamId, home) => reg.find((g, k) => g.opponentId === teamId && !!g.isHome === home && !(k > 0 && reg[k - 1].opponentId === teamId && !!reg[k - 1].isHome === home));
const rh = rivalClub && opener(rivalClub.id, true), ra = rivalClub && opener(rivalClub.id, false), fh = friendClub && opener(friendClub.id, true);
const rv = (g) => g && cand(S(), g, g.gameTime - 20 * HOUR, 'rivalSeries');
check(`rivalry night: ${rivalClub?.name} at home (${rv(rh)?.angle}); away, the notice (${rv(ra)?.angle ?? 'no angle'}); ${friendClub?.name} at home, the notice (${rv(fh)?.angle ?? 'no angle'})`,
  rv(rh)?.angle === 'home' && rv(ra) && !rv(ra).angle && (!fh || (rv(fh) && !rv(fh).angle)));

// the city: the mayor never on Opening Day; the schools' seats in a soft, losing year; a career day by the month
reset();
const sits = (g) => citySituations(S(), { nextGame: g }, g.gameTime - 20 * HOUR);
check('the mayor\'s first pitch: not on Opening Day', !sits(homes[0]).some(x => x.id === 'city_first_pitch'));
at = playHomes(0.5);
next = S().schedule.find(g => g.gameTime > at && !g.isHome) || S().schedule.find(g => g.gameTime > at);
SM.mutate(s => { s.userTeam.wins = 3; s.userTeam.losses = 9; });
const seat = sits(next).find(x => x.id === 'city_council_seats');
check(`soft crowds in a losing year: the schools' seats (${seat?.party}, ${seat?.angle})`, seat?.party === 'schools' && seat.angle === 'soft');
SM.mutate(s => { s.userTeam.wins = 9; s.userTeam.losses = 3; });
const seat2 = sits(next).find(x => x.id === 'city_council_seats');
check(`…winning: the council's district night (${seat2?.party}, ${seat2?.angle ?? 'no angle'})`, seat2?.party === 'council' && !seat2.angle);
const month = (g) => ballDate(S(), g.gameTime).getMonth();
const sept = reg.find(g => month(g) === 8), may = reg.find(g => month(g) === 4);
const rs = (g) => g && sits(g).find(x => x.id === 'city_reading');
check(`the schools: September a career day (${rs(sept)?.angle}); May the reading program (${rs(may)?.angle ?? 'no angle'})`, rs(sept)?.angle === 'career' && rs(may) && !rs(may).angle);

// a merged message delivered through the around game picks its def and keeps its angle
check('the around game reaches the merged media feature', AROUND_DEFS.tier_media_feature?.id === 'tier_media_feature');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
