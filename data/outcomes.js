/**
 * data/outcomes.js — r399 §122.297 what comes of an answer that put something off.
 *
 * The user (Dec 17): every decision that waits, defers or holds out ("wait for better terms", "defer and risk the
 * fine") has to come to something later, so a decision is never made in a vacuum. A card names one with
 * `_promise: { no: { kind: 'outcome', afterDays: [min, max] | when, params: { key } } }`; when it's due, the promise
 * system (engine/Promises.js `outcome`) picks one of these by weight with the promise's own dice and sends it as a
 * notice: what happened, and what it cost or brought (`land`).
 *
 * Each outcome: { weight, record?: 'good'|'fair'|'poor' (only when the club's record is that), type, subject, open,
 *   more (versions, `{amount}` the money), effects?, money?: { of: 'cost'|'revenue', times, gain? } }.
 * The money is the original's: its price (`cost`, the card's _budgetCost) or what it would have brought (`revenue`).
 * No game numbers in the words; departments write "we".
 */

export const OUTCOMES = {

  // fn3: the early broadcast renewal, waited on. The stakes said it: more if the season holds, less if the record slips.
  fn3_tv: { sender: 'Partnerships', avatar: '💰', tag: 'FINANCE', gmReason: 'money', outcomes: [
    { weight: 3, record: 'good', type: 'good', money: { of: 'revenue', times: 1.5, gain: true },
      subject: ['The network came back with more', 'Waiting on the broadcast deal paid off'],
      open: ['The network came back to the table now that the season is in.', 'Holding out on the broadcast renewal worked.', 'The network called back once the season ended.'],
      more: ['With the year we had, the premium is bigger than the one they first offered: {amount}, paid now.', 'They raised the early-renewal premium to {amount}. The season did the negotiating for us.', 'A season like this one is worth more to them. The new premium is {amount}.'] },
    { weight: 1, record: 'good', type: 'normal', money: { of: 'revenue', times: 0.9, gain: true },
      subject: ['The broadcast deal, done', 'The network renewed'],
      open: ['The network came back once the season was in.', 'We closed the broadcast renewal.', 'The network renewed after the season.'],
      more: ['Even after the year we had, they held close to their first number: {amount}. We waited and got about the same.', 'The premium came in at {amount}, a little under what they offered early. The market was flat.', 'They paid {amount}, near the early offer. Waiting didn\'t move them much.'] },
    { weight: 2, record: 'fair', type: 'normal', money: { of: 'revenue', times: 0.8, gain: true },
      subject: ['The broadcast deal, done', 'The network renewed'],
      open: ['The network came back once the season was in.', 'We closed the broadcast renewal.', 'The broadcast renewal is done.'],
      more: ['A middling year gave us no leverage. The premium is {amount}, less than the early offer.', 'They paid {amount}, under what they offered early. An average season doesn\'t move a network.', 'The premium came in at {amount}. Waiting cost us a little.'] },
    { weight: 1, record: 'fair', type: 'good', money: { of: 'revenue', times: 1.2, gain: true },
      subject: ['The network came back with more', 'A better broadcast deal'],
      open: ['The network came back to the table, and they were keen.', 'A rival network showed interest, and ours noticed.', 'The broadcast renewal came in better than expected.'],
      more: ['Another network\'s interest pushed the premium to {amount}, above the early offer.', 'They went to {amount} to keep us, more than they first offered.', 'With a competitor sniffing around, they paid {amount}.'] },
    { weight: 3, record: 'poor', type: 'bad', money: null, effects: { ownerTrust: -1 },
      subject: ['The network walked', 'No early premium'],
      open: ['The network has moved on from the early renewal.', 'The early-renewal premium is off the table.', 'The network called, and it wasn\'t good news.'],
      more: ['After the season we had, they\'ll wait for the contract to run out and renew on standard terms. No premium.', 'They don\'t want to pay extra for a losing club. We\'re back to standard terms at the end of the deal.', 'With our record, they won\'t pay a premium now. The owner has noticed the money we left on the table.'] },
    { weight: 1, record: 'poor', type: 'normal', money: { of: 'revenue', times: 0.5, gain: true },
      subject: ['A smaller broadcast deal', 'The network renewed, for less'],
      open: ['The network came back, but not with the same number.', 'We closed the broadcast renewal at a lower premium.', 'The network renewed, grudgingly.'],
      more: ['After our season they offered {amount}, about half what was on the table early. We took it.', 'The premium is {amount} now. The record cost us the rest.', 'They paid {amount}. Waiting through a losing year cost us.'] },
  ] },

  // f3: the burst pipe in the visitors' clubhouse, put off at the risk of a league fine.
  f3_pipe: { sender: 'Stadium Ops.', avatar: '🏟️', tag: 'OPERATIONS', gmReason: 'ballpark', outcomes: [
    { weight: 11, type: 'bad', money: { of: 'cost', times: 1.6 },
      subject: ['The league fined us for the pipe', 'A fine for the visitors\' clubhouse'],
      open: ['The league\'s inspector came through the visitors\' clubhouse.', 'The compliance officer followed up on the burst pipe.', 'A visiting club complained, and the league sent someone.'],
      more: ['We were fined and ordered to make the repair right away. With the fine, it came to {amount}.', 'The fine and the rushed repair together came to {amount}, more than fixing it would have cost.', 'They fined us and made us fix it on the spot. All in, {amount}.'] },
    { weight: 9, type: 'normal', money: { of: 'cost', times: 1 },
      subject: ['A warning on the pipe', 'The league let the pipe go with a warning'],
      open: ['The league\'s inspector came through the visitors\' clubhouse.', 'The compliance officer followed up on the burst pipe.', 'The league checked on the visitors\' clubhouse.'],
      more: ['A written warning, no fine. We had to make the repair, at the usual price: {amount}.', 'We got off with a warning. The repair still had to be done, for {amount}.', 'No fine this time. The fix went in at {amount}.'] },
  ] },

  // sp7: the lighting flagged before the first night game, left to watch.
  sp7_lights: { sender: 'Facilities Mgmt.', avatar: '💡', tag: 'OPERATIONS', gmReason: 'ballpark', outcomes: [
    { weight: 9, type: 'bad', money: { of: 'cost', times: 1.5 }, effects: { atmo: -2 },
      subject: ['The lights we were watching failed', 'A bank of lights went out'],
      open: ['The bank of lights we\'d been watching failed during a broadcast.', 'One of the light banks went dark in the middle of a night game.', 'The lighting we put off gave out with the cameras on.'],
      more: ['There was a delay while the crew worked, and the emergency repair came to {amount}. The crowd wasn\'t happy.', 'It held up the game, the broadcast showed a dark outfield, and the rush job cost {amount}.', 'The crowd sat through a delay, and the after-hours crew charged {amount}.'] },
    { weight: 11, type: 'good', money: { of: 'cost', times: 0.5 },
      subject: ['The lights held', 'Good news on the lighting'],
      open: ['The lighting we\'d been watching held up.', 'No trouble from the light banks we flagged.', 'The lighting made it through the stretch we were worried about.'],
      more: ['Our electrician found a cheaper fix in the meantime: {amount}, done on an off day.', 'We had it looked at on an off day, and the fix was smaller than quoted: {amount}.', 'An off-day repair took care of it for {amount}, about half the original estimate.'] },
  ] },

  // sp3: the scoreboard software update, put off to a window in the season.
  sp3_scoreboard: { sender: 'Stadium Ops.', avatar: '🏟️', tag: 'OPERATIONS', gmReason: 'ballpark', outcomes: [
    { weight: 12, type: 'normal', money: { of: 'cost', times: 1.25 },
      subject: ['The scoreboard update is done', 'We found the window for the scoreboard'],
      open: ['We found a window for the scoreboard update on an off day.', 'The scoreboard update went in between homestands.', 'The deferred scoreboard update is finished.'],
      more: ['Working around the schedule meant overtime: {amount}, a little more than in the spring.', 'Fitting it in mid-season cost some overtime. It came to {amount}.', 'It ran {amount} with the overtime, but it\'s done.'] },
    { weight: 8, type: 'bad', money: { of: 'cost', times: 1.5 }, effects: { atmo: -2 },
      subject: ['The scoreboard froze', 'A scoreboard failure mid-game'],
      open: ['The scoreboard froze during a game before we got to the update.', 'The old scoreboard software crashed mid-game.', 'Before we found a window, the scoreboard went down during a game.'],
      more: ['The crowd went innings without a score, and the overnight fix cost {amount}.', 'Fans watched a frozen board for a few innings. The emergency update ran {amount}.', 'It was down for most of the game, and fixing it overnight came to {amount}.'] },
  ] },

  // sp5: the preseason security audit's fixes, skipped.
  sp5_security: { sender: 'Security Dept.', avatar: '🔐', tag: 'OPERATIONS', gmReason: 'ballpark', outcomes: [
    { weight: 11, type: 'good', money: null,
      subject: ['The security gaps held', 'No trouble from the audit\'s list'],
      open: ['A month into the season, nothing has come of the gaps the audit found.', 'The areas the audit flagged have been quiet.', 'So far, so good on the security audit we skipped.'],
      more: ['We\'re adding a guard at the worst of them out of our own budget, and we\'ll keep watching.', 'The extra patrols are covering it for now.', 'We\'ve moved people around to cover it. It\'s holding.'] },
    { weight: 9, type: 'bad', money: { of: 'cost', times: 1.2 }, effects: { atmo: -1, ownerTrust: -1 },
      subject: ['A security incident', 'Trouble at one of the gaps the audit found'],
      open: ['A fan got into a restricted area through one of the gaps the audit found.', 'One of the spots the audit flagged was where it happened.', 'Someone got past the gate the audit warned us about.'],
      more: ['Nobody was hurt, but it made the news and the owner asked why it wasn\'t fixed. We\'ve done the work now: {amount}.', 'It was handled, but the story ran and the owner wasn\'t pleased. The fixes went in after all, for {amount}.', 'No one was hurt. The local news had it, and the work we skipped is done now, at {amount}.'] },
  ] },

  // fn1: the overspend warning, answered by keeping the spending as it is.
  fn1_overspend: { sender: 'Finance Office', avatar: '📉', tag: 'FINANCE', gmReason: 'money', outcomes: [
    { weight: 12, type: 'bad', money: { fixed: 50 }, effects: { ownerTrust: -1 },
      subject: ['The overspend is back', 'Over budget again'],
      open: ['The overspend we talked about is back on this month\'s books.', 'We\'re over budget again, in the same places as before.', 'The spending we kept as it was ran over again.'],
      more: ['Another {amount} came out of club funds, and the owner has seen the numbers.', 'It cost another {amount}. The owner asked us about it.', 'Club funds took another {amount}, and ownership noticed.'] },
    { weight: 8, type: 'good', money: null,
      subject: ['The spending held', 'No overspend this month'],
      open: ['The overspend didn\'t repeat this month.', 'This month\'s books came in on budget.', 'Good news from the monthly numbers.'],
      more: ['A strong gate covered the gap. Keeping the spending worked out, this time.', 'Revenue came in high enough to cover it. We\'re even.', 'The money came in ahead of what we spent. No harm done.'] },
  ] },

  // od_field_project: the groundskeeper's off-day project, held for later.
  od_field_project: { sender: 'Head Groundskeeper', avatar: '🌱', tag: 'FACILITIES', gmReason: 'ballpark', outcomes: [
    { weight: 12, type: 'bad', money: { of: 'cost', times: 2 },
      subject: ['The storm found the field', 'The field work we held off on'],
      open: ['The storm came through before we got to the field work.', 'Heavy rain hit the field we were going to prepare.', 'The weather beat us to the project we put off.'],
      more: ['The cleanup took the crew two long days and cost {amount}, about twice what the project would have.', 'Getting it playable again cost {amount}, double the original job.', 'The fix after the storm came to {amount}. Doing it first would have been cheaper.'] },
    { weight: 8, type: 'good', money: { of: 'cost', times: 1 },
      subject: ['The field project is done', 'A dry stretch, and the field work got done'],
      open: ['A dry stretch gave us time for the field project.', 'The weather held, and we got the field work done.', 'No storms yet, and the project is finished.'],
      more: ['It went in at the usual price, {amount}, on a quiet morning.', 'It cost {amount}, the same as before, and the field is ready for the next storm.', 'We did it for {amount}. Lucky with the weather.'] },
  ] },
};
