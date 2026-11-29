/**
 * engine/Rehab.js — r305 §122.198 Rehab between the diagnosis and the return (the design: §122.197).
 *
 *   The game has no farm, so rehab is at home: an injured player faces our own bench in a simulated game at the
 *   ballpark, as real clubs do. For Grade 2 and worse injuries on the injured list (not the season-enders):
 *   - midway through the stay, the Team Physician's progress report (not sent when the GM asked about the player in
 *     Compose during this stay: the reply was that report — `_docAskedAt` on the player);
 *   - about three days before eligible, the decision: a rehab game (two more days out) or straight back (one in five
 *     feel it again at the last workout: back on the IL for about a third of the stay). Unanswered: the rehab game.
 *   The setback is drawn when the GM chooses (its own dice); it shows at the moment they'd have been cleared
 *   (TransactionEngine's injury timeline).
 *
 *   rehabFits(p)                  a user player on the IL whose injury gets rehab
 *   rehabMoments(p)               { midAt, askAt }
 *   rehabDue(p, atMs)             'mid' | 'ask' | null (the next one due, not yet done)
 *   nextRehabAt(p)                the next moment not yet done (the roster clock wakes for it)
 *   rehabStage(p, atMs)           'rest' | 'light' | 'full' (how far along)
 *   rehabReport(p, atMs, when, r) the physician's lines on it (the midway report, and the Compose reply)
 *   setbackDays(inj)              the days a setback adds
 *
 * PURE: no StateManager.
 */
import { REHAB } from '../data/constants.js';

const DAY = 86_400_000;
const isArm = (p) => ['SP', 'RP'].includes(p?.pos);

export function rehabFits(p) {
  const inj = p?.injury;
  return !!(p && p.teamId === 'user' && inj?.status === 'il' && inj.diagnosed && REHAB.severities.includes(inj.severity)
    && Number.isFinite(inj.injuredAt) && Number.isFinite(inj.eligibleAt));
}

export function rehabMoments(p) {
  const inj = p.injury, span = inj.eligibleAt - inj.injuredAt;
  return { midAt: inj.injuredAt + Math.floor(span / 2), askAt: inj.eligibleAt - REHAB.askDaysBefore * DAY };
}

export function rehabDue(p, atMs) {
  if (!rehabFits(p)) return null;
  const done = p.injury.rehab || {}, m = rehabMoments(p);
  if (done.mid == null && atMs >= m.midAt && atMs < m.askAt) return 'mid';
  if (done.ask == null && atMs >= m.askAt) return 'ask';
  return null;
}

export function nextRehabAt(p) {
  if (!rehabFits(p)) return null;
  const done = p.injury.rehab || {}, m = rehabMoments(p);
  if (done.mid == null && m.midAt < m.askAt) return m.midAt;
  if (done.ask == null) return m.askAt;
  return null;
}

export function rehabStage(p, atMs) {
  const inj = p.injury, f = (atMs - inj.injuredAt) / Math.max(1, inj.eligibleAt - inj.injuredAt);
  return f < 0.35 ? 'rest' : f < 0.75 ? 'light' : 'full';
}

export const setbackDays = (inj) => Math.max(REHAB.setbackMinDays, Math.round((inj.eligibleAt - inj.injuredAt) / DAY * REHAB.setbackShare));

/** The physician on where the rehab stands: the work now, and the timeline. `when(ms)` words a date; `r` draws. */
export function rehabReport(p, atMs, when, r = Math.random) {
  const inj = p.injury, name = p.name, arm = isArm(p), stage = rehabStage(p, atMs);
  const what = String(inj.label || 'the injury').toLowerCase();
  const pick = (xs) => xs[Math.floor(r() * xs.length) % xs.length];
  const work = {
    rest: arm ? [`The ${what} is still calming down, so ${name} isn't throwing yet: treatment twice a day and conditioning.`,
                 `${name} is resting the arm for now. Treatment, the bike, and a lot of patience.`,
                 `No throwing yet for ${name}: the ${what} needs more time. Treatment and conditioning every day.`]
              : [`The ${what} is still calming down. ${name} is doing treatment twice a day and nothing baseball yet.`,
                 `${name} is resting it for now: treatment, the pool, the bike.`,
                 `It's still early for ${name}. Treatment every day, light conditioning, no baseball yet.`],
    light: arm ? [`${name} has started throwing again: flat ground, about 90 feet, with no pain.`,
                  `${name} is playing catch again and should be on a mound soon.`,
                  `Good progress: ${name} is throwing on flat ground, pain-free, and stretching it out a little more each day.`]
               : [`${name} has started light work: swings off a tee and some easy running.`,
                  `${name} is back to light baseball work: soft toss in the cage and jogging.`,
                  `${name} is swinging a bat again, off a tee for now, and running at about half speed.`],
    full: arm ? [`${name} is throwing bullpens again and the arm feels good.`,
                 `${name} threw a full bullpen yesterday with no trouble.`,
                 `${name} is on the mound at full effort now, and the arm is bouncing back well the next day.`]
              : [`${name} is taking full batting practice and running the bases.`,
                 `${name} is doing full workouts now: batting practice, fielding, sprints.`,
                 `${name} looks like ${name} again in workouts: full batting practice and no holding back on the bases.`],
  }[stage];
  const out = [pick(work)];
  const rb = inj.rehab || {};
  if (rb.setbackDone) out.push(`After the setback, we're going slower. ${name} is eligible ${when(inj.eligibleAt)}.`);
  else if (rb.choice === 'game') out.push(`The rehab game is set. ${name} is eligible ${when(inj.eligibleAt)}.`);
  else if (rb.choice === 'skip') out.push(`${name} is coming straight back, eligible ${when(inj.eligibleAt)}.`);
  else out.push(pick([`${name} is on schedule to be eligible ${when(inj.eligibleAt)}.`, `The timeline hasn't changed: eligible ${when(inj.eligibleAt)}.`]));
  if (stage === 'full' && !rb.choice && !rb.setbackDone) out.push(`Before ${name} comes back, I'll want to talk about a simulated game.`);
  return out;
}
