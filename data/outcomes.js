/**
 * data/outcomes.js — r399 §122.297 what comes of an answer that put something off.
 *
 * The user (Dec 17): every decision that waits, defers or holds out ("wait for better terms", "defer and risk the
 * fine") has to come to something later, so a decision is never made in a vacuum. A card names one with
 * `_promise: { no: { kind: 'outcome', afterDays: [min, max] | when, params: { key } } }`; when it's due, the promise
 * system (engine/Promises.js `outcome`) picks one of these by weight with the promise's own dice and sends it as a
 * notice: what happened, and what it cost or brought (`land`).
 *
 * An outcome set may be `about: 'player'` (the promise's player: `{player}` and `{club}` in the words, and each outcome
 * `player: 'signed' | 'free'` by where they are now; on our club already, nothing is sent) or come from a coach (`staff`).
 * r402 §122.300 weather is never luck: a set with `weather: { from: 'made' | hoursBefore, wet, dry }` (inches at our park in
 * that window, the radar's model) gives each outcome `weather: 'wet' | 'dry' | 'mixed'`, and only the one that fits the sky is told.
 * An outcome may be `none: true`: nothing came of it (no message; remembered as quiet for the next time).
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
  od_field_project: { sender: 'Head Groundskeeper', avatar: '🌱', tag: 'FACILITIES', gmReason: 'ballpark',
    weather: { from: 'made', wet: 1.0, dry: 0.3 }, outcomes: [   // (r402 the storm only if there was one)
    { weight: 1, weather: 'wet', type: 'bad', money: { of: 'cost', times: 2 },
      subject: ['The storm found the field', 'The field work we held off on'],
      open: ['The storm came through before we got to the field work.', 'Heavy rain hit the field we were going to prepare.', 'The weather beat us to the project we put off.'],
      more: ['The cleanup took the crew two long days and cost {amount}, about twice what the project would have.', 'Getting it playable again cost {amount}, double the original job.', 'The fix after the storm came to {amount}. Doing it first would have been cheaper.'] },
    { weight: 1, weather: 'mixed', type: 'normal', money: { of: 'cost', times: 1.3 },
      subject: ['The field project, between showers', 'The field work got done, slowly'],
      open: ['We got the field project done between the showers.', 'The rain kept stopping us, but the field work is finished.', 'Between the wet days, the crew finished the project.'],
      more: ['Working around the weather added overtime: {amount}.', 'The stops and starts pushed it to {amount}.', 'It came to {amount} with the extra hours, and the field is ready.'] },
    { weight: 1, weather: 'dry', type: 'good', money: { of: 'cost', times: 1 },
      subject: ['The field project is done', 'A dry stretch, and the field work got done'],
      open: ['A dry stretch gave us time for the field project.', 'The weather held, and we got the field work done.', 'No storms yet, and the project is finished.'],
      more: ['It went in at the usual price, {amount}, on a quiet morning.', 'It cost {amount}, the same as before, and the field is ready for the next storm.', 'We did it for {amount}. Lucky with the weather.'] },
  ] },
  // r400 §122.298 batch 2: the people and the timing.

  // f4: the infield resurfacing, waiting for our usual crew.
  f4_crew: { sender: 'Head Groundskeeper', avatar: '🌱', tag: 'FACILITIES', gmReason: 'ballpark', outcomes: [
    { weight: 12, type: 'normal', money: { of: 'cost', times: 1.3 }, effects: { morale: 3 },
      subject: ['Our crew resurfaced the infield', 'The infield is done'],
      open: ['Our usual crew got to the infield during the road trip.', 'The resurfacing is finished, done by our own people.', 'The infield work we waited on is done.'],
      more: ['Without the contractor\'s discount it came to {amount}, but the players noticed the first ground ball.', 'It ran {amount} at our crew\'s rates, more than the outside offer, and the surface is true again.', 'Our crew charged {amount}. The players were glad to see it.'] },
    { weight: 8, type: 'bad', money: null, effects: { morale: -1 },
      subject: ['Our crew can\'t get to the infield', 'No window for the infield'],
      open: ['Our usual crew is booked through the season.', 'The crew we waited for can\'t fit the infield in.', 'No window for our own crew this season.'],
      more: ['The infield stays as it is, and the players keep mentioning the hops.', 'The surface stays as it is. The infielders aren\'t thrilled.', 'The bad hops stay, and the infielders have noticed.'] },
  ] },

  // sc3: the international prospect we passed on for now. Where they are when it comes due.
  sc3_prospect: { sender: 'Scouting', avatar: '🔭', tag: 'SCOUTING', gmReason: 'roster', about: 'player', outcomes: [
    { weight: 1, player: 'signed', type: 'normal',
      subject: ['The prospect we passed on signed', 'Another club moved in'],
      open: ['{player}, the international prospect we passed on, has signed with {club}.', 'Another club moved in: {player} signed with {club}.', '{club} flew {player} in and signed them.'],
      more: ['We\'ll see how it looks in a few years.', 'Nothing to do now but watch how they develop.', 'It happens. We\'ll keep an eye on how they come along.'] },
    { weight: 1, player: 'free', type: 'normal',
      subject: ['The prospect we passed on, still unsigned', 'No one has signed the prospect yet'],
      open: ['{player}, the international prospect we passed on, is still unsigned.', 'Nobody has moved on {player} yet.', 'The prospect we passed on, {player}, is still out there.'],
      more: ['They\'re in the free-agent pool if you want to make an offer, without a workout to go on.', 'The family is still waiting on offers; the free-agent list has them if you want a second look.', 'Still available in free agency, if you change your mind.'] },
  ] },

  // bg12: the hitting coach's "we'll see" about something small in a swing.
  bg12_swing: { staff: { role: 'hittingCoach', title: 'Hitting Coach' }, avatar: '🎯', tag: 'CULTURE', gmReason: 'staff', outcomes: [
    { weight: 1, type: 'good', money: null,
      subject: ['The swing sorted itself out', 'Good news on that swing'],
      open: ['That small thing I flagged in the swing has worked itself out.', 'The swing issue I mentioned is gone.', 'Working it into the routine did the job.'],
      more: ['The normal work was enough. Bat speed is back where it was.', 'A few rounds of the usual work fixed it.', 'No extra session needed after all.'] },
    { weight: 1, type: 'bad', money: null, effects: { morale: -1 },
      subject: ['That swing got worse', 'The swing issue is still there'],
      open: ['The thing I flagged in the swing has gotten worse.', 'The normal routine didn\'t fix the swing issue.', 'That small swing flaw has grown.'],
      more: ['It\'s showing up in at-bats now, and the frustration is starting to show too.', 'It\'s costing at-bats, and it\'s getting into their head.', 'The results show it, and so does the mood around the cage.'] },
  ] },

  // tier_fa_interest: the decorated veteran's early call, "not the right time". When free agency opens.
  tier_fa_veteran: { sender: 'Scouting', avatar: '🔍', tag: 'ROSTER', gmReason: 'roster', outcomes: [
    { weight: 13, type: 'normal', money: null,
      subject: ['The veteran signed elsewhere', 'The veteran who called us has a new club'],
      open: ['The decorated veteran whose agent called us in the season signed early, somewhere else.', 'The veteran we told it wasn\'t the right time has a new home.', 'The veteran who reached out to us in the season didn\'t make it to the open market.'],
      more: ['The agent told us they went where the interest came first.', 'They went to the club that showed interest early.', 'The early interest elsewhere made the difference.'] },
    { weight: 7, type: 'good', money: null, effects: { morale: 1 },
      subject: ['The veteran\'s agent called again', 'A second call about the veteran'],
      open: ['The decorated veteran\'s agent called back now that free agency is open.', 'The veteran we passed on in the season is on the market, and their agent called us first.', 'The veteran\'s agent is back on the phone.'],
      more: ['They still like what we\'re building. They\'re in the free-agent pool if you want to make an offer.', 'The interest is still there. Free agency has them if you want to talk.', 'It isn\'t too late. They\'re on the market now, and they\'d take our call.'] },
  ] },

  // wt_fanfest: the winter fan fest, put off to the spring. A smaller fan day at camp.
  wt_fanfest_spring: { sender: 'PR Dept.', avatar: '🎪', tag: 'MARKETING', gmReason: 'fans',
    weather: { hoursBefore: 24, wet: 0.3, dry: 0.3 }, outcomes: [   // (r402 rained out only if it rained)
    { weight: 1, weather: ['dry', 'mixed'], type: 'good', money: { of: 'cost', times: 0.6 }, effects: { atmo: 2 },
      subject: ['The spring fan day', 'Fans at camp'],
      open: ['We held the fan day at camp, as we said we would in the winter.', 'The fan day we pushed to the spring happened at camp.', 'Camp opened its gates for the fan day.'],
      more: ['Smaller than a January fan fest, and cheaper at {amount}, but the families who came had a great morning.', 'It cost {amount}, less than the winter version, and the crowd was happy to be close to the players.', 'A good turnout for {amount}. The fans liked seeing the new faces up close.'] },
    { weight: 1, weather: 'wet', type: 'bad', money: { of: 'cost', times: 0.3 },
      subject: ['The spring fan day was rained out', 'Rain on the fan day'],
      open: ['The fan day at camp was rained out.', 'The weather wiped out the spring fan day.', 'We had to call off the fan day at camp.'],
      more: ['We\'d already paid {amount} for the setup. The fans who came got rain checks for a game.', 'The setup cost {amount} and the rain took the rest.', 'It cost us {amount} for nothing but wet tents.'] },
  ] },
  // r401 §122.299 wt_scarves: the Opening Day scarves, ordered in the winter. Word comes as spring opens.
  wt_scarves_day: { sender: 'Community Relations', avatar: '🎟️', tag: 'CULTURE', gmReason: 'fans', learn: 0.5, outcomes: [
    { weight: 20, type: 'bad', money: null, effects: { atmo: -2 },
      subject: ['The scarves are running late', 'A problem with the Opening Day scarves'],
      open: ['The scarf shipment is stuck, and it won\'t make Opening Day.', 'The supplier missed the date on the scarves.', 'Bad news on the scarves: they\'re late.'],
      more: ['We\'ll hand out what we have and mail the rest, but about half the fans will miss out at the gate.', 'Half the order will be here in time. The other half comes in May, and we\'ve already had to tell the season-ticket holders.', 'We announced them for Opening Day, and now we have to walk it back. The fans aren\'t happy.'] },
    { weight: 15, type: 'good', money: null, effects: { atmo: 2 },
      subject: ['The scarves caught on', 'Everyone wants a scarf'],
      open: ['The scarves are already a thing, and Opening Day hasn\'t happened yet.', 'The preview photos of the scarves went over big.', 'Fans have been asking about the scarves all spring.'],
      more: ['Season-ticket holders want extras, and the fan pages are planning a scarf wave for the first pitch.', 'People are planning to bring them every game. That\'s the kind of thing a crowd grows around.', 'They\'re already being called a tradition. The crowd will be wearing them all year.'] },
    { weight: 65, none: true },
  ] },
  // r402 §122.300 wt_flyover: the Opening Day flyover, requested in the winter. The word comes as spring opens (never the weather).
  wt_flyover_word: { sender: 'Stadium Ops.', avatar: '✈️', tag: 'OPERATIONS', gmReason: 'fans', outcomes: [
    { weight: 20, type: 'bad', money: null, effects: { atmo: -1 },
      subject: ['No flyover for Opening Day', 'The flyover was called off'],
      open: ['The base called: the jets for our Opening Day flyover have been reassigned.', 'Our flyover request was pulled for an operational need.', 'The military canceled our Opening Day flyover.'],
      more: ['There\'s no appeal. We\'d already announced it, and fans have been asking.', 'It happens with flyovers. The fans who were looking forward to it are disappointed.', 'We\'ll announce it, but some of the Opening Day buzz just went out of the room.'] },
    { weight: 15, type: 'good', money: null, effects: { atmo: 2 },
      subject: ['The flyover crew wants to meet the team', 'Good news on the flyover'],
      open: ['The flyover is confirmed, and the crew asked to meet the players.', 'The base is sending its demonstration team for Opening Day.', 'The flyover is on, with a bigger formation than we asked for.'],
      more: ['The pilots will throw out a first pitch too. People are already talking about it.', 'It\'s the kind of moment Opening Day photos are made of.', 'The announcement went over big. Opening Day just got bigger.'] },
    { weight: 65, none: true },
  ] },
};

// ── r406 §122.304 a result is a decision (§122.228): each outcome's response. The result lands with the word; the first
// answer costs something and gives something (its price: a number in $K, or a share of the original's), the second is
// free, or Thank You. Keyed `set:index`.
const TY = { thanks: true };
const ASKS = {
  'fn3_tv:0': { yes: { label: ['Add a Promotional Series With Them', 'Throw In a Player Feature'], fx: { ownerTrust: 1, morale: -1 }, msg: ['A promotional series is in. The owner liked it; the players gave up some time.'] }, no: { label: ['Take the Deal As Is', 'Sign It'], msg: ['Signed as is.'] } },
  'fn3_tv:1': { yes: { label: ['Add Promotional Spots for a Bit More', 'Trade Some Access for More'], money: { of: 'revenue', times: 0.15 }, fx: { morale: -1 }, msg: ['A little more money for some of the players\' time.'] }, no: { label: ['Take It', 'Sign It'], msg: ['Signed.'] } },
  'fn3_tv:2': { yes: { label: ['Add Promotional Spots for a Bit More', 'Trade Some Access for More'], money: { of: 'revenue', times: 0.15 }, fx: { morale: -1 }, msg: ['A little more money for some of the players\' time.'] }, no: { label: ['Take It', 'Sign It'], msg: ['Signed.'] } },
  'fn3_tv:3': { yes: { label: ['Add a Promotional Series With Them', 'Throw In a Player Feature'], fx: { ownerTrust: 1, morale: -1 }, msg: ['A promotional series is in. The owner liked it; the players gave up some time.'] }, no: { label: ['Take the Deal As Is', 'Sign It'], msg: ['Signed as is.'] } },
  'fn3_tv:4': { yes: { label: ['Offer Them a Smaller Deal Now', 'Take Less to Keep Them'], money: { of: 'revenue', times: 0.3 }, fx: { ownerTrust: -1 }, msg: ['A small premium, taken on their terms. The owner wasn\'t happy with the bargain.'] }, no: { label: ['Let the Contract Run Out', 'Standard Terms, Then'], msg: ['Standard terms when the deal ends.'] } },
  'fn3_tv:5': { yes: { label: ['Add Promotional Spots for a Bit More', 'Trade Some Access for More'], money: { of: 'revenue', times: 0.1 }, fx: { morale: -1 }, msg: ['A little more, for some of the players\' time.'] }, no: { label: ['Take It', 'Sign It'], msg: ['Signed.'] } },
  'f3_pipe:0': { yes: { label: ['Appeal the Fine', 'Fight the Fine'], cost: 5, luck: { p: 0.5, money: { of: 'cost', times: 0.4 }, won: ['The appeal cut the fine. Worth the fees.'], lost: ['The appeal failed. The fees are on top.'] } }, no: { label: ['Pay It and Move On', 'Pay It'], msg: ['Paid.'] } },
  'f3_pipe:1': { yes: { label: ['Upgrade the Whole Visiting Clubhouse', 'Bring It Up to Standard'], cost: { of: 'cost', times: 0.5 }, fx: { ownerTrust: 1 }, msg: ['The visiting clubhouse is up to standard. The league noticed, and so did the owner.'] }, no: { label: ['Leave It at the Repair', 'That\'s Enough'], msg: ['Just the repair.'] } },
  'sp7_lights:0': { yes: { label: ['Comp the Fans From That Night', 'Tickets for Everyone Who Sat Through It'], cost: { of: 'cost', times: 0.5 }, fx: { atmo: 1 }, msg: ['Everyone from that night gets a ticket back.'] }, no: { label: ['An Apology on the Broadcast', 'Apologize and Move On'], msg: ['An apology on the broadcast.'] } },
  'sp7_lights:1': { yes: { label: ['Upgrade to LED While We\'re At It', 'Go to LED Now'], cost: { of: 'cost', times: 1 }, fx: { atmo: 1 }, msg: ['The lights are LED now. The field has never looked better on TV.'] }, no: TY },
  'sp3_scoreboard:0': { yes: { label: ['Add a New Graphics Package Too', 'Freshen the Graphics While It\'s Open'], cost: { of: 'cost', times: 0.5 }, fx: { atmo: 1 }, msg: ['New graphics on the board. The crowd noticed.'] }, no: { label: ['That\'s Enough', 'Leave It There'], msg: ['That\'s enough.'] } },
  'sp3_scoreboard:1': { yes: { label: ['Comp the Fans From That Game', 'Tickets for That Night\'s Crowd'], cost: { of: 'cost', times: 0.5 }, fx: { atmo: 1 }, msg: ['That night\'s crowd gets tickets back.'] }, no: { label: ['Apologize and Move On', 'An Apology on the Board'], msg: ['An apology on the board.'] } },
  'sp5_security:0': { yes: { label: ['Make the Fixes Now While It\'s Quiet', 'Fix It Before Anything Happens'], cost: { of: 'cost', times: 1 }, fx: { ownerTrust: 1 }, msg: ['The fixes are in. The owner was glad to hear it.'] }, no: { label: ['Keep Covering It With Staff', 'Stay With the Patrols'], msg: ['The patrols stay on it.'] } },
  'sp5_security:1': { yes: { label: ['Reach Out to the Fans Who Were There', 'Call the Section That Saw It'], cost: { of: 'cost', times: 0.3 }, fx: { atmo: 1 }, msg: ['We called the section, with tickets.'] }, no: { label: ['Let the Fixes Speak', 'Leave It at the Fixes'], msg: ['The fixes will speak for themselves.'] } },
  'fn1_overspend:0': { yes: { label: ['Approve the Cuts Now', 'Make the Cuts'], fx: { ownerTrust: 1, morale: -2 }, msg: ['The cuts are made. The owner is relieved; the staff felt it.'] }, no: { label: ['Keep Spending As Is', 'Hold Steady'], msg: ['Spending holds.'] } },
  'fn1_overspend:1': { yes: { label: ['Put the Surplus Toward the Players\' Lounge', 'Spend It on the Players'], cost: 15, fx: { morale: 1 }, msg: ['The players\' lounge got an upgrade.'] }, no: TY },
  'od_field_project:0': { yes: { label: ['Buy Better Field Covers', 'New Covers for the Next Storm'], cost: { of: 'cost', times: 1 }, fx: { morale: 1 }, msg: ['New covers are in. The players like the field.'] }, no: { label: ['Leave It at the Cleanup', 'That\'s Enough'], msg: ['Just the cleanup.'] } },
  'od_field_project:1': { yes: { label: ['Finish the Warning Track Too', 'Do the Track While the Crew Is On It'], cost: { of: 'cost', times: 0.5 }, fx: { morale: 1 }, msg: ['The warning track is done too.'] }, no: { label: ['That\'s Enough', 'Leave It There'], msg: ['That\'s enough.'] } },
  'od_field_project:2': { yes: { label: ['Do the Bullpen Mounds Too', 'Redo the Mounds While It\'s Dry'], cost: { of: 'cost', times: 0.5 }, fx: { morale: 1 }, msg: ['The bullpen mounds are redone. The pitchers noticed.'] }, no: { thanks: { staff: 'groundskeeper' } } },
  'f4_crew:0': { yes: { label: ['Add the Outfield Edging', 'Edge the Outfield Too'], cost: { of: 'cost', times: 0.3 }, fx: { morale: 1 }, msg: ['The outfield edges are done too.'] }, no: { thanks: { staff: 'groundskeeper' } } },
  'f4_crew:1': { yes: { label: ['Pay the Outside Contractor After All', 'Book the Contractor'], cost: { of: 'cost', times: 1 }, fx: { morale: 2 }, msg: ['The contractor resurfaced it on the next trip. The infielders are happy.'] }, no: { label: ['Live With the Hops', 'Leave It'], msg: ['The infield stays as it is.'] } },
  'sc3_prospect:0': { yes: { label: ['Keep an Eye on Them', 'Watch Them From Here'], onYes: 'result_option', fields: { _resultOpt: 'star' }, msg: ['They\'re on our watch list.'] }, no: TY },
  'sc3_prospect:1': { yes: { label: ['Fly Them Over After All', 'Bring Them In for the Workout'], cost: { of: 'cost', times: 1 }, onYes: 'intl_workout', player: 'intl_player', msg: ['They\'re coming in for the workout.'] }, no: { label: ['Let Them Go', 'Pass Again'], msg: ['We passed again.'] } },
  'bg12_swing:0': { yes: { label: ['Tell the Hitter Well Done', 'A Word of Praise'], fx: { morale: 1 }, msg: ['Word got to the hitter.'] }, no: { thanks: { staff: 'hittingCoach' } } },
  'bg12_swing:1': { yes: { label: ['Schedule the Focused Session Now', 'Pay for the Extra Session'], cost: 10, fx: { morale: 1 }, msg: ['The focused session is on the schedule.'] }, no: { label: ['Leave It in the Routine', 'Stay the Course'], msg: ['It stays in the routine.'] } },
  'tier_fa_veteran:0': { yes: { label: ['Have Scouting Send a Shortlist', 'Ask Scouting Who Else Is Out There'], cost: 5, fx: { ownerTrust: 1 }, msg: ['Scouting is putting a shortlist together. The owner liked the diligence.'] }, no: TY },
  'tier_fa_veteran:1': { yes: { label: ['Tell the Agent We\'re Interested', 'Call the Agent Back'], fx: { morale: 1 }, msg: ['The agent knows we\'re interested. The room heard about it.'] }, no: TY },
  'wt_fanfest_spring:0': { yes: { label: ['Send the Families Home With Schedules', 'A Schedule and a Thank-You for Everyone'], cost: 5, fx: { atmo: 1 }, msg: ['Everyone went home with a schedule and a thank-you.'] }, no: TY },
  'wt_fanfest_spring:1': { yes: { label: ['Give Everyone Who Came Tickets', 'Tickets for the Fans Who Showed Up'], cost: { of: 'cost', times: 0.3 }, fx: { atmo: 1 }, msg: ['The fans who came get tickets.'] }, no: { label: ['Let the Rain Checks Do', 'Leave It at the Rain Checks'], msg: ['The rain checks will do.'] } },
  'wt_scarves_day:0': { yes: { label: ['Mail the Rest to Every Fan Who Missed Out', 'Send Scarves to Everyone We Missed'], cost: 10, fx: { atmo: 1 }, msg: ['The rest are going out by mail.'] }, no: { label: ['Hand Out What We Have', 'First Come, First Served'], msg: ['First come, first served.'] } },
  'wt_scarves_day:1': { yes: { label: ['Order a Second Run for the Team Store', 'Stock the Store With Them'], cost: 10, money: { fixed: 20 }, msg: ['A second run is in the store, and selling.'] }, no: TY },
  'wt_flyover_word:0': { yes: { label: ['Book a Local Air Show Team Instead', 'Find Another Flyover'], cost: 15, fx: { atmo: 1 }, msg: ['A local air show team will do it instead.'] }, no: { label: ['Go Without', 'Skip It This Year'], msg: ['No flyover.'] } },
  'wt_flyover_word:1': { yes: { label: ['Host the Pilots at the Game', 'Seats and a Dinner for the Crew'], cost: 5, fx: { atmo: 1 }, msg: ['The pilots will be our guests.'] }, no: TY },
};
for (const [k, a] of Object.entries(ASKS)) { const [set, i] = k.split(':'); const o = OUTCOMES[set]?.outcomes?.[+i]; if (o) o.ask = a; }
