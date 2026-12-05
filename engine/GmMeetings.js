/**
 * engine/GmMeetings.js — r338 §122.239 what another GM's spring hello delivers (the user's ask, Dec 5: "no message
 * promises what never comes").
 *
 *   - The lunch about our manager (gm_hello_manager): what we learn at the table, in the result itself. The manager
 *     as the game plays them: the style (the hook or the running game, and what it costs), the batting order they
 *     keep, how they handle a clubhouse (their quality), honestly.
 *   - The dinner on how the league works (gm_hello_dinner): a real read on the league as it stands: the clubs with
 *     the biggest holes, a club whose owner is cutting payroll, and two rules this league plays by (rapport, the
 *     deadline).
 *   - Shared scouting notes (gm_hello_notes, gm_later_notes, gm_new_scouts): our scouts' read on players around the
 *     league is sharper for the season (`notesBonus`: the director's eye × 1 + bonus on other clubs' players, in
 *     trade talks and on untested players; not on free agents, whom no club's notes cover).
 *   - A promised call (gm_hello_heads_up, "you'll get the first call" on their veterans; gm_later_needs, pitching
 *     for a bat): that club makes us a real offer `GM_PROMISE[kind].days` later (cards/PromisedTalks.js).
 *
 * Pure: state in, words or numbers out; drafts changed only by `recordGmPromise`.
 */
import { MANAGER_STYLES, ORDER_STYLES } from './Strategy.js';
import { clubNeeds, leagueNorms } from './LeagueTrades.js';
import { qualityOf } from './CoachEngine.js';

const DAY = 86_400_000;

/** The shared notes: the eye's bonus a club's notes give, the most from several, for the season they're shared. */
export const SHARED_NOTES = Object.freeze({ bonus: 0.15, max: 0.3 });
/** The promised calls: how many days after the yes the club calls, and how long it keeps trying when nothing fits. */
export const GM_PROMISE = Object.freeze({
  veterans: Object.freeze({ days: [4, 12], tryDays: 21 }),
  pitching: Object.freeze({ days: [10, 30], tryDays: 30 }),
});

const pick = (xs, r) => xs[Math.floor(r() * xs.length) % xs.length];
const _list = (xs) => xs.length <= 1 ? xs.join('') : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(', ')}, and ${xs[xs.length - 1]}`;

// ── The lunch: our manager ─────────────────────────────────────────────────

const STYLE_TOLD = {
  runner:    [`{m} likes to run. You'll get extra bases out of it, and you'll lose a few runners on the bases too.`,
              `{m} runs. Expect steals and taking the extra base, and a few outs on the bases that make you wince.`],
  station:   [`{m} plays station to station: few outs on the bases, and not many extra bases either.`,
              `{m} holds the runners. You won't run into outs, but you won't steal many runs either.`],
  quickHook: [`{m} goes to the bullpen early. Starters stay fresh, and the bullpen works hard all year.`,
              `{m} has a quick hook. The starters won't wear down, but the bullpen will be busy by midsummer.`],
  starters:  [`{m} lets the starters work deep. The bullpen stays rested; watch the starters' arms come September.`,
              `{m} rides the starters. A rested bullpen, and starters who can get tired late in the year.`],
};
const ORDER_TOLD = {
  classic: [`The lineup's old school: speed and contact at the top, power in the middle.`, `They build a lineup the traditional way, speed up top and the power behind it.`],
  onbase:  [`They want the best contact hitters at the top, then the power.`, `They put the on-base hitters first and let the power drive them in.`],
  best:    [`They bat the best hitters at the top, to get them the most trips to the plate.`, `Best bats first, always: the most at-bats for the best hitters.`],
};
const ROOM_TOLD = [
  [72, [`Players run through a wall for {m}. As good as anyone I've seen at holding a clubhouse together.`, `The clubhouse is {m}'s strength: the players trust them, and it shows in a losing streak.`]],
  [62, [`Solid with a room. The veterans respect {m}, and the young players learn.`, `{m} handles a clubhouse well: no drama, and the young ones get taught.`]],
  [52, [`Good with veterans; less sure with young players, who can drift on {m}.`, `The veterans like {m}. The young players need more than they get.`]],
  [0,  [`I'll be honest: when it goes bad, a clubhouse can get away from {m}.`, `Straight talk: {m} doesn't always hold a room together when the losses pile up.`]],
];

/** What the GM tells us at lunch about our manager (null: no manager in the chair). */
export function managerRead(state, rand) {
  const m = state?.userTeam?.coachingStaff?.manager;
  if (!m || m.vacant || !m.name) return null;
  const fill = (s) => s.replaceAll('{m}', m.name);
  const style = STYLE_TOLD[m.style] ? pick(STYLE_TOLD[m.style], rand) : null;
  const order = ORDER_TOLD[ORDER_STYLES[state.userTeam.strategy?.order] ? state.userTeam.strategy.order : 'classic'];
  const q = qualityOf(m);
  const room = ROOM_TOLD.find(([min]) => q >= min)[1];
  const open = pick([`Over lunch, the stories came out.`, `A long lunch, and an honest one.`, `Lunch ran long, and I told you what I know.`], rand);
  return [open, style, pick(order, rand), pick(room, rand)].filter(Boolean).map(fill).join(' ');
}

// ── The dinner: how the league works ───────────────────────────────────────

const NEED_WORDS = { sp: 'a starter', rp: 'bullpen help' };
const _an = (w) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
const _needWords = (n) => NEED_WORDS[n.kind] || _an(`${{ C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', OF: 'outfielder', LF: 'left fielder', CF: 'center fielder', RF: 'right fielder', DH: 'designated hitter' }[n.slot] || 'bat'}`);

/** What the GM tells us at dinner about the league (the clubs, as they stand; `hostId`: the GM's own club). */
export function leagueRead(state, rand, hostId = null) {
  const teams = (state?.leagueTeams || []).filter(t => t.id !== hostId);
  const norms = leagueNorms(state);
  const holes = teams.map(t => ({ t, n: clubNeeds(state, t.id, norms)[0] })).filter(x => x.n).sort((a, b) => b.n.gap - a.n.gap).slice(0, 2);
  const cutting = teams.filter(t => ['cuts', 'concerned'].includes(t.finances?.owner?.stage)).slice(0, 1)[0];
  const out = [pick([`Dinner went long. Here's how this league really works.`, `A long dinner, and an honest one. The league, as I see it:`, `Good dinner. What I told you about this league:`], rand)];
  if (holes.length) {
    const words = holes.map(x => _needWords(x.n)), same = holes.length === 2 && words[0] === words[1];
    const who = same ? `The ${holes[0].t.name} and the ${holes[1].t.name} both need ${words[0]}` : _list(holes.map((x, i) => `${i ? 'the' : 'The'} ${x.t.name} need ${words[i]}`));
    out.push(pick([`${who}, and everyone knows it, so they'll pay for it.`, `${who}. A club with a hole that size overpays.`], rand));
  }
  if (cutting) out.push(pick([`The ${cutting.name}' owner is watching the money, so they'll sell before they buy.`, `The ${cutting.name} are under orders to cut. Good players come cheap from a club like that.`], rand));
  out.push(pick([`GMs here remember how a deal ended more than how it started: turn one of us down hard and the next price goes up.`,
                 `Everybody keeps score. Walk away from a GM and the next deal with them costs more.`], rand));
  out.push(pick([`And the deadline is the deadline: after it, nobody can help you until winter.`, `And once the deadline passes, the phones go quiet until winter.`], rand));
  return out.join(' ');
}

// ── Shared scouting notes ──────────────────────────────────────────────────

/** The eye's bonus from the notes shared this season (0 when none). */
export function notesBonus(state) {
  const season = state?.seasonNum || 1;
  const n = (state?.userTeam?.sharedNotes || []).filter(x => x.season === season).length;
  return Math.min(SHARED_NOTES.max, n * SHARED_NOTES.bonus);
}
/** Do the notes cover this player (on another club: not ours, not a free agent)? */
export const notesCover = (p) => !!p && !!p.teamId && p.teamId !== 'user' && p.group !== 'freeAgent';

// ── The promises ───────────────────────────────────────────────────────────

/** The yes to one of these hellos, kept (on a draft): the notes, or the call to come. */
export function recordGmPromise(draft, teamId, kind, atMs, rand) {
  if (!draft || !teamId || !kind) return null;
  const season = draft.seasonNum || 1;
  if (kind === 'notes') {
    const u = draft.userTeam;
    u.sharedNotes = (u.sharedNotes || []).filter(x => x.season === season && x.teamId !== teamId);
    u.sharedNotes.push({ teamId, season, atMs });
    return { kind, teamId };
  }
  const P = GM_PROMISE[kind];
  if (!P) return null;
  const [lo, hi] = P.days;
  const dueAt = atMs + Math.round((lo + rand() * (hi - lo)) * DAY);
  draft.gmPromises = (draft.gmPromises || []).filter(x => !(x.teamId === teamId && x.kind === kind));
  draft.gmPromises.push({ teamId, kind, season, dueAt, until: dueAt + P.tryDays * DAY });
  return { kind, teamId, dueAt };
}

/** The promised calls whose day has come (and not run out). */
export function duePromises(state, atMs) {
  return (state?.gmPromises || []).filter(x => x.dueAt <= atMs && atMs <= x.until);
}
