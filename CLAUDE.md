# The Front Office: rules for every session

`BGM_Rebuild_Plan.md` is the record of every design decision. Read the relevant sections before a structural change, and append each release at the end (§122.x).

## The line between the GM and the manager (§122.214, settled)

Read this before writing or changing any message.

- **The GM (the user) decides:**
  - who's on the club and who starts: the lineup (who plays and where), the bench, rest days, the rotation order, bullpen roles;
  - trades, free agents, waivers, call-ups, the IL, contracts;
  - the staff, the money, the ballpark, the fans, the press, the weather calls at home;
  - serious discipline: fines, suspensions, anything touching a contract or the press.
- **The manager decides:** the batting order, the game's style and strategy (the hook, the running game), everything once the game starts (pitch counts included), and any gap the GM leaves open. The GM's lever over style is hiring the manager.
- **Pregame work and coaching** are the manager's and the coaches'. They reach the GM only when they need money, the field, staff or travel, or a regular's playing time.
- **Small clubhouse matters** (curfews, music, spats) are the manager's. Fines and suspensions are the GM's.
- **Strategy:** no message asks the GM to set strategy or in-game workload, as a one-off or as a standing policy.

**Enforced by** `engine/GmLine.js` and `tools/harness/check-gm-line.mjs`. Every decision message must be the GM's for a reason: `roster`, `deal`, `staff`, `money`, `ballpark`, `fans`, `press`, `discipline`, `weather` or `relations`.
- The reason is either named on the message (`_gmReason: 'money'`) or derived from its cost, its roster action, or the department it comes from.
- A decision from the manager or a coach with no reason fails.
- So does a staff decision that talks practice or strategy without naming its reason.

## Messages

- Read the existing messages on a topic before writing a new one. No duplicates (`check-duplicates`).
- Every message has a real consequence. The day plan is a ceiling, never a quota.
- Varied wording: write messages in parts (`MessageParts.compose`, `composeText`).
- A department writes "we"; a person never names themselves. Staff tone follows the relationship (`Say.js`).
- Use gender-neutral text. There are no minor leagues.

## Code

- Pure engines never import `StateManager`.
- `lineupSlots` is the source of truth for active hitters.
- ES modules only.
- Use the `wire()` listener pattern in screens.
- The game is live-only: no advance button.
- Release steps: `node --check` every changed file, then all `check-*.mjs` (`tools/harness/ci-checks.sh`), the records, `sim-season.js`, and the screen tests. Bump `sw.js` `CACHE_VERSION` and `ui/App.js` `APP_VERSION` together (`tfo-v2-rNNN`), commit, push, and update the plan doc.
