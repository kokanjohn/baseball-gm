// r366 §122.267 first contact: a message introduces its sender ("I run our scouting…", "We'll do introductions later",
// "Welcome aboard", another club's GM "I make a point of meeting every new GM") only when the GM hasn't heard from that
// office before — the person or the department (the scouting director and Scouting are one), a message planned to land
// first included, a Compose reply too. New teams through their first days: no introduction after the office's first word.
//   node tools/harness/check-first-contact.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';
import { officeOf, metBefore } from '../../engine/MessageParts.js';
import { withHistory } from '../../engine/MessageHistory.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const DAY = 86_400_000;
const INTRO = /\bintroductions?\b|introduce (myself|ourselves)|looking forward to working|glad to be working|\bI run (our|the training)|\bI head up\b|\bHello from\b|glad you're here|(finally |good to )meet you|meet you at last|\bWelcome( aboard)?[.;]|We haven't met|make a point of meeting|say hello properly/i;

console.log('The office');
check('the scouting director and Scouting are one office', officeOf({ from: 'staff:scoutingDirector' }) === 'scouting' && officeOf({ _from: 'dept:scouting' }) === 'scouting' && officeOf({ sender: 'Scouting' }) === 'scouting');
check('a person\'s message and their role\'s', officeOf({ from: 'dept:trainers' }) === 'trainers' && officeOf({ sender: 'Head Trainer' }) === 'trainers' && officeOf({ from: 'gm:HBR' }) === 'club:HBR');
const stub = { inbox: [{ sender: 'Scouting', arrivedAtMs: 100 }], scheduledCards: [{ sender: 'Head Trainer', deliverAtMs: 300 }], composeLog: [{ channelId: 'pitchingCoach', atMs: 50 }] };
check('heard from: a message in Messages, one landing first, a reply', metBefore(stub, 'scouting', 200) && !metBefore(stub, 'scouting', 50)
      && metBefore(stub, 'trainers', 400) && !metBefore(stub, 'trainers', 200) && metBefore(stub, 'pitchingCoach', 60));

let intros = 0, late = [];
for (const seed of [366, 3661, 3662, 3663]) {
  seedRandom(seed);
  clock.set(Date.UTC(2026, 10, 13, 15) + (seed % 7) * 3 * 3600_000);
  await startNewGame({ archetypeId: ['contender', 'ember', 'lab', 'contender'][seed % 4], gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
  const first = SM.get().schedule.find(g => g.isSpring).gameTime;
  await liveUntil(first + 10 * DAY);
  const mail = withHistory(SM.get()).filter(c => Number.isFinite(c.arrivedAtMs)).sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const seen = new Map();
  for (const c of mail) {
    const office = officeOf(c);
    const text = `${c.subject || ''}\n${c.body || ''}`;
    if (office && INTRO.test(text)) {
      if (seen.has(office)) late.push(`${seed} ${c.cardId} [${office}] after ${seen.get(office)}: “${(text.match(INTRO) || [''])[0]}”`);
      else intros++;
    }
    if (office && !seen.has(office)) seen.set(office, c.cardId);
  }
}
console.log(`    first-word introductions: ${intros}`);
check('no introduction after an office\'s first word (four new teams, their first days)', late.length === 0, late.slice(0, 4).join(' | '));
check('introductions still come, as a first word', intros >= 4);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
