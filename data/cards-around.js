/**
 * data/cards-around.js
 * r297 §122.183 Around the game, the first set (§122.182), written in parts (MessageParts, §122.176): each comes back
 * without reading alike. The facts in braces ({opp_bat}, {form_line}…) are the situation's own (AroundGame.js finds
 * the situation and its facts); the player a message is about is named the usual way ({active_hitter_name}…).
 *
 *   ag_scout          the advance scout before a regular-season series
 *   ag_form_bat       a hitter of ours on a hot run (the hitting coach)
 *   ag_form_arm_hot   an arm of ours on a hot run (the pitching coach)
 *   ag_form_arm_cold  an arm of ours on a cold run (the pitching coach)
 *   ag_crowd_soft     a soft stretch of crowds (the ticket office)
 *   ag_crowd_hot      a run of sellouts (the ticket office)
 *   ag_media_win      a big win: a walk-off, a shutout, a blowout (PR)
 *   ag_media_loss     a blowout loss (PR)
 *
 * Effects are the existing kinds (the user's choice): money, morale, owner trust, atmosphere, a named player's form.
 *
 * r303 §122.195 the duplicates merged (the audit, §122.194): one message for each situation, its other ways in as angles
 * (MessageParts `_angles`): ag_scout (bg1), ag_crowd_hot (mon_packed_prices), ag_crowd_soft (mon_soft_promo; the
 * owner's o4), ag_media_win (the owner's o2; the road's rd2), ag_form_arm_cold (the off day's od3). A warm outlet's
 * feature is tier_media_feature's `favor` angle (data/cards-pool.js).
 */

export const AROUND_POOL = [

  // ── The advance scout ──────────────────────────────────────────────────────
  { id: 'ag_scout', _gmReason: 'money', _around: 'scout', from: 'dept:advance_scouting', sender: 'Scouting', tag: 'SCOUTING', avatar: '🔭', type: 'normal',
    parts: {
      open: [
        'Advance report on {opp_club} ({opp_record}) ahead of the {series_len}-game set {series_where}.',
        'Our look at {opp_club} is done: {series_len} games {series_where}, and they come in at {opp_record}.',
        '{opp_club_cap} next, {series_len} games {series_where}. They\'re {opp_record}, and here\'s what we saw.',
        'We\'ve had eyes on {opp_club} all week. They\'re {opp_record}, and we get them for {series_len} games {series_where}.',
        'The book on {opp_club} for the {series_len}-game series {series_where}: they\'re {opp_record}.',
        { text: 'You passed on the extra work last time, so this is the short version: {opp_club}, {opp_record}, {series_len} games {series_where}.', when: { last: 'no' } },
        { text: 'No video package last time, so just the basics on {opp_club} ({opp_record}), {series_len} games {series_where}.', when: { last: 'no' } },
        { text: 'Keeping it short since we went without the extra work last series. {opp_club_cap} come in at {opp_record}; {series_len} games {series_where}.', when: { last: 'no' } },
      ],
      ask: [
        'The bat to worry about is {opp_bat}: {opp_bat_line}. On the mound, {opp_arm} has been sharp, with {opp_arm_line}.',
        '{opp_bat} is the one carrying them ({opp_bat_line}). {opp_arm} is their arm in form: {opp_arm_line}.',
        'Their lineup runs through {opp_bat} right now, {opp_bat_line}. Watch {opp_arm} too: {opp_arm_line}.',
        'If one hitter beats us, it\'s {opp_bat} ({opp_bat_line}). And {opp_arm} comes in hot, {opp_arm_line}.',
        '{opp_bat} has been the problem for everyone lately: {opp_bat_line}. Their best arm this week is {opp_arm}, {opp_arm_line}.',
      ],
      stakes: [
        'We can cut a full video package on both of them for {scout_cost}: every pitch, every swing, every tendency.',
        'For {scout_cost} we\'d put a second scout on them and have a pitch-by-pitch breakdown in the clubhouse before the opener.',
        'With {scout_cost} for extra video and a second pair of eyes, the staff would have a real plan for both.',
        'A deeper workup on the two of them runs {scout_cost}. The coaches like having it; the players like it more.',
        'We\'d need {scout_cost} to break down their last two weeks properly. Without it, the staff go off this note.',
      ],
      close: [
        'Want the full package?',
        'Your call on the extra work.',
        'Say the word and it\'s on their lockers by batting practice.',
        'Do we spend it?',
        'Let us know before the opener.',
      ],
    },
    subject: ['Advance report: {opp_club}', 'The scouting report on {opp_club}', 'Scouting {opp_club}', 'Ahead of {opp_club}', 'The book on {opp_club}'],
    preview: ['{opp_bat} and {opp_arm} are the ones to watch…', 'The report on {opp_club} is in…', 'What we saw from {opp_club}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Do the full package', 'Spend it', 'Get the video done', 'Yes, the full workup'],
    noLabel: ['The report is enough', 'Not this series', 'Skip the extra work', 'We\'re fine as is'],
    yesMsg: ['The package was on every locker by batting practice.', 'The staff went through the video twice before the opener.', 'The extra work is done; the coaches had their plan.'],
    noMsg: ['The staff went off the written report.', 'No extra video this series.', 'The report was posted in the clubhouse as it was.'],
    _budgetCost: 'scout_cost',
    onYes: 'scout_series',   // r316 §122.211 the full package: an edge for the series (the advance report, §90)
    yesEffect: { morale: 3 }, noEffect: { morale: 1 },   // (r303 §122.195 the travel-day report's, bg1, merged in)
    autoResolve: 'no', _ttl: 1 },

  // ── A hitter on a hot run (the hitting coach) ──────────────────────────────
  // r318 §122.214–215 the line: the extra work is the coach's call; the GM is asked only for what costs money.
  { id: 'ag_form_bat', _around: 'form', from: 'staff:hittingCoach', sender: '{hitting_coach_name} (Hitting Coach)', tag: 'COACHING', avatar: '🏏', type: 'normal',
    _gmReason: 'money',
    parts: {
      open: [
        '{active_hitter_name} is locked in: {form_line}.',
        'Look at {active_hitter_name} lately: {form_line}.',
        'Something clicked for {active_hitter_name}: {form_line}.',
        '{active_hitter_name} is on a tear, {form_line}.',
      ],
      ask: [
        'I\'m adding some early cage work while it\'s this good, and I want the swing on film so we can find it again when it goes.',
        'This is when to bank a swing, not in a cold spell, so I\'m putting in early work with {active_hitter_name} this week.',
        'I\'m going to use this: a few early sessions this week, and the swing on tape to go back to.',
        'I\'m banking it while it lasts, with some extra early swings and a film study of what\'s going right.',
      ],
      stakes: [
        'What I need from you is the camera: a high-speed rig in the cage for the week runs {misc_cost_xs}.',
        'The one thing I can\'t do on my own is the film. A high-speed camera rental for the week is {misc_cost_xs}.',
        'Our cage camera can\'t show what I want to see. A proper high-speed rig for the week costs {misc_cost_xs}.',
      ],
      close: [
        'Without it, I\'ll do what I can with the camera we have.',
        'If not, we\'ll get by with ours.',
        'Either way the work happens; the rig makes it stick.',
      ],
    },
    subject: ['{active_hitter_name} is locked in', 'A hot bat: {active_hitter_name}', 'Banking {active_hitter_name}\'s swing', '{active_hitter_name} on a tear'],
    preview: ['{active_hitter_name}: {form_line}…', 'While {active_hitter_name} is this hot…', 'Something clicked for {active_hitter_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Rent the camera rig', 'Pay for the film work', 'Get the high-speed rig'],
    noLabel: ['Use what we have', 'Make do with ours', 'Not this time'],
    yesMsg: ['The rig is up in the cage; the swing is on film.', 'High-speed film of {active_hitter_name}\'s swing, banked.'],
    noMsg: ['The coach is working with the cage camera we have.', 'The early work goes on, with our own camera.'],
    yesEffect: { ovr: 1 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
    autoResolve: 'no', _ttl: 2 },

  // ── An arm on a hot run (the pitching coach) ───────────────────────────────
  // r318 §122.215 the study is the coach's; the GM is asked for the lab time.
  { id: 'ag_form_arm_hot', _around: 'form', from: 'staff:pitchingCoach', sender: '{pitching_coach_name} (Pitching Coach)', tag: 'COACHING', avatar: '⚾', type: 'normal',
    _gmReason: 'money',
    parts: {
      open: [
        '{active_pitcher_name} is dealing: {form_line}.',
        '{active_pitcher_name} has been as good as anyone in the league lately, {form_line}.',
        'Quick one on {active_pitcher_name}: {form_line}.',
        '{active_pitcher_name} has found something, {form_line}.',
      ],
      ask: [
        'I\'m going through the video this week to pin down what\'s different: the grip, the slot, all of it.',
        'I\'m writing down exactly what\'s working this week, so we can get back to it when it slips.',
        'A run like this is the best time to learn, so I\'m mapping it now: pitch shapes, release point, sequencing.',
      ],
      stakes: [
        'Video only goes so far. A motion-capture session at the lab across town would measure all of it, for {misc_cost_xs}.',
        'What would make it exact is an hour at the biomechanics lab, {misc_cost_xs}, between starts.',
        'The lab can capture the delivery to the inch. It\'s {misc_cost_xs} for a session between outings.',
      ],
      close: [
        'Without it, the video will have to do.',
        'If not, I\'ll work from the tape.',
        'Your money, your call; the study happens either way.',
      ],
    },
    subject: ['{active_pitcher_name} is dealing', 'A hot run: {active_pitcher_name}', 'What\'s working for {active_pitcher_name}'],
    preview: ['{active_pitcher_name}: {form_line}…', 'While {active_pitcher_name} is this good…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Book the lab session', 'Pay for the motion capture', 'Send them to the lab'],
    noLabel: ['The video is enough', 'Work from the tape', 'Not this time'],
    yesMsg: ['The lab session is done; what\'s working is measured and written down.', '{active_pitcher_name}\'s delivery is captured to the inch.'],
    noMsg: ['The coach is working from the video.', 'The study goes on, from the tape.'],
    yesEffect: { ovr: 1 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
    autoResolve: 'no', _ttl: 2 },

  // ── An arm on a cold run (the pitching coach) ──────────────────────────────
  // r318 §122.215 the extra side work is the coach's; the GM is asked for a specialist (or, on an off day, to open
  // the building for the session: od3's angle, merged in r303).
  { id: 'ag_form_arm_cold', _around: 'form', from: 'staff:pitchingCoach', sender: '{pitching_coach_name} (Pitching Coach)', tag: 'COACHING', avatar: '⚾', type: 'normal',
    _gmReason: 'money',
    parts: {
      open: [
        '{active_pitcher_name} is struggling: {form_line}.',
        'I\'m worried about {active_pitcher_name}: {form_line}.',
        '{active_pitcher_name} has lost something lately, {form_line}.',
        'It hasn\'t been pretty for {active_pitcher_name}: {form_line}.',
      ],
      ask: [
        'Something in the delivery has drifted, and I\'m adding side sessions this week to find it.',
        'I\'m putting in extra side work until the release point comes back.',
        'I\'m reworking the mechanics in the bullpen this week.',
        { text: 'It\'s an off day, and I\'d like {active_pitcher_name} in the bullpen this afternoon, with nobody around, to work on the release point.', when: { angle: 'offday' } },
        { text: 'With the day off, I want an hour in the bullpen this afternoon to rebuild the delivery.', when: { angle: 'offday' } },
        { text: 'Nobody is here today, which makes it the best chance for a quiet bullpen session on the mechanics.', when: { angle: 'offday' } },
      ],
      stakes: [
        'A second set of eyes would help: a mechanics specialist I trust can come in for two days, {misc_cost_xs}.',
        'I\'d like to bring in a delivery specialist for a couple of days. It\'s {misc_cost_xs}.',
        'There\'s a specialist who fixes exactly this. Two days of their time is {misc_cost_xs}.',
        { text: 'The building is closed today, so it needs the bullpen opened and a trainer on hand: {misc_cost_xs} in staff time.', when: { angle: 'offday' } },
        { text: 'Opening the park on an off day means a grounds worker and a trainer on overtime, {misc_cost_xs}.', when: { angle: 'offday' } },
        { text: 'With the park closed, I need the bullpen opened and a trainer there: {misc_cost_xs} in overtime.', when: { angle: 'offday' } },
      ],
      close: [
        'Without it, I\'ll keep at it myself.',
        'If not, the side work goes on with me.',
        'Your call on the money.',
      ],
    },
    subject: ['{active_pitcher_name} is struggling', 'Fixing {active_pitcher_name}', 'A rough run for {active_pitcher_name}'],
    preview: ['{active_pitcher_name}: {form_line}…', 'Something has drifted in {active_pitcher_name}\'s delivery…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Bring in the specialist', 'Pay for the help', 'Get a second set of eyes'],
    noLabel: ['The coach handles it', 'Keep it in-house', 'Not this time'],
    yesMsg: ['The specialist is in for two days.', '{active_pitcher_name} has a second set of eyes on the delivery.'],
    noMsg: ['The coach is handling the side work.', 'It stays in-house.'],
    yesEffect: { ovr: 1 }, noEffect: {},
    _budgetCost: 'misc_cost_xs',
    autoResolve: 'no', _ttl: 2,
    _angles: { offday: { yesLabel: ['Open the bullpen', 'Pay the overtime'], noLabel: ['Keep the building closed', 'It can wait'],
      yesMsg: ['The bullpen is open this afternoon.', 'Session set for this afternoon.'], noMsg: ['The building stays closed today.'],
      yesEffect: {}, onYes: 'offday_session', _trainGain: 1 } } },

  // ── A soft stretch of crowds (the ticket office; in a rebuild, after a no, the owner) ──────────────────────
  // r303 §122.195 one message for the soft gate: the ticket office's promotion (mon_soft_promo merged in, its
  // effects), and the owner's discount (o4) as the `owner` angle: in a rebuild, once the ticket office has been told no.
  { id: 'ag_crowd_soft', _around: 'crowd', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎟️', type: 'normal',
    parts: {
      open: [
        'The last {crowd_games} home games averaged {crowd_avg} in a park that holds {capacity}.',
        'We\'re looking at {crowd_avg} a night over the last {crowd_games} home games. Capacity is {capacity}.',
        'Crowds have been soft: {crowd_avg} on average over the last {crowd_games} at home.',
        'Not great at the gate. {crowd_avg} a game over the last {crowd_games}, out of {capacity} seats.',
      ],
      ask: [
        'We\'d run a family four-pack over the next six home games: a quarter off, with a meal voucher.',
        'We want to take 25% off the next six home dates with a family pack, and push group tickets hard.',
        'A promotion for the next six home games would fill some of it: family four-packs at a quarter off, a kids\' deal.',
        'We\'d like a quarter off for families over the next six home games, meal vouchers included, and we\'d promote it hard.',
      ],
      stakes: [
        'Each ticket brings in less, but a lot more of them sell, and a fuller park is louder.',
        'We give up some money a seat. The players notice a full park, though.',
        'It costs us per ticket, and the full seats pay some of it back at concessions.',
      ],
      close: [
        'Shall we run it?',
        'Can we go ahead?',
        'Let us know and we\'ll start Monday.',
      ],
    },
    subject: ['Soft crowds lately', 'Filling the seats', 'A promotion for the homestand', 'The gate is down'],
    preview: ['{crowd_avg} a game over the last {crowd_games}…', 'Crowds have been soft…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Run the promotion', 'Cut the prices', 'Fill the park'],
    noLabel: ['Hold prices', 'Not now', 'Leave the prices'],
    yesMsg: ['Four-packs are on sale for the next six home games.', 'The family promotion runs over the next six home dates.'],
    noMsg: ['Prices held. The upper deck stays quiet.', 'No promotion this time.'],
    yesEffect: { gate: { price: -0.25, fill: 0.15, homeGames: 6 }, atmo: 2 }, noEffect: { atmo: -2 },
    autoResolve: 'no', _ttl: 3,
    _angles: {
      owner: {
        from: 'owner', sender: '{owner_name}', tag: 'OWNERSHIP', avatar: '💼', autoResolveTax: { morale: -1 },
        parts: {
          open: [
            'I\'ve been watching the gate: {crowd_avg} a night over the last {crowd_games} home games.',
            'The park has looked half empty, {crowd_avg} a game out of {capacity}.',
            'I know the ticket office already asked, but {crowd_avg} a night isn\'t good enough.',
          ],
          ask: [
            'I want 15% off tickets for the next ten home games to fill the park during the rebuild.',
            'Take 15% off for the next ten home dates. A rebuilding club needs a full park.',
            'I\'d like prices down 15% for the next ten home games while we build this thing.',
          ],
          stakes: [
            'Every seat sells for less, but more of them sell, and a fuller ballpark lifts the whole place.',
            'Holding prices protects the take on each ticket, and you\'ll hear about it from me.',
            'It costs us at the gate, but the fans who come now are the ones who stay.',
          ],
          close: ['Approve it.', 'I\'d like an answer today.', 'Can I count on you?'],
        },
        subject: ['Let\'s lower ticket prices', 'The empty seats', 'A discount for the rebuild'],
        preview: ['I want 15% off tickets for the next ten home games…', 'I\'ve been watching the gate…'],
        yesLabel: ['Approve the discount', 'Lower the prices', 'Do it'],
        noLabel: ['Hold prices', 'Not yet', 'Keep them where they are'],
        yesMsg: ['Prices are lowered for the next ten home games. The crowds will tell us if it works.', 'Done. Fifteen percent off for the next ten home dates.'],
        noMsg: ['Prices held. I accept it, for now.', 'Fine. We\'ll see how the gate looks.'],
        yesEffect: { morale: 2, atmo: 4, gate: { price: -0.15, fill: 0.10, homeGames: 10 } }, noEffect: { atmo: -2, ownerTrust: -2 },
      },
    } },

  // ── A run of sellouts (the ticket office) ──────────────────────────────────
  { id: 'ag_crowd_hot', _around: 'crowd', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎟️', type: 'normal',
    parts: {
      open: [
        '{sellouts} sellouts in the last {crowd_games} home games.',
        'We\'ve sold every seat {sellouts} times in the last {crowd_games} at home.',
        'The phones haven\'t stopped: {sellouts} sellouts over the last {crowd_games} home games.',
        'Demand is way up. {sellouts} of the last {crowd_games} home games were sellouts.',
        'We\'re averaging {crowd_avg} a night in a {capacity}-seat park, with {sellouts} sellouts in the last {crowd_games}.',
      ],
      ask: [
        'We\'d like to raise prices 10% for the next ten home games while demand is this high.',
        'We want prices up about 10% for the next ten home dates.',
        'We think the next ten home games can carry higher prices, mostly in the good seats.',
        'We\'d raise prices 10% for the next ten home games and see what the market holds.',
      ],
      stakes: [
        'It\'s real money, but a few regulars will grumble, and some seats may go empty.',
        'More per ticket, at the cost of some goodwill with the season-ticket crowd.',
        'Fans notice a price jump during a good run, and not everyone takes it well.',
      ],
      close: [
        'Can we do it?',
        'Your call.',
        'Shall we?',
      ],
    },
    subject: ['Sellouts: raise prices?', 'The park is full', 'Pricing the next homestand', 'Demand is up'],
    preview: ['{sellouts} sellouts in the last {crowd_games}…', 'Every seat sold…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Raise the prices', 'Take the money', 'Go ahead'],
    noLabel: ['Keep prices where they are', 'Not during a good run', 'Leave them'],
    yesMsg: ['Prices are up 10% for the next ten home games.', 'The good seats cost more for the next ten home dates.'],
    noMsg: ['Prices held. The fan blogs noticed, in a good way.', 'Prices stay put; the regulars noticed.'],
    // r303 §122.195 the sellout message's effects (mon_packed_prices, merged in)
    yesEffect: { gate: { price: 0.10, fill: -0.03, homeGames: 10 }, atmo: -2 }, noEffect: { atmo: 2, morale: 1 },
    autoResolve: 'no', _ttl: 3 },

  // ── A big win (PR) ─────────────────────────────────────────────────────────
  { id: 'ag_media_win', _around: 'media', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: {
      open: [
        'Everyone wants a piece of {game_line}.',
        'The phones have been going since {game_line}.',
        'After {game_line}, we\'ve had requests all morning.',
        '{game_line_cap} has the city talking.',
      ],
      ask: [
        'The morning shows want the manager on air, and two radio stations want time with the clubhouse.',
        'We could send the manager and a couple of players to the morning shows and do a radio hit at noon.',
        'TV wants the manager live tomorrow morning, and the papers want an hour in the clubhouse.',
        'We\'d like to say yes to the TV and radio requests: the manager, plus two players before batting practice.',
        // r303 §122.195 on the road: the morning show there (rd2, merged in)
        { text: 'The morning show in {road_city} wants {leader_player_name} live tomorrow, and the hosts are friendly.', when: { angle: 'road' } },
        { text: 'Even on the road it\'s spread: the {road_city} morning show wants {leader_player_name} on air tomorrow.', when: { angle: 'road' } },
        { text: 'The {road_city} stations have called too. Their morning show wants {leader_player_name} live in the morning.', when: { angle: 'road' } },
      ],
      stakes: [
        'It\'s good for the club\'s profile. It also eats the players\' morning before a game.',
        'Moments like this sell tickets. The clubhouse would rather just get ready to play.',
        'The city loves it, though the players lose some of their routine.',
        'It\'s the kind of attention that builds a fan base. Some players find it a chore.',
        { text: 'It\'s good for the club\'s name around the league. It\'s also an early call on a road day, and the manager would rather the players rest.', when: { angle: 'road' } },
        { text: 'A road market hearing about us is worth something. The car comes at six, though.', when: { angle: 'road' } },
        { text: 'It builds the club\'s name in another market. It costs a player sleep before a road game.', when: { angle: 'road' } },
      ],
      close: [
        'Do we say yes?',
        'Your call.',
        'Should we book it?',
      ],
    },
    subject: ['Media requests after last night', 'Everyone wants a word', 'TV and radio calling', 'After the big win'],
    preview: ['The requests started after {game_line}…', 'TV wants the manager…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Book them', 'Say yes to all of it', 'Do the rounds'],
    noLabel: ['Keep the focus on the next game', 'Statement only', 'Turn them down'],
    yesMsg: ['The manager was on every morning show.', 'The rounds are booked: TV, radio and the papers.'],
    noMsg: ['A short statement went out instead.', 'The clubhouse stayed quiet.'],
    yesEffect: { atmo: 2, morale: -1 }, noEffect: { atmo: -1 },
    autoResolve: 'no', _ttl: 1,
    _angles: {
      road: {},   // (its versions above; a road series' morning show)
      // r303 §122.195 the owner wants the GM on the air (o2, merged in): the first big moment of each season
      owner: {
        from: 'owner', sender: '{owner_name}', tag: 'OWNERSHIP', avatar: '💼', autoResolveTax: { morale: -1 },
        party: 'radio', partyW: { yes: 1, no: 0, ignored: 0 }, partyMoment: { yes: 'your interview on the air' },
        parts: {
          open: [
            'Everyone is talking about {game_line}.',
            '{game_line_cap} is the best thing that has happened to the fan base in a while.',
            'After {game_line}, the phones haven\'t stopped.',
          ],
          ask: [
            'I want you on local radio and at a press availability this week. The fans should hear from the front office.',
            'I\'d like you to do the radio rounds and a press availability while people are listening.',
            'Do a local radio interview and take questions from the press. You, not just the manager.',
          ],
          stakes: [
            'It\'s good for the brand; sponsors and boosters follow good press. I know it means two days away from scouting prep.',
            'The fan base needs a face upstairs. It costs you a couple of days of prep.',
            'Moments like this sell season tickets. It does take you away from the work for a few days.',
          ],
          close: ['Will you do it?', 'I\'d like a yes.', 'Can I count on you?'],
        },
        subject: ['I want you on local media', 'The front office on the air', 'Your turn at the microphone'],
        preview: ['I\'d like you to do a local radio interview…', 'Everyone is talking about {game_line}…'],
        yesLabel: ['Do the media', 'Book the interviews', 'Yes'], noLabel: ['Skip it', 'Let the manager do it', 'Not this week'],
        yesMsg: ['Great press. The fan buzz is up. Thank you.', 'Good interviews. The fans heard from us.'],
        noMsg: ['You skipped it. I\'m disappointed.', 'The manager did the talking. I wanted you there.'],
        yesEffect: { morale: 2, atmo: 4 }, noEffect: { atmo: -4 },
        onYes: 'media_boost', onNo: 'media_suppress',
      },
    } },

  // ── A blowout loss (PR) ────────────────────────────────────────────────────
  { id: 'ag_media_loss', _around: 'media', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: {
      open: [
        'The coverage of {game_line} is rough.',
        'The talk shows haven\'t let go of {game_line}.',
        'After {game_line}, the questions are coming fast.',
        '{game_line_cap} is the story this morning, and not in a good way.',
      ],
      ask: [
        'We\'d like the manager to take questions before tonight\'s game, open to everyone.',
        'We think the manager should face it head-on with a full press conference today.',
        'The best move may be a proper press conference this afternoon rather than a written statement.',
        'We\'d put the manager in front of the cameras early to answer all of it.',
      ],
      stakes: [
        'It shows the club isn\'t hiding. It also keeps the story alive another day.',
        'Ownership likes when we own it. The clubhouse would rather move on.',
        'Fronting it earns credit upstairs, but it puts another night\'s loss on everyone\'s mind.',
      ],
      close: [
        'Do we do it?',
        'Your call.',
        'Shall we set it up?',
      ],
    },
    subject: ['After last night', 'The coverage is rough', 'Facing the questions', 'A press conference?'],
    preview: ['The coverage of {game_line}…', 'The questions are coming fast…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Hold the press conference', 'Face it head-on', 'Take every question'],
    noLabel: ['A statement is enough', 'Move on quietly', 'No press conference'],
    yesMsg: ['The manager took every question.', 'The press conference is done; the story moved on.'],
    noMsg: ['A short statement went out.', 'No press conference; the club moved on.'],
    yesEffect: { ownerTrust: 1, morale: -1 }, noEffect: { ownerTrust: -1 },
    autoResolve: 'no', _ttl: 1 },

  // ── r298 §122.185 Memory: a warm party offers a favor; a cool or sour one pulls back ───────────────────────
  // The party is the situation's (AroundGame.js: the standing, from Memory.js); {party_name} its name, {party_moment}
  // the moment that fits the standing (a callback, when there is one: `when: { recall: true }`).

  { id: 'mem_favor_sponsor', _around: 'memory', from: 'dept:partnerships', sender: 'Partnerships', tag: 'MARKETING', avatar: '🤝', type: 'good',
    partyAsk: 'offer', partyMoment: { yes: 'the community night they paid for' },
    parts: {
      open: [
        '{party_name_cap} called with an offer, unprompted.',
        'Good news from {party_name}.',
        'We heard from {party_name} this morning, and it\'s a nice one.',
        { text: '{party_name_cap} still talks about {party_moment}, and they want to do more.', when: { recall: true } },
        { text: 'Since {party_moment}, {party_name} has been easy to work with. Here\'s the latest.', when: { recall: true } },
      ],
      ask: [
        'They\'d like to put {favor_amt} toward a community night at the ballpark, their name on it, our staff running it.',
        'They want to underwrite a family night this homestand: {favor_amt} from them, and the club gets the credit too.',
        'They\'re offering {favor_amt} to sponsor a kids\' clinic on the field before a weekend game.',
      ],
      stakes: [
        'It\'s their money and our ballpark. The only cost is a few hours of staff time.',
        'There\'s no catch that we can find; they like how the partnership has gone.',
        'We\'d have to fit it into a busy homestand, but the work is light.',
      ],
      close: ['Shall we say yes?', 'Can we take it?', 'Your call.'],
    },
    subject: ['An offer from {party_name}', '{party_name_cap} wants to do more', 'A community night, on {party_name}'],
    preview: ['{party_name_cap} called with an offer…', 'Good news from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Take it', 'Say yes', 'Set it up'], noLabel: ['Not this time', 'Thank them, but no', 'Pass'],
    yesMsg: ['The night is on the calendar, with their name on it.', 'Done. They were thrilled.'],
    noMsg: ['We thanked them and passed.', 'Not this time; they understood.'],
    _revenueToken: 'favor_amt', yesEffect: { atmo: 1 }, noEffect: {},
    autoResolve: 'no', _ttl: 3 },

  { id: 'mem_favor_community', _around: 'memory', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🏘️', type: 'good',
    partyAsk: 'offer', partyMoment: { yes: 'the thank-you night' },
    parts: {
      open: [
        '{party_name_cap} reached out to say thank you, and they want to show it.',
        'A nice note from {party_name} today.',
        'We\'ve built real goodwill with {party_name}, and they\'d like to give some back.',
        { text: '{party_name_cap} hasn\'t forgotten {party_moment}.', when: { recall: true } },
        { text: 'After {party_moment}, {party_name} wants to return the favor.', when: { recall: true } },
      ],
      ask: [
        'They\'d like to bring a few hundred of their families to a weekday game and fill the upper deck, with volunteers working the concourse.',
        'They want to organize a thank-you night: their people in the stands, a banner on the concourse, and a check presentation on the field.',
        'They\'re offering volunteers for our next community event and a group outing to a home game.',
      ],
      stakes: [
        'It costs us a few comp tickets and some staff time. The crowd and the goodwill are worth more.',
        'It\'s a light lift for us, and the players notice a full upper deck.',
        'Nothing to lose except an hour of planning.',
      ],
      close: ['Shall we set it up?', 'Your call.', 'Can we say yes?'],
    },
    subject: ['A thank-you from {party_name}', '{party_name_cap} wants to give back', 'Goodwill, returned'],
    preview: ['{party_name_cap} reached out to say thank you…', 'A nice note from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Set it up', 'Say yes', 'Welcome them'], noLabel: ['Not right now', 'Thank them, but no', 'Pass'],
    yesMsg: ['The night is set, and the upper deck will be full.', 'Done. They were delighted.'],
    noMsg: ['We thanked them; maybe another time.', 'Not right now; they understood.'],
    yesEffect: { atmo: 2 }, noEffect: {},
    autoResolve: 'no', _ttl: 3 },

  // r303 §122.195 retired: a warm outlet's feature is tier_media_feature's `favor` angle (data/cards-pool.js)
  { id: 'mem_favor_media', _retired: true, _retiredWhy: 'merged into tier_media_feature (§122.195)', _around: 'memory', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'good',
    partyAsk: 'offer', partyMoment: { yes: 'the feature they ran on the club' },
    parts: {
      open: [
        '{party_name_cap} wants to do a feature on the club.',
        'An offer from {party_name}: a long feature, the kind they rarely do.',
        'Good relationship, good timing: {party_name} wants a big piece on us.',
        { text: '{party_name_cap} remembers {party_moment}, and they\'d like to do more with us.', when: { recall: true } },
        { text: 'Since {party_moment}, {party_name} has been in our corner. Now they want a feature.', when: { recall: true } },
      ],
      ask: [
        'Behind the scenes for a full day: the clubhouse, the front office, the field crew.',
        'A week of access: batting practice, the training room, a sit-down with you.',
        'A profile of the club this season, with interviews across the roster and the staff.',
      ],
      stakes: [
        'It\'s great for the club\'s profile. The players lose some privacy for a few days.',
        'The fans will love it; the clubhouse will put up with it.',
        'Attention like this sells tickets, though it eats into everyone\'s routine.',
      ],
      close: ['Do we open the doors?', 'Your call.', 'Shall we say yes?'],
    },
    subject: ['A feature from {party_name}', '{party_name_cap} wants a big piece', 'Behind the scenes, for {party_name}'],
    preview: ['{party_name_cap} wants to do a feature…', 'An offer from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Open the doors', 'Say yes', 'Do the feature'], noLabel: ['Keep the doors closed', 'Not this season', 'Pass'],
    yesMsg: ['The crew starts tomorrow.', 'The feature is on; the clubhouse knows.'],
    noMsg: ['We passed, politely.', 'Not this season.'],
    yesEffect: { atmo: 2, morale: -1 }, noEffect: {},
    autoResolve: 'no', _ttl: 3 },

  { id: 'mem_favor_city', _around: 'memory', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🏛️', type: 'good',
    partyAsk: 'offer', partyMoment: { yes: 'the help with game-day traffic' },
    parts: {
      open: [
        'A call from {party_name}, and for once they\'re offering something.',
        'Good news from {party_name}.',
        'The relationship with {party_name} is paying off.',
        { text: 'After {party_moment}, {party_name} wants to help us out.', when: { recall: true } },
        { text: '{party_name_cap} still mentions {party_moment}, and they\'ve made us an offer.', when: { recall: true } },
      ],
      ask: [
        'They\'ll waive the event permit fees for the rest of the homestand, worth about {favor_amt}.',
        'They\'re offering extra traffic officers on weekend games at the city\'s cost, about {favor_amt} we won\'t spend.',
        'They want to cover {favor_amt} of our game-day street closures this month.',
      ],
      stakes: [
        'There\'s an unspoken expectation that we show up when the city asks next time.',
        'It comes with goodwill attached; they\'ll remember if we take it.',
        'Taking it means being there for them later. That seems fair.',
      ],
      close: ['Shall we accept?', 'Your call.', 'Do we take it?'],
    },
    subject: ['An offer from {party_name}', 'Help from {party_name}', '{party_name_cap} wants to help'],
    preview: ['Good news from {party_name}…', 'A call from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Accept', 'Take the help', 'Say yes'], noLabel: ['Decline politely', 'We\'re fine', 'Pass'],
    yesMsg: ['Accepted, with thanks.', 'Done; the city is covering it.'],
    noMsg: ['We declined politely.', 'We said we\'re fine for now.'],
    _revenueToken: 'favor_amt', yesEffect: { atmo: 1 }, noEffect: {},
    autoResolve: 'no', _ttl: 3 },

  { id: 'mem_cold_sponsor', _around: 'memory', from: 'dept:partnerships', sender: 'Partnerships', tag: 'MARKETING', avatar: '🤝', type: 'urgent',
    partyAsk: 'request', partyMoment: { yes: 'how you made things right', no: 'the time you let them walk away' },
    parts: {
      open: [
        '{party_name_cap} is pulling back.',
        'A difficult call with {party_name} this morning.',
        'The relationship with {party_name} has cooled, and it\'s showing.',
        { text: '{party_name_cap} brought up {party_moment} again. They haven\'t let it go.', when: { recall: true } },
        { text: 'It goes back to {party_moment}. {party_name_cap} is still unhappy.', when: { recall: true } },
      ],
      ask: [
        'They want to cut their in-park activations for the rest of the season. A make-good package, {mend_cost} in extra signage and suite nights, would probably keep them.',
        'They\'re talking about not renewing. A gesture now, {mend_cost} in added exposure, could turn it around.',
        'They\'ve stopped returning calls about next year. We\'d spend {mend_cost} on a hospitality package to win them back.',
      ],
      stakes: [
        'Losing them would cost more than the make-good, and other sponsors talk.',
        'If we do nothing, the partnership probably ends quietly at the renewal.',
        'Other partners will notice how we handle this one.',
      ],
      close: ['Do we spend it?', 'Your call.', 'Shall we try?'],
    },
    subject: ['{party_name_cap} is pulling back', 'Trouble with {party_name}', 'Saving the {party_name} deal'],
    preview: ['{party_name_cap} is pulling back…', 'A difficult call with {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Make it right', 'Spend it', 'Win them back'], noLabel: ['Let them go', 'Hold firm', 'Not worth it'],
    yesMsg: ['The make-good package went out today.', 'We reached out with the package; they took the call.'],
    noMsg: ['We let it be. The renewal will tell.', 'We held firm.'],
    _budgetCost: 'mend_cost', yesEffect: {}, noEffect: { ownerTrust: -1, atmo: -1 },
    autoResolve: 'no', _ttl: 3 },

  { id: 'mem_cold_community', _around: 'memory', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🏘️', type: 'urgent',
    partyAsk: 'request', partyMoment: { yes: 'how you made amends', no: 'the time you stayed quiet' },
    parts: {
      open: [
        '{party_name_cap} has been critical of the club in public this week.',
        'We have a problem with {party_name}.',
        '{party_name_cap} feels ignored by the club, and they\'ve started saying so.',
        { text: '{party_name_cap} hasn\'t forgotten {party_moment}, and they said so on local radio.', when: { recall: true } },
        { text: 'It\'s still about {party_moment}. {party_name_cap} brought it up again at a public meeting.', when: { recall: true } },
      ],
      ask: [
        'We\'d like to make amends: {mend_cost} toward their next event and a visit from a few players.',
        'A sit-down with their leaders and a {mend_cost} donation would go a long way.',
        'We could invite them to the park, cover {mend_cost} of their program costs, and talk it through.',
      ],
      stakes: [
        'Left alone, this turns into a story about the club not caring.',
        'Other groups are watching how we answer.',
        'It\'s small money against the club\'s name in the community.',
      ],
      close: ['Do we reach out?', 'Your call.', 'Shall we make it right?'],
    },
    subject: ['A problem with {party_name}', '{party_name_cap} is unhappy', 'Making amends with {party_name}'],
    preview: ['{party_name_cap} has been critical of the club…', 'We have a problem with {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Make amends', 'Reach out', 'Make it right'], noLabel: ['Stay quiet', 'Let it pass', 'Not now'],
    yesMsg: ['We reached out; the meeting is set.', 'The donation went out with a note.'],
    noMsg: ['We stayed quiet. It may blow over.', 'We let it pass.'],
    _budgetCost: 'mend_cost', yesEffect: { atmo: 1 }, noEffect: { atmo: -2 },
    autoResolve: 'no', _ttl: 3 },

  { id: 'mem_cold_media', _around: 'memory', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'urgent',
    partyAsk: 'request', partyMoment: { yes: 'the sit-down you gave them', no: 'the interview you refused' },
    parts: {
      open: [
        '{party_name_cap} ran a sharp piece on the front office this morning.',
        'The coverage from {party_name} has turned against us.',
        '{party_name_cap} has been hard on the club lately, and it\'s getting personal.',
        { text: '{party_name_cap} is still sore about {party_moment}, and it shows in their coverage.', when: { recall: true } },
        { text: 'Since {party_moment}, {party_name} has had it in for us. Today\'s piece was the worst yet.', when: { recall: true } },
      ],
      ask: [
        'They\'ve asked for a sit-down with you. Giving it to them would cool things off.',
        'We think you should do a long interview with them and answer the criticism directly.',
        'A one-on-one with their lead writer would show we\'re not hiding.',
      ],
      stakes: [
        'It\'s an hour of your week, and they won\'t go easy. Saying no keeps the story going.',
        'Ownership reads them. A good interview helps upstairs; ducking it doesn\'t.',
        'Fronting it is uncomfortable, but the alternative is a season of this.',
      ],
      close: ['Will you do it?', 'Your call.', 'Shall we set it up?'],
    },
    subject: ['Tough coverage from {party_name}', '{party_name_cap} wants a sit-down', 'Answering {party_name}'],
    preview: ['{party_name_cap} ran a sharp piece…', 'The coverage from {party_name} has turned…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Do the interview', 'Face them', 'Set it up'], noLabel: ['Decline', 'No comment', 'Ignore it'],
    yesMsg: ['The sit-down is set for tomorrow.', 'You\'ll face them this week.'],
    noMsg: ['We declined. They\'ll write about that too.', 'No comment.'],
    yesEffect: { ownerTrust: 1, morale: -1 }, noEffect: { atmo: -1 },
    autoResolve: 'no', _ttl: 2 },

  { id: 'mem_cold_city', _around: 'memory', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🏛️', type: 'urgent',
    partyAsk: 'request', partyMoment: { yes: 'the gesture you made', no: 'the time you didn\'t answer' },
    parts: {
      open: [
        '{party_name_cap} has gone cold on us.',
        'Our permits are suddenly taking twice as long. It\'s {party_name}.',
        'The relationship with {party_name} has slipped, and they\'re making it felt.',
        { text: '{party_name_cap} still brings up {party_moment}.', when: { recall: true } },
        { text: 'It goes back to {party_moment}. {party_name_cap} has a long memory.', when: { recall: true } },
      ],
      ask: [
        'A gesture would help: {mend_cost} toward a city youth program and a visit from you to the next council session.',
        'We\'d like to sponsor a city event for {mend_cost} and show up in person.',
        'We think {mend_cost} toward the parks fund and a public thank-you would reset things.',
      ],
      stakes: [
        'Slower permits and fewer traffic officers on game days cost more over a season.',
        'We need the city for the stadium lease talks down the road.',
        'Doing nothing means every request we make gets slower.',
      ],
      close: ['Do we make the gesture?', 'Your call.', 'Shall we?'],
    },
    subject: ['Trouble with {party_name}', '{party_name_cap} has gone cold', 'Mending fences with {party_name}'],
    preview: ['{party_name_cap} has gone cold on us…', 'Our permits are suddenly slow…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Make the gesture', 'Mend fences', 'Show up'], noLabel: ['Let it ride', 'Not now', 'Wait it out'],
    yesMsg: ['The gesture is made; the council noticed.', 'We sponsored the event and showed up.'],
    noMsg: ['We let it ride.', 'We\'ll wait it out.'],
    _budgetCost: 'mend_cost', yesEffect: { ownerTrust: 1 }, noEffect: { ownerTrust: -1 },
    autoResolve: 'no', _ttl: 3 },

  // ── r319 §122.217 the recurring game-day sets (each a GM decision under the line, §122.214) ─────────────────────
  // The visiting club asks a favor (a home series' opener): our crew's overtime against rapport with that club.
  { id: 'ag_visitors_favor', _around: 'visitors', from: 'dept:ops', sender: 'Stadium Ops', tag: 'OPERATIONS', avatar: '🏟️', type: 'normal',
    _gmReason: 'relations', _tier: 'optional',   // (around the game is optional: the staff's in Important only)
    parts: {
      open: [
        '{visitor_club_cap} got in late: their flight sat on the runway for three hours.',
        'The traveling secretary for {visitor_club} called. A mechanical held their flight, and they landed after midnight.',
        '{visitor_club_cap} had a rough trip in: a late flight, and the bus to the hotel after one in the morning.',
      ],
      ask: [
        'They\'re asking for the field and the cages late this morning, before our people are normally in.',
        'They\'d like the cages and an hour on the field this morning, earlier than we usually open.',
        'Their ask: the cages open early and the field for a late-morning workout.',
      ],
      stakes: [
        'Our crew and the clubhouse staff on overtime is {favor_cost}. Their front office would remember it the next time we talk trades.',
        'It\'s {favor_cost} in overtime for our people, and the kind of favor their GM doesn\'t forget.',
        'The overtime runs {favor_cost}. Clubs keep track of who helped them out.',
      ],
      close: [
        'Or they make do with the normal schedule.',
        'Or they wait for the usual hours.',
        'Your call.',
      ],
    },
    subject: ['{visitor_club_cap} ask a favor', 'A late flight for {visitor_club}', 'Early access for {visitor_club}?'],
    preview: ['{visitor_club_cap} got in late…', 'The traveling secretary for {visitor_club} called…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Open It Up for Them', 'Help Them Out', 'Pay the Overtime'],
    noLabel: ['The Usual Hours', 'They Can Wait', 'Not This Time'],
    yesMsg: ['The cages are open for them at nine.', 'Done. Their GM called to say thanks.'],
    noMsg: ['They\'ll have the usual hours.', 'The normal schedule for them.'],
    _budgetCost: 'favor_cost', onYes: 'visitor_favor_yes', onNo: 'visitor_favor_no',
    yesEffect: {}, noEffect: {},
    autoResolve: 'no', _ttl: 1 },

  // The scout stays behind for one of their regulars (a road series): a cost, and the trade desk works the player.
  { id: 'ag_scout_stay', _around: 'scoutStay', from: 'dept:scouting', sender: 'Scouting', tag: 'SCOUTING', avatar: '🔭', type: 'normal',
    _gmReason: 'deal',
    parts: {
      open: [
        'While we\'re in town, there\'s one of theirs worth a closer look: {their_player}, their {their_player_role}.',
        '{their_player} is the one I keep writing about on {their_club}: their {their_player_role}.',
        'Being in their park gives us a look at {their_player}, the {their_player_role} for {their_club}.',
      ],
      ask: [
        'I\'d like to stay behind a day after the series: the workouts, the bullpen, how they carry themselves when nobody\'s watching.',
        'Let me stay an extra day and watch the work the cameras don\'t show.',
        'An extra day here would let me see the practice work, not just the games.',
      ],
      stakes: [
        'The extra day is {stay_cost}, and {their_player} goes on the list the trade desk works from.',
        'It costs {stay_cost}. With a full report, the trade desk can work on {their_player} properly.',
        'That\'s {stay_cost} in travel, and a real file on {their_player} if we ever want to deal for them.',
      ],
      close: [
        'Or I fly home with the team.',
        'Or I come home with everyone.',
        'Let me know.',
      ],
    },
    subject: ['A closer look at {their_player}', 'An extra day on {their_player}?', 'Staying behind for {their_player}'],
    preview: ['There\'s one of theirs worth a closer look…', 'An extra day on {their_player}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Stay the Extra Day', 'Get the Full Report', 'Watch Them Up Close'],
    noLabel: ['Come Home With the Team', 'Not Now', 'The Games Are Enough'],
    yesMsg: ['The scout stays through tomorrow; the report follows.', 'An extra day on {their_player}. The trade desk has the file.'],
    noMsg: ['The scout is on the team flight.', 'Home with the team.'],
    _budgetCost: 'stay_cost', onYes: 'scout_stay',
    yesEffect: {}, noEffect: {},
    autoResolve: 'no', _ttl: 1 },

  // An injured player of ours wants to travel (a road trip's start): a lift in the room against a slower rehab.
  { id: 'ag_il_travel', _around: 'ilTravel', from: 'dept:physician', sender: 'Team Physician', tag: 'HEALTH', avatar: '🩺', type: 'normal',
    _gmReason: 'roster',
    parts: {
      open: [
        '{il_player} wants to come on the road trip.',
        '{il_player} asked to travel with the team on this trip.',
        '{il_player} doesn\'t want to sit at home for this trip and asked to come along.',
      ],
      ask: [
        'The room would like having them around, and they\'re going stir-crazy here.',
        'They\'d be in the dugout every night, and the clubhouse likes them there.',
        'Being with the team would do them good, and the team too.',
      ],
      stakes: [
        'The catch is the rehab: away from our training room, it runs about {il_days} days slower.',
        'On the road, without our equipment, the rehab loses about {il_days} days.',
        'Hotel gyms aren\'t our training room. Figure {il_days} more days before they\'re back.',
      ],
      close: [
        'Or they stay home and work.',
        'Or they rehab here, on schedule.',
        'Your call.',
      ],
    },
    subject: ['{il_player} wants to travel', 'Bring {il_player} on the trip?', '{il_player} and the road trip'],
    preview: ['{il_player} wants to come on the road trip…', '{il_player} asked to travel with the team…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Bring Them Along', 'They Travel', 'Let Them Come'],
    noLabel: ['Rehab at Home', 'They Stay and Work', 'Keep the Schedule'],
    yesMsg: ['{il_player} is on the flight.', '{il_player} travels with us.'],
    noMsg: ['{il_player} rehabs at home.', 'Home and on schedule.'],
    onYes: 'il_travel',
    yesEffect: { morale: 2 }, noEffect: {},
    autoResolve: 'no', _ttl: 1 },

  // Standing room for tomorrow's sellout (home): revenue and a louder park, or no crowding.
  { id: 'ag_standing_room', _around: 'standing', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎟️', type: 'normal',
    _gmReason: 'fans',
    parts: {
      open: [
        'Tomorrow against {sro_opp} is sold out.',
        'Every seat is gone for tomorrow\'s game with {sro_opp}.',
        'We sold the last seat for tomorrow against {sro_opp} this morning.',
      ],
      ask: [
        'We could open standing room: about {sro_n} tickets on the concourse rails and the outfield deck.',
        'There\'s room for about {sro_n} standing-room tickets along the rails and the outfield deck.',
        'Standing room would add about {sro_n} tickets, the rails and the outfield deck.',
      ],
      stakes: [
        'That\'s about {sro_amt}, and a louder park. The concourses get crowded, and some regulars will grumble about it.',
        'It brings in about {sro_amt} and more noise; the lines at the stands get longer.',
        'About {sro_amt}, a packed park, and crowded concourses for everyone else.',
      ],
      close: [
        'Or we stay at capacity.',
        'Or we leave it at the seats we have.',
        'Let us know.',
      ],
    },
    subject: ['Standing room for tomorrow?', 'Tomorrow is sold out', 'A sellout: standing room?'],
    preview: ['Tomorrow is sold out…', 'Every seat is gone for tomorrow…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Open Standing Room', 'Sell the Standing Room', 'Pack It In'],
    noLabel: ['Stay at Capacity', 'The Seats We Have', 'Not This Time'],
    yesMsg: ['Standing room goes on sale at ten.', 'Standing-room tickets are on sale.'],
    noMsg: ['We stay at capacity.', 'No standing room tomorrow.'],
    _revenueToken: 'sro_amt',
    yesEffect: { atmo: 2 }, noEffect: {},
    autoResolve: 'no', _ttl: 1 },
];
