/**
 * check-support-staff.mjs — r336 §122.237 the other offices' people (the user's ask, Dec 5):
 *   - the Head Groundskeeper, the Travel Coordinator, the Team Physician and the Ticket Office each have a person, a
 *     last name no one else in the league goes by, in the record (renameable); a save from before r336 gets them too;
 *   - their messages show "Name, Role", and after a rename the new name, old messages included;
 *   - Compose: the Bench Coach above the Head Groundskeeper, the Travel Coordinator there (the next trip; the road
 *     report when it's late), and each person's name in place of "Field Staff" / "Front Office";
 *   - the Staff tab: each of them, no salary or contract, tap to rename.
 *
 *   TZ=America/New_York node tools/harness/check-support-staff.mjs
 */
import { seedRandom } from './shims.js';            // MUST be first (installs globals)
import { readFileSync } from 'node:fs';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { SUPPORT_STAFF, ensureSupportStaff, supportPerson } from '../../engine/SupportStaff.js';
import { senderLabel, senderIdOf } from '../../engine/Senders.js';
import { renamePerson, namesInUse } from '../../engine/People.js';
import { writeComposeReply } from '../../engine/ComposeReplies.js';
import { isLate } from '../../engine/DayReports.js';
import { DAY_REPORT } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

seedRandom(12);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('Named');
{
  const st = SM.get();
  const ps = SUPPORT_STAFF.map(o => ({ o, p: supportPerson(st, o.key) }));
  check('each office has a person with an id in the record', ps.every(({ o, p }) => p?.id && st.people[p.id]?.role === o.key && st.people[p.id]?.clubId === 'user'), JSON.stringify(ps.map(x => x.p)));
  const others = [...Object.values(st.userTeam.coachingStaff).map(c => c.name), st.userTeam.ownerName, ...st.leagueTeams.flatMap(t => [t.manager?.name, t.gm?.name])];
  check('a last name no one else goes by', ps.every(({ p }) => /^[A-Z][a-z'-]+$/.test(p.name) && !others.includes(p.name)) && new Set(ps.map(x => x.p.name)).size === 4, ps.map(x => x.p.name).join(', '));
  // a save from before r336
  SM.mutate(s => { delete s.userTeam.supportStaff; });
  let filled;
  SM.mutate(s => { filled = ensureSupportStaff(s); });
  check('a save from before r336 gets them (and again does nothing)', filled.length === 4 && (() => { let again; SM.mutate(s => { again = ensureSupportStaff(s); }); return again.length === 0; })());
}

console.log('Shown by name');
{
  const st = SM.get();
  const gk = supportPerson(st, 'groundskeeper'), tc = supportPerson(st, 'travel'), tix = supportPerson(st, 'ticketOffice'), doc = supportPerson(st, 'physician');
  const card = (sender) => ({ sender, subject: 'x', body: 'y' });
  check('"Name, Role" for each office', senderLabel(card('Head Groundskeeper'), st) === `${gk.name}, Head Groundskeeper` && senderLabel(card('Travel Coordinator'), st) === `${tc.name}, Travel Coordinator`
        && senderLabel(card('Ticket Office'), st) === `${tix.name}, Ticket Office` && senderLabel(card('Team Physician'), st) === `${doc.name}, Team Physician`);
  check('the sender is the person (their id)', senderIdOf(card('Travel Coordinator'), st) === tc.id);
  SM.mutate(s => { renamePerson(s, tc.id, 'Quillfeather'); });
  const st2 = SM.get();
  check('renamed: the office shows the new name, the old name kept as aka', senderLabel(card('Travel Coordinator'), st2) === 'Quillfeather, Travel Coordinator'
        && st2.userTeam.supportStaff.travel.name === 'Quillfeather' && namesInUse(st2).has(tc.name));
}

console.log('Compose');
{
  const src = readFileSync(new URL('../../ui/screens/InboxScreen.js', import.meta.url), 'utf8');
  const order = [...src.matchAll(/^\s{4}id:\s+'([a-z_]+)',$/gm)].map(m => m[1]);
  check(`the Bench Coach above the Head Groundskeeper, the Travel Coordinator there (${order.join(' > ')})`,
        order.indexOf('bench_coach') < order.indexOf('groundskeeper') && order.includes('travel'));
  check('each person\'s name in place of the department', /_channelPerson\(state, ch\) \|\| ch\.role/.test(src));
  const st = SM.get();
  const g = st.schedule.filter(x => Number.isFinite(x.gameTime) && !x.isSpring)[0];
  const r = writeComposeReply(st, { topicId: 'tc_trip', channelId: 'travel', atMs: g.gameTime - 3 * 86_400_000 });
  check('the next road trip: the stops, and when we\'re home', !!r && /:/.test(r.body) && /home|last trip/.test(r.body) && !/undefined|NaN|\[object/.test(r.body), r?.body);
  check('from the Travel Coordinator', r?.sender === 'Travel Coordinator' || /Travel Coordinator/.test(r?.sender || ''), r?.sender);
  // the road report can be late; asking brings it
  const card = { deliverAtMs: g.gameTime - 60 * 60_000, _dayReport: { home: false, gameTime: g.gameTime } };
  check(`the road report late past ${DAY_REPORT.road.lateMark} hours before first pitch`, isLate(st, card, g.gameTime - 2.4 * 3_600_000) && !isLate(st, card, g.gameTime - 3 * 3_600_000)
        && DAY_REPORT.road.lateChance > 0 && DAY_REPORT.road.lateChance <= 0.08);
}

console.log('The Staff tab');
{
  const src = readFileSync(new URL('../../ui/screens/TeamScreen.js', import.meta.url), 'utf8');
  // r341 §122.242 the relationship word only in the sheet (a tap), not on the card
  const block = src.slice(src.indexOf('const office = SUPPORT_STAFF.map'), src.indexOf("}).join('');", src.indexOf('const office = SUPPORT_STAFF.map')));
  check('the card shows the name and job only; the relationship is in the sheet', !/_relWord|supportRelationship/.test(block) && /row\('Relationship with you', _relWord\(supportRelationship\(state, key\)\)\)/.test(src));
  check('the offices on the Staff tab, tap to rename, no salary or contract', /data-staff="support:\$\{o\.key\}"/.test(src) && /_openSupportSheet/.test(src) && /Not on the payroll or a contract/.test(src));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
