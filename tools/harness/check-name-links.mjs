// r386 §122.287 a player's name in a message is a link to the player, and another person's full name never is (the
// user's report, Dec 14: the rivals' word named the manager who walked out on us, "Skip Tanaka", and the last name
// opened a pitcher's card). A player is known by a last name alone, so the last name inside a person's full name
// (staff past and present, each club's manager and GM, the market's managers, the owner, the names in the clubs'
// invented past) is that person.
//   node tools/harness/check-name-links.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { namedPlayers, otherPeopleNames, withoutOtherPeople } from '../../engine/ComposeReplies.js';
import { PAST } from '../../data/rivals.js';
import { readFileSync } from 'fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };

seedRandom(386);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const counts = {};
for (const p of Object.values(S().players)) counts[p.name] = (counts[p.name] || 0) + 1;
const solo = Object.values(S().players).filter(p => counts[p.name] === 1 && /^[A-Z][a-z]+$/.test(p.name));
const [a, b] = solo;

check(`a player's name in a message is theirs ("${a.name} homered twice")`, namedPlayers(S(), `${a.name} homered twice.`).includes(a.id));

// the names in the clubs' invented past: a player wearing one's last name
const old = PAST.oldNames[0], last = old.split(' ').pop();
SM.mutate(s => { s.players[b.id].name = last; });
const text = `Tideland has never forgiven us for the manager, ${old}, who walked out on us for their job.`;
check(`the old manager "${old}" isn't the player "${last}"`, !namedPlayers(S(), text).includes(b.id));
check('…but the player alone still is', namedPlayers(S(), `${last} threw seven shutout innings.`).includes(b.id));

// a person in the league's record (a manager on the market, a club's GM)
const mgr = S().leagueTeams.find(t => t.manager?.name)?.manager?.name;
const c = solo[2];
SM.mutate(s => { s.players[c.id].name = mgr; });
check(`a club's manager "${mgr}", a player with the same name: no link by the name`, !!mgr && !namedPlayers(S(), `${mgr} says the club is ready.`).includes(c.id));
check('…everyone in the record is a person', otherPeopleNames(S()).includes(mgr) && PAST.oldNames.every(n => otherPeopleNames(S()).includes(n)));
check("…a one-word name isn't blanked from the text", withoutOtherPeople(S(), `${mgr} says so.`).startsWith(mgr));
check('…blanked to the same length', withoutOtherPeople(S(), text).length === text.length && !withoutOtherPeople(S(), text).includes(old));

// the message view keeps a person's full name plain (InboxScreen._paragraphs)
const src = readFileSync(new URL('../../ui/screens/InboxScreen.js', import.meta.url), 'utf8');
check('the message view keeps other people\'s names plain', /otherPeopleNames\(state\)\)/.test(src) && /function _paragraphs\(text, players = \[\], others = \[\]\)/.test(src));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
