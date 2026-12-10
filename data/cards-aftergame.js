/**
 * data/cards-aftergame.js — r367 §122.268 after the game: what happened in it, the next morning (engine/AfterGame.js finds
 * each one; its facts fill the {tokens}). Every one is the GM's (§122.214): the press, the fans, the money, the park, a
 * deal, a player's development — never the manager's in-game calls.
 *
 *   ag_big_night     one of ours had a big night (two homers, four hits, nine strikeouts…): Marketing, a shirt for it (money)
 *   ag_first         a first: a debut, a first hit, homer, win or save: mark it at the next home game (fans)
 *   ag_late_finish   a home game ran past 11:30 (extra innings, a long delay): Stadium Ops, garages and stands (money)
 *   ag_rain_check    a long rain delay at home, and people left: the Ticket Office, rain checks (money, fans)
 *   ag_foul_ball     a fan hurt by a foul ball at our park: Guest Services, a gesture (fans)
 *   ag_hbp           one of ours hit twice in a series by the same club: PR, a comment (press; rapport with that club)
 *   ag_torched       a player of theirs beat us by himself: Pro Scouting, put them on the trade desk's list (deal)
 *   ag_errors        three errors or more: the coaches want early work on the main field (ballpark, money; a player's glove)
 *   ag_crowd_record  our biggest crowd of the season, or the first sellout: Concessions, carts for big nights (ballpark)
 *   (each optional: in Important only, the staff answer them, as the around set's)
 */
export const AFTER_POOL = [

  { id: 'ag_big_night', _around: 'bigNight', _gmReason: 'money', _tier: 'optional', from: 'dept:marketing', sender: 'Marketing', tag: 'MARKETING', avatar: '👕', type: 'normal',
    parts: {
      open: [
        '{night_line_cap} last night, and the team store had people asking for it this morning.',
        'After {night_line} last night, the store has had calls about a shirt.',
        'People want a piece of {night_line}.',
        '{night_line_cap} has the fans asking for something to wear.',
      ],
      ask: [
        'We could print a limited run of shirts for it and have them in the store by the next home game ({misc_cost_xs} up front).',
        'A small batch of shirts marking the night, in the store by the next homestand, would cost {misc_cost_xs} to print.',
        'We\'d like to do a one-week shirt for it: {misc_cost_xs} to print, sold at the store and online.',
      ],
      stakes: [
        'These sell when the night is fresh, and fans wear them for years. If it sits, we eat the print run.',
        'A shirt like this pays for itself if it moves this week. It\'s a small bet.',
        'Fans like to own a night they saw. Wait a week and the moment\'s gone.',
      ],
      close: ['Do we print it?', 'Your call.', 'Should we run it?'],
    },
    subject: ['A shirt for {night_player}\'s night?', '{night_player}\'s night, on a shirt', 'Fans want the shirt'],
    preview: ['After {night_line}…', 'A shirt for the night?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Print It', 'Run the Shirts', 'Do It'],
    noLabel: ['Not This Time', 'Skip It', 'Let It Pass'],
    yesMsg: ['The shirts sold out in two days.', 'The run is in the store.'],
    noMsg: ['No shirt this time.', 'We let it pass.'],
    yesEffect: { atmo: 1, budget: 0.02 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
  },


  { id: 'ag_first', _tier: 'optional', _around: 'firsts', _gmReason: 'fans', from: 'dept:fan_relations', sender: 'Fan Relations', tag: 'MARKETING', avatar: '🎉', type: 'normal',
    parts: {
      open: [
        '{first_line_cap} last night.',
        'Last night was {first_line}.',
        'A first last night: {first_line}.',
      ],
      ask: [
        'We have the ball. We\'d like to mark it at the next home game: a moment on the scoreboard, and the family on the field before first pitch ({misc_cost_xs}).',
        'The ball is authenticated. At the next home game we could put it on the scoreboard and bring the family down to the field ({misc_cost_xs}).',
        'We\'d like to make it a moment at the next home game: the video board, the ball presented, the family there ({misc_cost_xs}).',
      ],
      stakes: [
        'Fans love a first. Some players would rather it pass quietly.',
        'It\'s the kind of thing people remember the club for. A few players find the attention awkward.',
        'Nights like that make fans for life, and the player gets something to keep.',
      ],
      close: ['Your call.', 'Do we mark it?', 'Should we?'],
    },
    subject: ['A first for {first_player}', '{first_player}\'s first', 'Marking a first'],
    preview: ['{first_line_cap}…', 'A first for {first_player}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Mark It', 'Make It a Moment', 'Do It'],
    noLabel: ['Keep It Low-Key', 'Just the Ball', 'Let It Pass'],
    yesMsg: ['The family was on the field, and the crowd stood.', 'It\'s on the board for the next home game.'],
    noMsg: ['The ball went to the family, quietly.', 'We kept it low-key.'],
    yesEffect: { atmo: 2, morale: 1 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_late_finish', _around: 'lateFinish', _gmReason: 'money', _tier: 'optional', from: 'dept:ops', sender: 'Stadium Ops.', tag: 'OPERATIONS', avatar: '🏟️', type: 'normal',
    parts: {
      open: [
        'Last night ran until {late_end} because of {late_why}.',
        'The last out came at {late_end} last night, after {late_why}.',
        '{late_why_cap} kept people here until {late_end} last night.',
      ],
      ask: [
        'For nights like that, we\'d like standing orders for the rest of the season: the garages staffed until they empty and a few stands kept open ({misc_cost_sm}).',
        'We\'d set a late-night plan for the season: extra garage attendants and some stands open past the last out ({misc_cost_sm}).',
        'For the rest of the season, any night past eleven, we\'d keep the garages staffed and a few stands open ({misc_cost_sm}).',
      ],
      stakes: [
        'Last night people waited in the garages for an hour. They remember that more than the score.',
        'The exits backed up, and the stands had closed. That\'s what people talked about this morning.',
        'The late crowd had a slow way out. It\'s the kind of thing that keeps some of them home next time.',
      ],
      close: ['Your call.', 'Do we set it up?', 'Should we?'],
    },
    subject: ['After last night\'s late finish', 'A late night at the park', 'Late nights, the rest of the season'],
    preview: ['Last night ran until {late_end}…', 'A late night at the park…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Set It Up', 'Staff the Late Nights', 'Do It'],
    noLabel: ['Not Worth It', 'Usual Hours', 'Leave It'],
    yesMsg: ['Late nights are covered.', 'Standing orders are in.'],
    noMsg: ['Usual hours.', 'We\'ll run as usual.'],
    yesEffect: { atmo: 2 }, noEffect: { atmo: -2 },
    onYes: 'late_orders',   // (standing orders for the season: no more of these this season)
    _budgetCost: 'misc_cost_sm',
  },


  { id: 'ag_rain_check', _tier: 'optional', _around: 'rainCheck', _gmReason: 'money', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'TICKETS', avatar: '🎟️', type: 'normal',
    parts: {
      open: [
        'The {delay_line} last night sent a lot of people home before the end.',
        'After the {delay_line} last night, about a third of the crowd left.',
        'We lost much of the crowd during the {delay_line} last night.',
      ],
      ask: [
        'We could send everyone who left a voucher for a future game ({misc_cost_sm}).',
        'A rain check for those who left would cost us {misc_cost_sm} in tickets.',
        'We\'d like to honor the tickets of anyone who left: a voucher for another game, about {misc_cost_sm}.',
      ],
      stakes: [
        'It\'s not required; they saw a game. But people talk about who treated them right.',
        'Plenty of clubs say no. The ones that say yes hear about it at the gates.',
        'It costs us seats we could sell. It buys back some goodwill.',
      ],
      close: ['Your call.', 'Do we send them?', 'Should we?'],
    },
    subject: ['Rain checks after the delay?', 'The fans who left in the rain', 'After the delay'],
    preview: ['The {delay_line} last night…', 'Rain checks?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Send Rain Checks', 'Honor the Tickets', 'Send Vouchers'],
    noLabel: ['Standard Policy', 'No Rain Checks', 'They Saw a Game'],
    yesMsg: ['The vouchers went out this morning.', 'Rain checks are in the mail.'],
    noMsg: ['Standard policy.', 'No rain checks this time.'],
    yesEffect: { atmo: 3 }, noEffect: { atmo: -2 },
    _budgetCost: 'misc_cost_sm',
  },

  { id: 'ag_foul_ball', _tier: 'optional', _around: 'foulBall', _gmReason: 'fans', from: 'dept:guest_services', sender: 'Guest Services', tag: 'OPERATIONS', avatar: '🩹', type: 'normal',
    parts: {
      open: [
        'A fan in section {section} was hit by a foul ball last night.',
        'Last night a foul ball hit a fan in section {section}.',
        'We had a fan hurt by a foul ball in section {section} last night.',
      ],
      ask: [
        'They\'re fine, with a bad bruise. We\'d like to send tickets and a signed ball, and have a player call ({misc_cost_xs}).',
        'Nothing broken, thankfully. We\'d send flowers, tickets to a game of their choice and a signed bat ({misc_cost_xs}).',
        'The medics saw them, and they\'re all right. A gesture would help: tickets, a signed ball, a call ({misc_cost_xs}).',
      ],
      stakes: [
        'It\'s not our fault under the ticket terms. It\'s still the kind of story that gets around.',
        'A gesture now keeps it a good story. Silence can turn it into a different one.',
        'Most of these end well if we reach out first.',
      ],
      close: ['Your call.', 'Do we reach out?', 'Should we?'],
    },
    subject: ['A fan hurt by a foul ball', 'Section {section} last night', 'A foul ball in the stands'],
    preview: ['A fan in section {section}…', 'A foul ball in the stands…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Reach Out', 'Send Something', 'Make the Call'],
    noLabel: ['Standard Letter', 'Leave It', 'Not Needed'],
    yesMsg: ['The family wrote back to thank us.', 'They\'re coming back for a game.'],
    noMsg: ['The standard letter went out.', 'We left it there.'],
    yesEffect: { atmo: 2 }, noEffect: { atmo: -2, ownerTrust: -1 },
    _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_hbp', _tier: 'optional', _around: 'hbp', _gmReason: 'press', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: {
      open: [
        '{hbp_player} has been hit {hbp_times} by the {hbp_club} this series.',
        'That\'s {hbp_times} the {hbp_club} have hit {hbp_player} this series.',
        'The {hbp_club} hit {hbp_player} again last night: {hbp_times} in the series.',
      ],
      ask: [
        'The writers want a comment from the front office. We could say we\'ve noticed, and that we expect it to stop.',
        'The press is asking whether we\'ve taken it up with them. A short statement from the front office would answer it.',
        'Reporters want to know if we\'re bothered. We could say so, on the record.',
      ],
      stakes: [
        'The clubhouse would like to hear someone stand up for {hbp_player}. The {hbp_club} won\'t like reading it.',
        'Our players notice who speaks for them. Their front office will notice too.',
        'Speaking up backs our player, and it costs us some goodwill with the {hbp_club}.',
      ],
      close: ['Your call.', 'Do we say something?', 'On the record, or not?'],
    },
    subject: ['{hbp_player}, hit again', 'The {hbp_club} and {hbp_player}', 'A comment for the press?'],
    preview: ['{hbp_player} has been hit {hbp_times}…', 'The writers want a comment…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Say Something', 'Speak Up', 'On the Record'],
    noLabel: ['No Comment', 'Stay Quiet', 'Leave It'],
    yesMsg: ['The statement ran in every paper.', 'We said it on the record.'],
    noMsg: ['No comment from the front office.', 'We stayed quiet.'],
    yesEffect: { morale: 2 }, noEffect: { morale: -1 },
    onYes: 'club_rapport_down',
  },

  { id: 'ag_torched', _tier: 'optional', _around: 'torched', _gmReason: 'deal', from: 'dept:scouting', sender: 'Scouting', tag: 'SCOUTING', avatar: '🔭', type: 'normal',
    parts: {
      open: [
        '{torch_player} of the {torch_club} did most of the damage last night: {torch_line}.',
        'Last night was {torch_player}\'s game: {torch_line} for the {torch_club}.',
        '{torch_player} of the {torch_club} beat us nearly alone last night, {torch_line}.',
      ],
      ask: [
        'We\'d like to put {torch_player} on the list the trade desk works from, and do the full work on them.',
        'Worth a closer look: we\'d add {torch_player} to the trade desk\'s list.',
        'We could start a file on {torch_player} for the trade desk.',
      ],
      stakes: [
        'One night isn\'t a season. But it\'s the kind of night that makes us look.',
        'Most nights like that are just nights. Some aren\'t.',
        'It might be nothing. It costs us only the scouts\' time.',
      ],
      close: ['Your call.', 'Do we look?', 'Should we?'],
    },
    subject: ['{torch_player} beat us', 'A look at {torch_player}?', '{torch_player} of the {torch_club}'],
    preview: ['{torch_player}: {torch_line}…', 'A look at {torch_player}?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Put Them on the List', 'Take a Look', 'Start a File'],
    noLabel: ['Just One Night', 'Not Now', 'Pass'],
    yesMsg: ['{torch_player} is on the list.', 'The file is open.'],
    noMsg: ['One night.', 'We\'ll leave it.'],
    yesEffect: {}, noEffect: {},
    onYes: 'scout_stay',
  },

  { id: 'ag_errors', _tier: 'optional', _around: 'errors', _gmReason: 'ballpark', from: 'staff:benchCoach', sender: '{bench_coach_name} (Bench Coach)', tag: 'COACHING', avatar: '💬', type: 'normal',
    parts: {
      open: [
        '{errors_line_cap} last night.',
        'We made {errors_line} last night.',
        'Last night: {errors_line}.',
      ],
      ask: [
        'I\'d like the main field early tomorrow for an hour of infield work, with {glove_player} first. The grounds crew would come in early ({misc_cost_xs}).',
        'Give me the main field early tomorrow and I\'ll run the infield through it, {glove_player} most of all. The crew\'s overtime is {misc_cost_xs}.',
        'An early hour on the main field would let us work on it, starting with {glove_player}. It means an early call for the grounds crew ({misc_cost_xs}).',
      ],
      stakes: [
        'The cages won\'t fix it; it takes real hops on real dirt.',
        'We can do drills on the side field, but it isn\'t the same.',
        'A night like that sticks in a fielder\'s head unless we get after it.',
      ],
      close: ['Your call.', 'Can I have the field?', 'Should we?'],
    },
    subject: ['Early work after last night', 'The main field, early?', 'After the errors'],
    preview: ['{errors_line_cap} last night…', 'Early work on the main field?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Give Them the Field', 'Open It Early', 'Do It'],
    noLabel: ['Side Field Only', 'Not Tomorrow', 'Leave It'],
    yesMsg: ['An hour of hard ground balls before anyone else arrived.', 'The crew opened the field early.'],
    noMsg: ['Drills on the side field.', 'The usual routine.'],
    yesEffect: { morale: 1 }, noEffect: {},
    onYes: 'glove_work',
    _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_crowd_record', _around: 'crowdRecord', _gmReason: 'ballpark', _tier: 'optional', from: 'dept:concessions', sender: 'Concessions', tag: 'OPERATIONS', avatar: '🌭', type: 'normal',
    parts: {
      open: [
        '{crowd_line_cap} last night, and the stands couldn\'t keep up.',
        'We had {crowd_line} last night. The lines at the stands ran half an hour.',
        'Last night: {crowd_line}. Three stands ran out of food by the seventh.',
      ],
      ask: [
        'We\'d like portable carts on the concourse for big nights the rest of the season ({misc_cost_sm}).',
        'A few carts on the concourse, staffed on nights like that, would cost {misc_cost_sm} for the season.',
        'For the bigger crowds, we could add carts and two more cashiers a stand ({misc_cost_sm}).',
      ],
      stakes: [
        'Long lines cost us sales, and people miss innings waiting.',
        'The carts pay for some of themselves. The rest is people not missing the game in a line.',
        'Every fan stuck in line is one who didn\'t buy the second hot dog.',
      ],
      close: ['Your call.', 'Do we add them?', 'Should we?'],
    },
    subject: ['The stands couldn\'t keep up', 'Last night\'s crowd at the stands', 'Carts for the big nights?'],
    preview: ['{crowd_line_cap}…', 'The lines at the stands…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Add the Carts', 'Staff Up', 'Do It'],
    noLabel: ['We\'ll Manage', 'Not Worth It', 'Leave It'],
    yesMsg: ['The carts are ordered.', 'More cashiers for the big nights.'],
    noMsg: ['We\'ll manage with what we have.', 'Usual staffing.'],
    yesEffect: { atmo: 2, budget: 0.02 }, noEffect: { atmo: -1 },
    _budgetCost: 'misc_cost_sm',
  },

];
