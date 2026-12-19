/**
 * data/cards-live.js — r383 §122.284 the live messages: a quick decision during one of our games, from what happens in
 * it (engine/LiveMoments.js) — each lands as its play is shown, has a few minutes to answer (LIVE.window), and, left
 * unanswered, it passes and costs nothing (r394 §122.292). In versions, filled with the game's
 * facts ({lv_…}); a kind that comes back can say so (`againAtLeast`), and the versions rotate across seasons.
 *
 *   lv_no_hitter      a no-hitter through seven (home: commemorative tickets and the broadcast; road: the press after)
 *   lv_milestone_ball a first home run in the league or a round career number, caught by a fan: a signed bat for the ball
 *   lv_extra          the 11th over and tied: keep the concession stands open
 *   lv_blowout        seven or more after the top of the 7th: let fans move down to better seats
 *   lv_benches        one of ours hit, and the benches empty: a statement from the club, or nothing
 *   lv_crowd          a full house: open the extra concession carts
 *   lv_grand_slam     a grand slam of ours: the sponsor's giveaway at the next home game
 *   lv_tie_beer       tied into the 7th: keep beer sales open one more inning
 *   lv_rally          a late rally, the crowd on its feet: the video board's big package
 *   lv_proposal       a proposal planned for the 7th-inning stretch: comp the couple
 *   lv_bees           bees by a dugout: the beekeeper now, or wait it out
 *   lv_fan_on_field   a fan on the field: a lifetime ban, or the usual ejection
 *   lv_celebrity      a celebrity in the stands: the video board, or an invitation to the booth
 *   lv_video_board    the video board goes down: the emergency crew, or the backup
 *   lv_weather        a cold or hot game: free hot chocolate, or the cooling stations
 *   lv_last_train     a long game and the last train: ask the transit authority to hold it
 *   lv_rival_fans     the rivals' fans out in force: more security in those sections
 */

export const LIVE_POOL = Object.freeze([
  { id: 'lv_no_hitter', _live: 'noHitter', _gmReason: 'fans', _tier: 'optional', from: 'dept:marketing', sender: 'Marketing', tag: 'MARKETING', avatar: '🎟️', type: 'urgent',
    parts: {
      open: [
        { text: 'No hits for {lv_opp} through seven innings. The park is buzzing.', when: { angle: 'home' } },
        { text: 'Seven innings and {lv_opp} still has no hits. Everybody here knows it.', when: { angle: 'home' } },
        { text: 'We have a no-hitter going through seven against {lv_opp}.', when: { angle: 'home' } },
        { text: '{lv_opp} has no hits through seven. Nobody in the press box is talking.', when: { angle: 'road' } },
        { text: 'A no-hitter through seven innings in {lv_opp}\'s park.', when: { angle: 'road' } },
        { text: 'Through seven, {lv_opp} hasn\'t had a hit.', when: { angle: 'road' } },
        { text: 'Another one going: no hits for {lv_opp} through seven.', when: { againAtLeast: 1 } },
      ],
      ask: [
        { text: 'If we order commemorative tickets and a certificate run now, they\'re ready at the gates the moment it ends. It costs {misc_cost_xs}, and we eat it if it gets broken up.', when: { angle: 'home' } },
        { text: 'We can have the printer on standby for commemorative tickets and tell the broadcast to stay with it ({misc_cost_xs}, whether it holds or not).', when: { angle: 'home' } },
        { text: 'The printer can start on keepsake tickets now for {misc_cost_xs}, money spent either way.', when: { angle: 'home' } },
        { text: 'We\'d like to set up a press availability for afterward, so we\'re ready if it holds.', when: { angle: 'road' } },
        { text: 'If it holds, the writers will want the front office. We can have a room ready.', when: { angle: 'road' } },
      ],
      close: ['Quick call?', 'We need to know now.', 'Go or wait?', 'Your call, fast.'],
    },
    subject: ['No hits through seven', 'A no-hitter going', 'Through seven: no hits', 'Do we get ready?'],
    preview: ['No hits through seven…', 'A no-hitter going…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Get Ready', 'Do It Now', 'Yes, Set It Up'], noLabel: ['Don\'t Jinx It', 'Wait', 'Not Yet'],
    yesMsg: ['Ready if it holds.', 'Set, either way.'], noMsg: ['We\'ll wait and see.', 'Nothing until it\'s done.'],
    yesEffect: { atmo: 2 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_milestone_ball', _live: 'milestoneBall', _gmReason: 'fans', _tier: 'optional', from: 'dept:fan_relations', sender: 'Fan Relations', tag: 'MARKETING', avatar: '⚾', type: 'urgent',
    parts: {
      open: [
        { text: 'That was {lv_player}\'s {lv_which}, and a fan in the stands has the ball.', when: { angle: 'first' } },
        { text: '{lv_player}\'s {lv_which} just landed with a fan.', when: { angle: 'first' } },
        { text: 'A fan caught {lv_player}\'s {lv_which}.', when: { angle: 'first' } },
        { text: '{lv_player} just hit the {lv_which}. A fan has that ball.', when: { angle: 'round' } },
        { text: 'The {lv_which} for {lv_player}, and it\'s in a fan\'s glove.', when: { angle: 'round' } },
        { text: 'A fan is holding {lv_player}\'s {lv_which}.', when: { angle: 'round' } },
      ],
      ask: [
        'We can send someone now and offer a signed bat and two tickets for it (about {misc_cost_xs}). Once they leave the park, it\'s gone.',
        'A signed bat and a meet-and-greet, about {misc_cost_xs}, usually gets the ball back, if we move before they head out.',
        'We\'d like to offer a signed bat and tickets for the ball, about {misc_cost_xs}, before the inning\'s over.',
        { text: 'Same play as last time: a signed bat for the ball, while they\'re still in their seat.', when: { againLast: 'yes' } },
      ],
      close: ['Go get it?', 'Should we?', 'Quick yes or no?'],
    },
    subject: ['{lv_player}\'s ball is in the stands', 'The {lv_which}: get the ball?', 'A ball worth keeping'],
    preview: ['A fan has {lv_player}\'s ball…', 'The {lv_which}…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Get the Ball', 'Make the Offer', 'Go Now'], noLabel: ['Let Them Keep It', 'Leave It', 'No'],
    yesMsg: ['The ball is back, and the fan has a bat and a story.', 'Done: the ball for a signed bat.'], noMsg: ['The fan kept the ball.', 'It went home with the fan.'],
    yesEffect: { morale: 1, atmo: 1 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_extra', _live: 'extra', _gmReason: 'money', _tier: 'optional', from: 'dept:concessions', sender: 'Concessions', tag: 'OPERATIONS', avatar: '🌭', type: 'urgent',
    parts: {
      open: ['We\'re going to the {lv_inning}, and the stands are closing on schedule.', 'Still tied, on to the {lv_inning}. Our stands shut after the 9th.', 'Extra innings, the {lv_inning} next, and the food runs out soon.',
             { text: 'Extras again, into the {lv_inning}.', when: { againAtLeast: 1 } }],
      ask: ['Keeping a few stands open costs us {misc_cost_xs} in staff.', 'We can keep the main stands open for {misc_cost_xs} in overtime.', 'Overtime for the stand crews is {misc_cost_xs}.'],
      close: ['Keep them open?', 'Open or close?', 'Your call, now.'],
    },
    subject: ['Extra innings: keep the stands open?', 'Into the {lv_inning}', 'The stands, in extras'],
    preview: ['We\'re going to the {lv_inning}…', 'Extra innings…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Keep Them Open', 'Pay the Overtime', 'Open'], noLabel: ['Close as Planned', 'Close Them', 'No'],
    yesMsg: ['The stands stayed open; the fans stayed too.', 'Open late, and busy.'], noMsg: ['The stands closed on time.', 'Closed on schedule.'],
    yesEffect: { atmo: 2 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_blowout', _live: 'blowout', _gmReason: 'fans', _tier: 'optional', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'TICKETS', avatar: '🎟️', type: 'urgent',
    parts: {
      open: [
        { text: 'We\'re up {lv_score} after the top of the 7th, and the good seats are emptying.', when: { angle: 'up' } },
        { text: '{lv_score}, us. Folks in the lower bowl are heading out early.', when: { angle: 'up' } },
        { text: 'A {lv_margin}-run lead in the 7th, and empty seats behind the dugout.', when: { angle: 'up' } },
        { text: 'Down {lv_score} in the 7th, and the lower bowl is clearing out.', when: { angle: 'down' } },
        { text: 'It\'s {lv_score} the wrong way, and people are leaving.', when: { angle: 'down' } },
        { text: 'Down {lv_margin} after the top of the 7th. The seats are going empty.', when: { angle: 'down' } },
      ],
      ask: ['We could open the empty lower sections to anyone who wants to move down.', 'Let fans move down to the empty seats for the last innings?', 'We\'d let the upper deck come down to the empty seats.'],
      stakes: ['The season-ticket holders down there don\'t always love it.', 'It fills the TV shot. A few regulars grumble.', 'Fans remember a free upgrade.'],
      close: ['Open them up?', 'Your call.', 'Now or never.'],
    },
    subject: ['Empty seats in the 7th', 'Let fans move down?', 'The lower bowl'],
    preview: ['The good seats are emptying…', 'Let fans move down?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Let Them Move Down', 'Open the Sections', 'Yes'], noLabel: ['Keep Seats as Sold', 'No', 'Leave It'],
    yesMsg: ['The lower bowl filled back up.', 'Moved down, and loud.'], noMsg: ['Seats stayed as sold.', 'No moving.'],
    yesEffect: { atmo: 1 }, noEffect: {}, autoResolve: 'no',   // r396 §122.294 a quick live call: small
  },

  { id: 'lv_benches', _style:{yes:'outgoing', no:'quiet'}, _live: 'benches', _gmReason: 'press', _tier: 'optional', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'urgent',
    parts: {
      open: ['{lv_player} just got hit, and both benches emptied in the {lv_inning}.', 'The benches cleared after {lv_player} took one in the {lv_inning}.', 'That pitch hit {lv_player}, and now everyone\'s on the field.',
             { text: '{lv_opp} again: {lv_player} hit, and the benches empty.', when: { againAtLeast: 1 } }],
      ask: ['We could put out a short statement from the club before the writers fill in the blanks.', 'The writers want something from us now. A short statement from the club would do it.', 'We can get ahead of it with a statement from the front office.'],
      stakes: ['A statement shows we stand behind our players. It also keeps the story going.', 'Saying something backs the clubhouse; saying nothing lets it pass.', 'Players notice when the office speaks up.'],
      close: ['Statement or silence?', 'Your call, quickly.', 'Do we say anything?', {"text": "You usually speak up. A statement?", "when": {"gmStyle": "outgoing"}}, {"text": "You'll want to say something, we assume?", "when": {"gmStyle": "outgoing"}}, {"text": "You usually say nothing. Same here?", "when": {"gmStyle": "quiet"}}, {"text": "Silence, as usual?", "when": {"gmStyle": "quiet"}}],
    },
    subject: ['Benches cleared', 'After the pitch to {lv_player}', 'A statement?'],
    preview: ['The benches emptied…', '{lv_player} got hit…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Put Out a Statement', 'Say Something', 'Statement'], noLabel: ['No Comment', 'Say Nothing', 'Let It Pass'],
    yesMsg: ['The statement is out.', 'We said our piece.'], noMsg: ['No comment from us.', 'We stayed quiet.'],
    yesEffect: { morale: 2 }, noEffect: {}, autoResolve: 'no',
  },

  { id: 'lv_crowd', _live: 'crowd', _gmReason: 'money', _tier: 'optional', from: 'dept:concessions', sender: 'Concessions', tag: 'OPERATIONS', avatar: '🌭', type: 'urgent',
    parts: {
      open: ['{lv_crowd} in the park, and the concession lines are out the door.', 'A full house ({lv_crowd}), and every line on the concourse is long.', 'With {lv_crowd} in the park, people are missing innings in line.',
             { text: 'Another big crowd ({lv_crowd}), and the lines are backing up again.', when: { againAtLeast: 1 } }],
      ask: ['We can roll out the extra carts and staff them for {misc_cost_xs}.', 'Extra carts and staff would cost {misc_cost_xs} and move the lines.', 'The spare carts are ready; staffing them is {misc_cost_xs}.'],
      close: ['Roll them out?', 'Your call.', 'Now?'],
    },
    subject: ['Long lines on the concourse', 'A full house, long lines', 'Open the extra carts?'],
    preview: ['The lines are out the door…', '{lv_crowd} in the park…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Open the Carts', 'Roll Them Out', 'Yes'], noLabel: ['Make Do', 'No', 'Leave It'],
    yesMsg: ['Lines moving; the carts sold out.', 'The carts paid for themselves.'], noMsg: ['The lines stayed long.', 'We made do.'],
    yesEffect: { atmo: 2, budget: 0.002 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_grand_slam', _live: 'grandSlam', _gmReason: 'money', _tier: 'optional', from: 'dept:partnerships', sender: 'Partnerships', tag: 'SPONSORSHIP', avatar: '🤝', type: 'urgent',
    parts: {
      open: ['A grand slam from {lv_player} in the {lv_inning}!', '{lv_player} just cleared the bases in the {lv_inning}.', 'Grand slam, {lv_player}. The place is shaking.'],
      ask: ['A sponsor wants to announce a giveaway at the next home game right now, on the video board, and pay us for the spot.', 'One of our partners wants the moment: a giveaway at the next home game, announced now, and they pay.', 'A partner is on the phone offering to sponsor a giveaway at the next home game, if we announce it now.'],
      feel: ['It\'s good money, but an ad right on top of the moment takes a little of the shine off it.', 'Fans would rather just enjoy this one; the owner would rather have the money.'],
      close: ['Take it?', 'Yes or no?', 'Now or never.'],
    },
    subject: ['A grand slam, and an offer', 'Grand slam: a sponsor wants in', 'Sell the moment?'],
    preview: ['A grand slam from {lv_player}…', 'A sponsor wants the moment…'],
    body: '{@open} {@ask} {@feel} {@close}',
    yesLabel: ['Take the Deal', 'Announce It', 'Yes'], noLabel: ['Let the Moment Be', 'No', 'Pass'],
    yesMsg: ['Announced, and paid for.', 'The giveaway is set for the next home game.'], noMsg: ['No ad on the moment.', 'We let it be.'],
    yesEffect: { budget: 0.004, atmo: -1 }, noEffect: {}, autoResolve: 'no',   // (r391 §122.289 an ad on the moment: money, and a little of the moment's feel; missed, the owner notices the money)
  },

  { id: 'lv_tie_beer', _live: 'tieBeer', _gmReason: 'money', _tier: 'optional', from: 'dept:concessions', sender: 'Concessions', tag: 'OPERATIONS', avatar: '🍺', type: 'urgent',
    parts: {
      open: ['Tied {lv_score} into the 7th, and beer sales stop after this inning.', 'It\'s {lv_score} going to the 7th; the beer taps close at the end of it.', 'A tie game, {lv_score}, and last call is coming.'],
      ask: ['We could keep beer sales open one more inning.', 'One more inning of beer sales would be good money in a game like this.', 'We\'d like to push last call back an inning.'],
      stakes: ['It\'s money, and a bit more risk in the stands late.', 'Good money; security would rather we didn\'t.', 'A close game sells. It also gets rowdy.'],
      close: ['One more inning?', 'Your call.', 'Yes or no?'],
    },
    subject: ['Last call, in a tie game', 'One more inning of beer?', 'Tied in the 7th'],
    preview: ['Tied into the 7th…', 'Last call is coming…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['One More Inning', 'Keep Them Open', 'Yes'], noLabel: ['Last Call as Usual', 'Close Them', 'No'],
    yesMsg: ['Sales stayed open; it stayed loud.', 'An extra inning of sales.'], noMsg: ['Last call on time.', 'Closed as usual.'],
    yesEffect: { budget: 0.003 }, noEffect: {}, autoResolve: 'no',
  },

  { id: 'lv_rally', _live: 'rally', _gmReason: 'fans', _tier: 'optional', from: 'dept:marketing', sender: 'Marketing', tag: 'MARKETING', avatar: '📺', type: 'urgent',
    parts: {
      open: ['{lv_down} in the {lv_inning}, the tying run on, and everyone\'s standing.', 'Runners on, {lv_down} in the {lv_inning}, and the crowd is up.', 'The crowd is on its feet: {lv_down}, {lv_inning}, the tying run aboard.'],
      ask: ['The video board crew wants to run the big hype package right now (it costs {misc_cost_xs} in licensing each use).', 'We can hit the full hype package on the board: lights, music, the works ({misc_cost_xs}).', 'Go to the big package on the board? It\'s {misc_cost_xs} a run.'],
      close: ['Now?', 'Run it?', 'Go?'],
    },
    subject: ['The crowd is up', 'Run the big package?', 'A rally in the {lv_inning}'],
    preview: ['Everyone\'s standing…', 'The tying run is on…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Run It', 'Go Big', 'Yes'], noLabel: ['Keep It Simple', 'No', 'Not Now'],
    yesMsg: ['The place came apart.', 'Loudest it\'s been all year.'], noMsg: ['The usual board.', 'We kept it simple.'],
    yesEffect: { atmo: 3 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_proposal', _live: 'proposal', _gmReason: 'fans', _tier: 'optional', from: 'dept:guest_services', sender: 'Guest Services', tag: 'OPERATIONS', avatar: '💍', type: 'urgent',
    parts: {
      open: ['A fan is about to propose on the video board during the 7th-inning stretch.', 'We have a proposal on the board at the stretch, starting in a few minutes.', 'Someone\'s proposing at the 7th-inning stretch.',
             { text: 'Another proposal at the stretch.', when: { againAtLeast: 1 } }],
      ask: ['We could comp the couple: champagne at their seats and tickets to a game this summer (about {misc_cost_xs}).', 'A bottle of champagne and two tickets, about {misc_cost_xs}, would make it a day they tell everyone about.', 'We\'d like to send champagne and a pair of tickets down to them, about {misc_cost_xs}.'],
      close: ['Send it?', 'Your call.', 'Yes?'],
    },
    subject: ['A proposal at the stretch', 'Comp the couple?', 'Love at the ballpark'],
    preview: ['A fan is about to propose…', 'A proposal at the stretch…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Comp Them', 'Send the Champagne', 'Yes'], noLabel: ['Just the Board', 'No', 'Not Needed'],
    yesMsg: ['They said yes, and the crowd went wild.', 'A yes, with champagne.'], noMsg: ['The board did its job.', 'Just the board.'],
    yesEffect: { atmo: 2 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_bees', _live: 'bees', _gmReason: 'ballpark', _tier: 'optional', from: 'dept:stadium_ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '🐝', type: 'urgent',
    parts: {
      open: ['A swarm of bees just settled by the visitors\' dugout. The umpires stopped play.', 'Bees. A whole swarm on the railing by the dugout, and play is stopped.', 'We have bees on the field, and the umpires have halted the game.',
             { text: 'Bees again, by the dugout. The beekeeper\'s number is still on the board.', when: { againAtLeast: 1 } }],
      ask: ['A beekeeper can be here in twenty minutes for {misc_cost_xs}.', 'We can call the beekeeper now ({misc_cost_xs}) or wait and hope they move on.', 'The beekeeper costs {misc_cost_xs}; waiting costs time.'],
      close: ['Call them?', 'Your call.', 'Now?'],
    },
    subject: ['Bees on the field', 'Play stopped: bees', 'Call the beekeeper?'],
    preview: ['A swarm of bees…', 'Play is stopped…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Call the Beekeeper', 'Call Now', 'Yes'], noLabel: ['Wait It Out', 'Wait', 'No'],
    yesMsg: ['The bees are gone; the crowd cheered the beekeeper.', 'Back to baseball.'], noMsg: ['A long wait, then they moved on.', 'They left on their own, eventually.'],
    yesEffect: { atmo: 1 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_fan_on_field', _live: 'fanOnField', _gmReason: 'press', _tier: 'optional', from: 'dept:stadium_ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '🏃', type: 'urgent',
    parts: { last: [{ text: " The last lifetime ban we handed out turned into a story.", when: { againWent: 'bad' } }], 
      open: ['A fan just ran onto the field in the middle of an at-bat. Security has them.', 'Someone jumped the wall and ran the bases before security caught up.', 'We had a fan on the field; security has them now.'],
      ask: ['We can ban them from the park for life and say so, or handle it as a standard ejection.', 'A lifetime ban sends a message. A standard ejection keeps it quiet.', 'Ban them for life and announce it, or eject them and move on?'],
      close: ['Which?', 'Your call.', 'Now?'],
    },
    subject: ['A fan on the field', 'Security has a fan', 'Ban, or eject?'],
    preview: ['A fan just ran onto the field…', 'Security has them…'],
    body: '{@open}{@last} {@ask} {@close}',
    yesLabel: ['Lifetime Ban', 'Ban Them', 'Ban'], noLabel: ['Standard Ejection', 'Eject', 'Eject Them'],
    yesMsg: ['Banned for life, and the papers have it.', 'A lifetime ban, announced.'], noMsg: ['Ejected and done.', 'A standard ejection.'],
    yesEffect: { atmo: 1 }, _followup: { on: 'yes', chance: 0.2, delayMin: 0.1, delayMax: 0.4, backfire: true }, noEffect: {}, autoResolve: 'no',
  },

  { id: 'lv_celebrity', _live: 'celebrity', _gmReason: 'press', _tier: 'optional', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '⭐', type: 'urgent',
    parts: {
      open: ['A famous face is sitting behind home plate, and fans have noticed.', 'We have a celebrity in the stands, and phones are out all around them.', 'Someone everyone recognizes is at the game.'],
      ask: ['We could put them on the video board, or invite them up to the broadcast booth for an inning.', 'An inning in the booth would make the highlights. The video board is the simple version.', 'The board, or the booth?'],
      close: ['Your call, quickly.', 'Which?', 'Now?'],
    },
    subject: ['A celebrity in the stands', 'The board or the booth?', 'A famous face behind the plate'],
    preview: ['A famous face is here…', 'A celebrity in the stands…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Invite Them to the Booth', 'The Booth', 'Invite Them'], noLabel: ['Just the Video Board', 'The Board', 'Leave Them Be'],
    yesMsg: ['An inning in the booth, all over the highlights.', 'The booth was a hit.'], noMsg: ['A wave on the board.', 'The board, and a cheer.'],
    yesEffect: { atmo: 2 }, noEffect: { atmo: 1 }, autoResolve: 'no',
  },

  { id: 'lv_video_board', _live: 'videoBoard', _gmReason: 'ballpark', _tier: 'optional', from: 'dept:stadium_ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '📺', type: 'urgent',
    parts: {
      open: ['The main video board just went dark.', 'We lost the video board mid-inning.', 'The big board is down: no replays, no scores.',
             { text: 'The board is down again.', when: { againAtLeast: 1 } }],
      ask: ['The emergency crew can have it back in an inning for {misc_cost_xs}, or we run the small backup boards the rest of the game.', 'We can pay the emergency crew ({misc_cost_xs}) or make do with the backup.', 'Emergency repair now is {misc_cost_xs}; the backup is free and small.'],
      close: ['Fix it?', 'Your call.', 'Now?'],
    },
    subject: ['The video board is down', 'Board down mid-game', 'Fix the board?'],
    preview: ['The video board went dark…', 'Board down…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Call the Crew', 'Fix It Now', 'Yes'], noLabel: ['Run the Backup', 'Backup', 'No'],
    yesMsg: ['The board was back by the next inning.', 'Fixed.'], noMsg: ['The backup boards for the rest of the game.', 'We made do.'],
    yesEffect: { atmo: 1 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_weather', _live: 'weather', _gmReason: 'fans', _tier: 'optional', from: 'dept:guest_services', sender: 'Guest Services', tag: 'OPERATIONS', avatar: '🌡️', type: 'urgent',
    parts: {
      open: [
        { text: 'It\'s down to {lv_temp}°F and people are shivering in the stands.', when: { angle: 'cold' } },
        { text: '{lv_temp}°F and dropping. Folks are wrapping up in their jackets.', when: { angle: 'cold' } },
        { text: 'Cold one: {lv_temp}°F, and the upper deck is thinning out.', when: { angle: 'cold' } },
        { text: 'It\'s {lv_temp}°F and first aid is getting busy.', when: { angle: 'hot' } },
        { text: '{lv_temp}°F in the stands. People are looking for shade.', when: { angle: 'hot' } },
        { text: 'A scorcher: {lv_temp}°F, and the water lines are long.', when: { angle: 'hot' } },
      ],
      ask: [
        { text: 'Free hot chocolate for the next two innings would cost {misc_cost_xs}.', when: { angle: 'cold' } },
        { text: 'We could hand out hot chocolate on the house ({misc_cost_xs}).', when: { angle: 'cold' } },
        { text: 'Open the cooling stations and hand out free water ({misc_cost_xs}).', when: { angle: 'hot' } },
        { text: 'Free water and the misting fans now would cost {misc_cost_xs}.', when: { angle: 'hot' } },
      ],
      close: ['Do it?', 'Your call.', 'Now?'],
    },
    subject: [{ text: 'Cold in the stands', when: { angle: 'cold' } }, { text: 'Hot chocolate on the house?', when: { angle: 'cold' } },
              { text: 'Hot in the stands', when: { angle: 'hot' } }, { text: 'Free water now?', when: { angle: 'hot' } }],
    preview: ['It\'s {lv_temp}°F…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['On the House', 'Do It', 'Yes'], noLabel: ['Not Tonight', 'No', 'Leave It'],
    yesMsg: ['The fans noticed.', 'A small thing they\'ll remember.'], noMsg: ['They toughed it out.', 'Nothing extra.'],
    yesEffect: { atmo: 2 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },

  { id: 'lv_last_train', _live: 'lastTrain', _gmReason: 'relations', _tier: 'optional', from: 'dept:stadium_ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '🚆', type: 'urgent',
    parts: {
      open: ['It\'s getting late, and the last train downtown leaves soon.', 'The game\'s running long, and the last train is about to go.', 'Half the crowd came by train, and the last one leaves in a few minutes.'],
      ask: ['We can ask the transit authority to hold it until the game ends, if we cover their overtime ({misc_cost_xs}).', 'The transit authority will hold the last train if we pay the crew\'s overtime, about {misc_cost_xs}.', 'One call to transit and the train waits; the overtime is on us ({misc_cost_xs}).'],
      close: ['Call them?', 'Your call.', 'Now?'],
    },
    subject: ['The last train', 'Hold the last train?', 'A long game, the last train'],
    preview: ['The last train leaves soon…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Ask Them to Hold It', 'Call Transit', 'Yes'], noLabel: ['Let It Go', 'No', 'Leave It'],
    yesMsg: ['The train waited. The fans stayed to the end.', 'Transit held it.'], noMsg: ['Fans left early for the train.', 'The train left on time.'],
    yesEffect: { atmo: 2 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',   // (r392 §122.290 the overtime is ours)
  },

  { id: 'lv_rival_fans', _live: 'rivalFans', _gmReason: 'fans', _tier: 'optional', from: 'dept:stadium_ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '🛡️', type: 'urgent',
    parts: {
      open: ['{lv_opp} fans came out in force, and two sections are getting heated.', 'There are a lot of {lv_opp} fans here, and words are being exchanged.', 'The {lv_opp} crowd is loud, and our fans don\'t like it.',
             'Half of the upper deck is wearing {lv_opp} colors, and it\'s getting loud between the two sides.',
             'Our ushers say a group of {lv_opp} fans and a few of our regulars are trading words in the bleachers.',
             'The {lv_opp} faithful traveled well. A couple of sections are one bad call from trouble.',
             { text: '{lv_opp} fans again, and the same sections are heating up.', when: { againAtLeast: 1 } }],
      ask: ['More security in those sections would cost {misc_cost_xs}.', 'We can move extra security over for {misc_cost_xs}.', 'Extra security in those sections: {misc_cost_xs}.',
            'A few more guards and an usher supervisor up there would run {misc_cost_xs}.', 'We can pull in the off-duty crew to stand between the two sides ({misc_cost_xs}).',
            { text: 'Last time the extra guards kept it calm. Same again? ({misc_cost_xs})', when: { againLast: 'yes' } }],
      close: ['Send them?', 'Your call.', 'Now?', 'Do we?', 'Quick answer?'],
    },
    subject: ['{lv_opp} fans in force', 'Heated sections', 'More security?'],
    preview: ['{lv_opp} fans came out in force…'],
    body: '{@open} {@ask} {@close}',
    yesLabel: ['Add Security', 'Send Them', 'Yes'], noLabel: ['Leave It', 'No', 'Watch It'],
    yesMsg: ['It stayed loud, not ugly.', 'Calm, and loud.'], noMsg: ['A couple of ejections, nothing worse.', 'It got ugly in places.'],
    yesEffect: { atmo: 1 }, noEffect: {}, autoResolve: 'no', _budgetCost: 'misc_cost_xs',
  },
]);
