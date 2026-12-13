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
 *   r368 §122.269 ordinary games, and the morning after a home game:
 *   ag_recovery      our starter's solid start (6+ innings, 3 runs or fewer): the trainer's recovery program (money; an edge next start)
 *   ag_streak_win    four wins in a row (or seven, ten): ride it at the next homestand (fans)
 *   ag_streak_loss   four losses in a row (or more): the press wants the GM, not the manager (press)
 *   ag_comeback      a win from three runs down or more: a team dinner on the club (money; morale)
 *   ag_quiet_bats    three games of a run or none: a month of an outside pitch-tracking service (money; an edge at the plate)
 *   ag_flash_sale    a home crowd under the forecast: a flash sale for the next home game (money; that night's crowd)
 *   ag_weather_night a hot (85°F+) or cold (under 50°F) night at home: cooling or warming for the rest of the season (fans)
 *   ag_sponsor_ks    ten strikeouts at home set off the sponsor's promotion: renew at a better rate, more signs (money)
 *   ag_complaints    fans' complaints from a home game (likelier with a big crowd): fix it by the next homestand (fans)
 *   ag_tv_rating     the broadcast's rating up (promo spots, two players) or down (a make-good) (press)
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

  // ── r368 §122.269 ordinary games, and the morning after a home game (the frequent ones in many versions, and the
  //    ones that come back knowing how this same one went last time: MessageParts `again…`) ──

  { id: 'ag_recovery', _around: 'recovery', _gmReason: 'money', _tier: 'optional', from: 'dept:trainers', sender: 'Head Trainer', tag: 'HEALTH', avatar: '🩹', type: 'normal',
    parts: {
      open: [
        '{rec_player} gave us {rec_line} last night.',
        '{rec_line_cap} from {rec_player} last night.',
        'Good outing from {rec_player} last night: {rec_line}.',
        '{rec_player} went {rec_line} last night, and the arm took a load.',
        'After {rec_line} last night, {rec_player} came in sore, the good kind.',
        { text: 'Another strong one, this time {rec_player}: {rec_line}.', when: { againAtLeast: 1 } },
      ],
      ask: [
        'We could set up a full recovery program before the next start: soft-tissue work, the cold tub, a sleep consultant ({misc_cost_xs}).',
        'There\'s an outside recovery specialist who could work with {rec_player} before the next turn ({misc_cost_xs}).',
        'For {misc_cost_xs}, we can bring in the massage therapist and the cryotherapy unit for {rec_player} this week.',
        'We\'d like to give {rec_player} the full treatment between starts: a therapist, the float tank, the works ({misc_cost_xs}).',
        { text: 'Same as last time: the recovery program before the next start ({misc_cost_xs}).', when: { againLast: 'yes' } },
        { text: 'You passed on this last time, but this outing took more out of the arm. The recovery program is {misc_cost_xs}.', when: { againLast: 'no' } },
      ],
      stakes: [
        'An arm that recovers well throws a little better next time out.',
        'It shows up in the next start: a bit more on the fastball, a bit sharper.',
        'Recovery is where the next start is won.',
        'It won\'t change a season. It can change a start.',
      ],
      close: ['Your call.', 'Do we set it up?', 'Worth it?', 'Should we?'],
    },
    subject: ['Recovery for {rec_player}?', 'After {rec_player}\'s start', '{rec_player}\'s arm after last night', 'Between starts for {rec_player}'],
    preview: ['{rec_player} gave us {rec_line}…', 'Recovery before the next start…', 'After last night\'s start…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Set It Up', 'Do the Recovery', 'Book It'],
    noLabel: ['The Usual Routine', 'Not This Time', 'Skip It'],
    yesMsg: ['The recovery program is booked.', 'Set for the next start.'],
    noMsg: ['The usual routine between starts.', 'Usual routine.'],
    yesEffect: {}, noEffect: {},
    onYes: 'fresh_arm', _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_streak_win', _around: 'streak', _gmReason: 'fans', _tier: 'optional', from: 'dept:marketing', sender: 'Marketing', tag: 'MARKETING', avatar: '🔥', type: 'normal',
    parts: {
      open: [
        'That\'s {streak_n} in a row.',
        'Last night made it {streak_n} straight.',
        '{streak_n_cap} wins in a row, and the town has noticed.',
        'The streak is at {streak_n}.',
      ],
      ask: [
        'We\'d like to ride it at the next homestand: a streak counter on the video board and a giveaway the night it ends or keeps going ({misc_cost_sm}).',
        'We could build the next homestand around it: a streak night, a counter at the gates and a giveaway ({misc_cost_sm}).',
        'A streak promotion at the next home game would cost {misc_cost_sm}: a counter, a giveaway and a bit of noise.',
      ],
      stakes: [
        'Streaks sell tickets while they last. If it ends before the homestand, we\'ll look a little silly.',
        'It\'s a bet that the run holds a few more days.',
        'People come out for a streak. The timing is the risk.',
      ],
      close: ['Your call.', 'Do we ride it?', 'Should we?'],
    },
    subject: ['{streak_n_cap} in a row', 'Ride the streak?', 'The streak'],
    preview: ['That\'s {streak_n} in a row…', 'Ride the streak?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Ride It', 'Promote It', 'Do It'],
    noLabel: ['Don\'t Jinx It', 'Let It Play Out', 'Not Yet'],
    yesMsg: ['The streak night is set.', 'The counter goes up at the next home game.'],
    noMsg: ['No promotion; we\'ll let it play out.', 'Nothing to jinx it.'],
    yesEffect: { atmo: 3 }, noEffect: {},
    _budgetCost: 'misc_cost_sm',
  },

  { id: 'ag_streak_loss', _around: 'streak', _gmReason: 'press', _tier: 'optional', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: {
      open: [
        'That\'s {streak_n} losses in a row, and the writers want to hear from the front office.',
        '{streak_n_cap} straight losses. The questions have moved past the manager.',
        'After {streak_n} in a row, the press is asking for you, not the manager.',
      ],
      ask: [
        'You could do a short session before the next game: what you see, what you\'re doing about it.',
        'We could set up ten minutes with the beat writers for you before batting practice.',
        'A few minutes on the record from you would answer it. Or the manager keeps handling it.',
      ],
      stakes: [
        'Hearing from the front office calms the room and the fans. It also puts you on the record.',
        'The players notice when someone above the manager speaks up. So do the writers, for better or worse.',
        'It takes some heat off the manager, and puts it on you.',
      ],
      close: ['Your call.', 'Do you talk to them?', 'You, or the manager?'],
    },
    subject: ['{streak_n_cap} straight', 'The press wants the front office', 'After {streak_n} losses'],
    preview: ['That\'s {streak_n} losses in a row…', 'The press wants you…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['I\'ll Talk to Them', 'Set It Up', 'On the Record'],
    noLabel: ['The Manager Handles It', 'Not Now', 'No Comment'],
    yesMsg: ['You spoke to the writers before the game.', 'Ten minutes on the record.'],
    noMsg: ['The manager handled the questions.', 'The manager took it.'],
    yesEffect: { morale: 2, atmo: 1 }, noEffect: { manConf: 1 },
  },

  { id: 'ag_comeback', _around: 'comeback', _gmReason: 'money', _tier: 'optional', from: 'staff:manager', sender: '{manager_name} (Manager)', tag: 'CULTURE', avatar: '📋', type: 'normal',
    parts: {
      open: [
        'Down {down_by} and we came back to win. That was the best clubhouse I\'ve seen all year.',
        'We were down {down_by} last night and won it. The room hasn\'t calmed down yet.',
        'A {down_by}-run comeback last night. That\'s the kind of win a club remembers.',
      ],
      ask: [
        'I\'d like to take the whole club to dinner on the next off night, on the club ({misc_cost_xs}).',
        'A team dinner on the club this week would make it stick ({misc_cost_xs}).',
        'Could we treat them to a team dinner? It\'d be {misc_cost_xs}.',
      ],
      stakes: [
        'It\'s a small thing that players talk about for a while.',
        'Moments like this are worth marking. The room carries them.',
        'It costs a little, and the room feels it.',
      ],
      close: ['Your call.', 'Can we do it?', 'Okay with you?'],
    },
    subject: ['After the comeback', 'A team dinner?', 'Down {down_by}, and won'],
    preview: ['Down {down_by} and we came back…', 'A team dinner?…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Dinner on the Club', 'Do It', 'Yes'],
    noLabel: ['A Handshake Will Do', 'Not This Time', 'No'],
    yesMsg: ['Dinner was loud. Good loud.', 'The club had its dinner.'],
    noMsg: ['A handshake and back to work.', 'Back to work.'],
    yesEffect: { morale: 3 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_quiet_bats', _around: 'quietBats', _gmReason: 'money', _tier: 'optional', from: 'staff:hittingCoach', sender: 'Hitting Coach', tag: 'COACHING', avatar: '🎯', type: 'normal',
    parts: {
      open: [
        '{quiet_line_cap}. The bats have gone quiet.',
        'We\'ve scored {quiet_line}.',
        'The offense is in a hole: {quiet_line}.',
      ],
      ask: [
        'There\'s an outside video and analytics service that breaks down every pitch we\'re seeing. A month of it is {misc_cost_sm}.',
        'I\'d like a month of an outside pitch-tracking service for the hitters ({misc_cost_sm}).',
        'A data service that tells the hitters what pitchers are doing to them would cost {misc_cost_sm} for the month.',
      ],
      stakes: [
        'It won\'t make anyone a better hitter overnight. It gives them a plan at the plate.',
        'The hitters want something to hold on to. This is real information.',
        'It\'s an edge, not a cure.',
      ],
      close: ['Your call.', 'Worth it?', 'Should we?'],
    },
    subject: ['The bats have gone quiet', 'An outside service for the hitters?', 'A plan for the hitters'],
    preview: ['{quiet_line_cap}…', 'The bats have gone quiet…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Get the Service', 'Do It', 'Try It'],
    noLabel: ['Work Through It', 'Not Now', 'Skip It'],
    yesMsg: ['The service starts tomorrow.', 'The hitters have their reports.'],
    noMsg: ['We\'ll work through it.', 'Our own video, then.'],
    yesEffect: {}, noEffect: {},
    onYes: 'bat_edge', _budgetCost: 'misc_cost_sm',
  },

  { id: 'ag_flash_sale', _around: 'flashSale', _gmReason: 'money', _tier: 'optional', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'TICKETS', avatar: '🎟️', type: 'normal',
    parts: {
      open: [
        'Last night drew {gate_now}, about {gate_short} short of what we expected.',
        'The walk-up was thin last night: {gate_now} in the building, {gate_short} under the forecast.',
        'We came in under the forecast last night, {gate_now} against the {gate_fc} we expected.',
        'Last night\'s crowd ({gate_now}) was lighter than we planned for.',
        'We had {gate_now} last night. That\'s {gate_short} below what we sold toward.',
        { text: 'Light again last night: {gate_now}, {gate_short} under the forecast.', when: { againDaysAtMost: 10 } },
      ],
      ask: [
        'We could run a one-day flash sale for {next_home}: a few sections at a discount, pushed on social.',
        'A flash sale for {next_home} would move the seats we\'d otherwise eat: twenty percent off the upper deck.',
        'For {next_home}, we\'d like to drop prices on a few sections for a day and push it hard.',
        'We can push a 24-hour sale for {next_home} and fill some of the empty seats.',
        { text: 'The flash sale worked last time. Same again for {next_home}?', when: { againLast: 'yes' } },
        { text: 'We held prices last time. A flash sale for {next_home} could change that.', when: { againLast: 'no' } },
      ],
      stakes: [
        'Fuller seats help the atmosphere and the concession stands. We give up a little on the ticket price.',
        'A discounted seat beats an empty one, mostly.',
        'It brings people in. Some regulars notice a cheaper seat than the one they paid for.',
        'More people in the park, a little less a ticket.',
      ],
      close: ['Your call.', 'Do we run it?', 'Should we?', 'Go ahead?'],
    },
    subject: ['A flash sale for {next_home}?', 'Last night\'s crowd', 'Seats for {next_home}', 'Under the forecast'],
    preview: ['Last night drew {gate_now}…', 'A flash sale?…', 'Under the forecast…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Run the Sale', 'Do It', 'Push It'],
    noLabel: ['Hold the Prices', 'Not This Time', 'Leave It'],
    yesMsg: ['The sale went out this morning.', 'Seats are moving.'],
    noMsg: ['Prices hold.', 'No sale.'],
    yesEffect: { budget: -0.005 }, noEffect: {},
    onYes: 'flash_sale',
  },

  { id: 'ag_weather_night', _around: 'weatherNight', _gmReason: 'fans', _tier: 'optional', from: 'dept:guest_services', sender: 'Guest Services', tag: 'OPERATIONS', avatar: '🌡️', type: 'normal',
    parts: {
      open: [
        { text: 'It was {temp_f}°F at first pitch last night, and the first-aid room saw {aid_n} people for the heat.', when: { angle: 'hot' } },
        { text: 'Last night was a hot one, {temp_f}°F at first pitch. The water lines ran long.', when: { angle: 'hot' } },
        { text: '{temp_f}°F at first pitch last night. We handed out every cup of ice we had.', when: { angle: 'hot' } },
        { text: 'The heat got to people last night: {temp_f}°F at first pitch and {aid_n} visits to first aid.', when: { angle: 'hot' } },
        { text: 'It was {temp_f}°F at first pitch last night, and the stands were half-empty by the seventh.', when: { angle: 'cold' } },
        { text: 'A cold one last night: {temp_f}°F at first pitch. People left early to warm up.', when: { angle: 'cold' } },
        { text: '{temp_f}°F at first pitch last night. The hot chocolate stand sold out by the fourth.', when: { angle: 'cold' } },
        { text: 'Last night was {temp_f}°F at first pitch, and you could see people\'s breath.', when: { angle: 'cold' } },
      ],
      ask: [
        { text: 'For hot nights the rest of the season, we\'d like misting fans on the concourse and free water stations ({misc_cost_xs}).', when: { angle: 'hot' } },
        { text: 'We could put misting fans in the sun sections and add water stations for hot nights ({misc_cost_xs}).', when: { angle: 'hot' } },
        { text: 'Cooling tents and free water on the hottest nights would cost {misc_cost_xs} for the season.', when: { angle: 'hot' } },
        { text: 'For cold nights, we\'d like stadium blankets for sale and a hot-drink special ({misc_cost_xs}).', when: { angle: 'cold' } },
        { text: 'We could stock blankets and run a hot-chocolate deal on cold nights ({misc_cost_xs}).', when: { angle: 'cold' } },
        { text: 'Heaters on the concourse and a cold-night drink special would cost {misc_cost_xs}.', when: { angle: 'cold' } },
      ],
      stakes: [
        'People remember being comfortable more than the score.',
        'It keeps people in their seats, and buying.',
        'Small things like this are what fans tell their friends about.',
        { text: 'Heat is how people end up in first aid. We\'d rather they didn\'t.', when: { angle: 'hot' } },
        { text: 'A cold night empties the park by the seventh inning. This keeps some of them.', when: { angle: 'cold' } },
      ],
      close: ['Your call.', 'Do we set it up?', 'Should we?', 'Worth it?'],
    },
    subject: [{ text: 'A hot night at the park', when: { angle: 'hot' } }, { text: 'Hot nights', when: { angle: 'hot' } }, { text: 'Beating the heat', when: { angle: 'hot' } },
              { text: 'A cold night at the park', when: { angle: 'cold' } }, { text: 'Cold nights', when: { angle: 'cold' } }, { text: 'Keeping people warm', when: { angle: 'cold' } }],
    preview: [{ text: 'It was {temp_f}°F at first pitch…', when: { angle: 'hot' } }, { text: 'The heat last night…', when: { angle: 'hot' } },
              { text: 'It was {temp_f}°F at first pitch…', when: { angle: 'cold' } }, { text: 'The cold last night…', when: { angle: 'cold' } }],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Set It Up', 'Do It', 'Yes'],
    noLabel: ['Not Needed', 'Leave It', 'No'],
    yesMsg: ['It\'s ready for the next one.', 'Done for the rest of the season.'],
    noMsg: ['We\'ll leave it.', 'As it is.'],
    yesEffect: { atmo: 2 }, noEffect: { atmo: -1 },
    onYes: 'weather_comfort', _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_sponsor_ks', _around: 'sponsorKs', _gmReason: 'money', _tier: 'optional', party: 'restaurants', from: 'dept:partnerships', sender: 'Partnerships', tag: 'SPONSORSHIP', avatar: '🤝', type: 'normal',
    parts: {
      open: [
        'Our pitchers struck out {k_n} last night, so every fan gets {promo_item} today, and {sponsor} had a line out the door.',
        '{k_n} strikeouts last night means {promo_item} for everyone with a ticket stub, and {sponsor} is thrilled.',
        'Last night\'s {k_n} strikeouts triggered the {sponsor} promotion: {promo_item} for the whole crowd.',
        'The {sponsor} strikeout promotion paid off last night ({k_n} strikeouts), and their stores were packed this morning.',
        { text: 'Another {k_n}-strikeout night, another day of {promo_item} from {sponsor}.', when: { againAtLeast: 1 } },
      ],
      ask: [
        '{sponsor} wants to renew the promotion through the end of the season and pay more for it, if they get a bigger sign on the concourse.',
        'They\'d like to extend it all season at a higher rate. The catch is a larger sign behind home plate.',
        '{sponsor} is offering more money to keep it going, with their logo on the video board between innings.',
        'They want to keep running it, at a better rate for us, with more ad time in the park.',
        { text: 'After last time, {sponsor} is back with an even better offer, for more signage.', when: { againLast: 'yes' } },
        { text: 'We said no last time. {sponsor} is asking again, with a better number.', when: { againLast: 'no' } },
      ],
      stakes: [
        'It\'s money for very little. The park gets a bit more crowded with ads.',
        'The fans love the giveaway. Some of them don\'t love more signs.',
        'Good money. Another logo in the view.',
        'It\'s an easy yes on the money. The look of the park is the cost.',
      ],
      close: ['Your call.', 'Do we take it?', 'Renew?', 'Should we?'],
    },
    subject: ['{sponsor} wants more', 'Strikeouts, and {promo_item}', 'The strikeout promotion', '{k_n} strikeouts and a renewal'],
    preview: ['Our pitchers struck out {k_n}…', '{sponsor} wants to renew…', 'The strikeout promotion…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Renew It', 'Take the Deal', 'Yes'],
    noLabel: ['Let It Lapse', 'No More Signs', 'Not Now'],
    yesMsg: ['Renewed, and the new sign goes up this week.', 'Renewed at the higher rate.'],
    noMsg: ['The promotion runs out as planned.', 'No renewal.'],
    yesEffect: { budget: 0.025, atmo: -1 }, noEffect: {},
  },

  { id: 'ag_complaints', _around: 'complaints', _gmReason: 'fans', _tier: 'optional', from: 'dept:guest_services', sender: 'Guest Services', tag: 'OPERATIONS', avatar: '📋', type: 'normal',
    parts: {
      open: [
        'We had a run of complaints from last night: {complaint}.',
        'The fan line has been busy this morning about {complaint}.',
        'Last night\'s survey came back, and the top complaint was {complaint}.',
        'Several fans wrote in about {complaint} last night.',
        'The emails this morning are mostly about {complaint}.',
        { text: 'More complaints from last night, this time {complaint}.', when: { againDaysAtMost: 14 } },
      ],
      ask: [
        'We can fix it before the next homestand: {fix} ({misc_cost_xs}).',
        'The fix is {fix}, and it can be done by the next home game ({misc_cost_xs}).',
        '{fix_cap} would take care of it ({misc_cost_xs}).',
        'We\'d like to get ahead of it: {fix}, about {misc_cost_xs}.',
        { text: 'You fixed the last one quickly. This one\'s {fix} ({misc_cost_xs}).', when: { againLast: 'yes' } },
      ],
      stakes: [
        'One bad night is forgiven. The same thing twice isn\'t.',
        'Fans put up with a lot. They tell their friends about this kind of thing.',
        'It\'s small, and people notice small.',
        'Left alone, it becomes the thing people say about the park.',
      ],
      close: ['Your call.', 'Do we fix it?', 'Should we?', 'Go ahead?'],
    },
    subject: ['Complaints about {complaint_short}', 'Last night\'s complaints', 'What fans said last night', 'The fan line this morning'],
    preview: ['We had a run of complaints…', 'Fans wrote in about {complaint_short}…', 'What fans said…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Fix It', 'Do It', 'Take Care of It'],
    noLabel: ['Leave It', 'It Was One Night', 'Not Now'],
    yesMsg: ['Fixed before the next homestand.', 'Taken care of.'],
    noMsg: ['We\'ll leave it.', 'One night.'],
    yesEffect: { atmo: 2 }, noEffect: { atmo: -2 },
    _budgetCost: 'misc_cost_xs',
  },

  { id: 'ag_tv_rating', _around: 'tvRating', _gmReason: 'press', _tier: 'optional', from: 'party:broadcaster', party: 'broadcaster', sender: '{tv_network}', tag: 'MARKETING', avatar: '📺', type: 'normal',
    parts: {
      open: [
        { text: 'Last night\'s broadcast drew our best rating in weeks.', when: { angle: 'up' } },
        { text: 'The numbers are in, and last night was one of our biggest audiences of the year.', when: { angle: 'up' } },
        { text: 'Viewers loved last night: the rating jumped.', when: { angle: 'up' } },
        { text: 'Last night\'s rating was the lowest we\'ve had this season.', when: { angle: 'down' } },
        { text: 'The audience has been sliding, and last night was the low point.', when: { angle: 'down' } },
        { text: 'Ratings dipped again last night.', when: { angle: 'down' } },
      ],
      ask: [
        { text: 'We\'d like to run promo spots for your next home game in prime time this week, if you\'ll give us two players for the spots.', when: { angle: 'up' } },
        { text: 'We want to ride it: promos for your next home game all week, with a couple of your players in them.', when: { angle: 'up' } },
        { text: 'Our contract says we\'re owed a make-good when numbers fall this far: free ad time on your video board.', when: { angle: 'down' } },
        { text: 'We\'re asking for a make-good: extra ad spots in the park, at no charge, for the next homestand.', when: { angle: 'down' } },
      ],
      stakes: [
        { text: 'The spots sell tickets. The players lose an afternoon to a shoot.', when: { angle: 'up' } },
        { text: 'It\'s free advertising for us, and an afternoon for two players.', when: { angle: 'up' } },
        { text: 'Saying no keeps the ad time ours. It doesn\'t help the relationship.', when: { angle: 'down' } },
        { text: 'It costs us some ad revenue. Saying no costs us goodwill with the network.', when: { angle: 'down' } },
      ],
      close: ['Your call.', 'What do you say?', 'Yes or no?'],
    },
    subject: [{ text: 'Last night\'s rating', when: { angle: 'up' } }, { text: 'A big audience', when: { angle: 'up' } },
              { text: 'Last night\'s rating', when: { angle: 'down' } }, { text: 'A make-good?', when: { angle: 'down' } }],
    preview: [{ text: 'Last night\'s broadcast drew…', when: { angle: 'up' } }, { text: 'Ratings dipped…', when: { angle: 'down' } }],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Yes', 'Go Ahead', 'Do It'],
    noLabel: ['No', 'Not This Time', 'Decline'],
    yesMsg: ['Done.', 'Set.'],
    noMsg: ['We said no.', 'Declined.'],
    yesEffect: { atmo: 1, morale: -1 }, noEffect: {},
    _angles: { up: { yesEffect: { atmo: 2, morale: -1 }, noEffect: {} }, down: { yesEffect: { budget: -0.015 }, noEffect: { atmo: -1 } } },
  },

  // ── r382 §122.283 a standout spring game: the beat writers want the player ──
  { id: 'ag_spring_star', _around: 'springStar', _gmReason: 'press', _tier: 'optional', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '📰', type: 'normal',
    parts: {
      open: [
        '{star_player} had {star_line} yesterday, and the beat writers noticed.',
        '{star_line_cap} from {star_player} has the writers talking about camp.',
        'The beat writers want to know more about {star_player} after {star_line} yesterday.',
        '{star_player}\'s day ({star_line}) made this morning\'s papers.',
        { text: 'Another big day in camp: {star_player} had {star_line}, and the writers want more.', when: { againAtLeast: 1 } },
      ],
      ask: [
        'They\'d like ten minutes with {star_player} before workouts today.',
        'A short session with {star_player} and the writers would make a good spring story.',
        'They\'re asking for {star_player} after practice.',
        'We could set up {star_player} with the beat writers this afternoon.',
      ],
      stakes: [
        'It\'s good press for the club; it costs the player a little quiet in camp.',
        'A spring story like this helps sell tickets. Some players would rather keep their heads down.',
        'Good attention in spring is easy to come by. It\'s still attention.',
        'Fans like meeting the new names early. The player gives up some practice time.',
      ],
      close: ['Your call.', 'Do we set it up?', 'Okay to arrange it?', 'Should we?'],
    },
    subject: ['The writers want {star_player}', 'A big day in camp', '{star_player}\'s spring day', 'A request from the beat writers'],
    preview: ['{star_player} had {star_line}…', 'The beat writers want {star_player}…', 'After yesterday in camp…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Set It Up', 'Make the Time', 'Yes'],
    noLabel: ['Let Them Work', 'Not in Camp', 'Not Now'],
    yesMsg: ['The writers had their story.', 'Ten minutes, and a good story.'],
    noMsg: ['Back to work in camp.', 'The writers will wait.'],
    yesEffect: { atmo: 2, morale: 1 }, noEffect: {},
  },
];
