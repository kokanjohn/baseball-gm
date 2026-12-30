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
        'You\'ve seen the box scores: {active_hitter_name} is {form_line}.',   // r350 a fifth of each (Hardcore's pace)
      ],
      ask: [
        'I\'m adding some early cage work while it\'s this good, and I want the swing on film so we can find it again when it goes.',
        'This is when to bank a swing, not in a cold spell, so I\'m putting in early work with {active_hitter_name} this week.',
        'I\'m going to use this: a few early sessions this week, and the swing on tape to go back to.',
        'I\'m banking it while it lasts, with some extra early swings and a film study of what\'s going right.',
        'Hot streaks end. Before this one does, I want extra reps and a record of exactly what the hands and hips are doing.',
      ],
      stakes: [
        'What I need from you is the camera: a high-speed rig in the cage for the week runs {misc_cost_xs}.',
        'The one thing I can\'t do on my own is the film. A high-speed camera rental for the week is {misc_cost_xs}.',
        'Our cage camera can\'t show what I want to see. A proper high-speed rig for the week costs {misc_cost_xs}.',
        'For that record I\'d rent a high-speed rig, {misc_cost_xs} for the week; ours is too slow to catch the hands.',
      ],
      close: [
        'Without it, I\'ll do what I can with the camera we have.',
        'If not, we\'ll get by with ours.',
        'Either way the work happens; the rig makes it stick.',
        'Your call. The cage work goes ahead regardless.',
        'If it\'s a no, the early work still happens, just without the good film.',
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
        'Hitters aren\'t squaring up {active_pitcher_name} right now: {form_line}.',   // r325 §122.225 more versions (Hardcore's pace)
        'Whatever {active_pitcher_name} changed, it\'s working. {form_line_cap}.',
      ],
      ask: [
        'I\'m going through the video this week to pin down what\'s different: the grip, the slot, all of it.',
        'This week I\'m breaking it down pitch by pitch, so we know what to protect.',
        'I want a record of this stretch while it\'s fresh: the release, the tempo, the pitch mix.',
        'I\'m writing down exactly what\'s working this week, so we can get back to it when it slips.',
        'A run like this is the best time to learn, so I\'m mapping it now: pitch shapes, release point, sequencing.',
      ],
      stakes: [
        'Video only goes so far. A motion-capture session at the lab across town would measure all of it, for {misc_cost_xs}.',
        'What would make it exact is an hour at the biomechanics lab, {misc_cost_xs}, between starts.',
        'The lab can capture the delivery to the inch. It\'s {misc_cost_xs} for a session between outings.',
        'For {misc_cost_xs}, a biomechanics session would put real numbers on the delivery, between starts.',
        'Our cameras miss the fine detail. A motion-capture hour across town is {misc_cost_xs}.',
      ],
      close: [
        'Without it, the video will have to do.',
        'If not, I\'ll work from the tape.',
        'Your money, your call; the study happens either way.',
        'Either way, I\'ll have notes on it by the weekend.',
        'If the budget says no, the tape works.',
      ],
    },
    subject: ['{active_pitcher_name} is dealing', 'A hot run: {active_pitcher_name}', 'What\'s working for {active_pitcher_name}', 'Studying {active_pitcher_name}\'s run', 'Bottling {active_pitcher_name}\'s form'],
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
    _was: 'crowdPromo',   // r408 §122.306 the last one, and the crowds after it (LastTime.lastCrowdPromo)
    parts: {
      // (the last time: what LastTime.lastCrowdPromo found — the promotion or not, and the crowds after it)
      last: [
        { when: { againWas: 'yes_up' }, text: ' The last promotion kept the crowds up after it ended.' },
        { when: { againWas: 'yes_up' }, text: ' Last time we ran one, the crowds stayed up afterward.' },
        { when: { againWas: 'yes_same' }, text: ' Last time we ran one, the crowds went back to where they were once it ended.' },
        { when: { againWas: 'yes_down' }, text: ' The last promotion filled the park while it ran, but the crowds dropped off after.' },
        { when: { againWas: 'no_up' }, text: ' Last time we held prices, the crowds picked up on their own.' },
        { when: { againWas: 'no_same' }, text: ' Last time we held prices, the crowds stayed about where they were.' },
        { when: { againWas: 'no_down' }, text: ' Last time we held prices, the crowds slipped further.' },
      ],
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
        'Let us know and we\'ll start in a few days.',
      ],
    },
    subject: ['Soft crowds lately', 'Filling the seats', 'A promotion for the homestand', 'The gate is down'],
    preview: ['{crowd_avg} a game over the last {crowd_games}…', 'Crowds have been soft…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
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
  { id: 'ag_media_win', _style:{yes:'outgoing', no:'quiet'}, _around: 'media', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: { last: [{ text: " Last time a line from the rounds got away from us, so we'd keep the answers short.", when: { againWent: 'bad' } }], 
      open: [
        'Everyone wants a piece of {game_line}.',
        'The phones have been going since {game_line}.',
        'After {game_line}, we\'ve had requests all morning.',
        '{game_line_cap} has the city talking.',
        // r333 §122.234 more ways in (two sends read alike on the audit)
        'Our inbox filled up overnight after {game_line}.',
        'Since {game_line}, every outlet in town has called us.',
      ],
      ask: [
        'The morning shows want the manager on air, and two radio stations want time with the clubhouse.',
        'We could send the manager and a couple of players to the morning shows and do a radio hit at noon.',
        'TV wants the manager live tomorrow morning, and the papers want an hour in the clubhouse.',
        'We\'d like to say yes to the TV and radio requests: the manager, plus two players before batting practice.',
        'A drive-time radio show wants two players in studio, and a TV crew wants a few minutes with the manager.',
        'The papers are asking for a sit-down with the manager, and a station wants a player for its sports segment.',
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
        'Fans remember who showed up after a big night. The players would lose some rest.',
        'Saying yes keeps us in the news this week. It costs the clubhouse a quiet morning.',
        { text: 'It\'s good for the club\'s name around the league. It\'s also an early call on a road day, and the manager would rather the players rest.', when: { angle: 'road' } },
        { text: 'A road market hearing about us is worth something. The car comes at six, though.', when: { angle: 'road' } },
        { text: 'It builds the club\'s name in another market. It costs a player sleep before a road game.', when: { angle: 'road' } },
      ],
      close: [
        'Do we say yes?',
        'Your call.',
        'Should we book it?',
        'Do we take the requests?',
        'Yes or no from you?', {"text": "You're good in front of them. Shall we?", "when": {"gmStyle": "outgoing"}}, {"text": "The writers count on you for these. Book it?", "when": {"gmStyle": "outgoing"}}, {"text": "We know you'd rather let the team talk. Your call.", "when": {"gmStyle": "quiet"}}, {"text": "You usually leave these to the players. Same again?", "when": {"gmStyle": "quiet"}}],
    },
    subject: ['Media requests after last night', 'Everyone wants a word', 'TV and radio calling', 'After the big win'],
    preview: ['The requests started after {game_line}…', 'TV wants the manager…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Book them', 'Say yes to all of it', 'Do the rounds'],
    noLabel: ['Keep the focus on the next game', 'Statement only', 'Turn them down'],
    yesMsg: ['The manager was on every morning show.', 'The rounds are booked: TV, radio and the papers.'],
    noMsg: ['A short statement went out instead.', 'The clubhouse stayed quiet.'],
    yesEffect: { atmo: 2, morale: -1 }, _followup: { on: 'yes', chance: 0.15, delayMin: 0.5, delayMax: 1.5, backfire: true }, noEffect: { atmo: -1 },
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
  { id: 'ag_media_loss', _style:{yes:'outgoing', no:'quiet'}, _around: 'media', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    parts: {
      open: [
        'The coverage of {game_line} is rough.',
        'The talk shows haven\'t let go of {game_line}.',
        'After {game_line}, the questions are coming fast.',
        '{game_line_cap} is the story this morning, and not in a good way.',
      ],
      ask: [
        'We\'d like the manager to take questions before the next game, open to everyone.',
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
        'Shall we set it up?', {"text": "You've always faced them after the bad ones. Again?", "when": {"gmStyle": "outgoing"}}, {"text": "You usually stand up there yourself. This time too?", "when": {"gmStyle": "outgoing"}}, {"text": "You usually keep these short. A statement again?", "when": {"gmStyle": "quiet"}}, {"text": "We know you'd rather not. A statement would do.", "when": {"gmStyle": "quiet"}}],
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
        'They want to underwrite a family night at an upcoming home game: {favor_amt} from them, and the club gets the credit too.',
        'They\'re offering {favor_amt} to sponsor a kids\' clinic on the field before a weekend game.',
      ],
      stakes: [
        'It\'s their money and our ballpark. The only cost is a few hours of staff time.',
        'There\'s no catch that we can find; they like how the partnership has gone.',
        'We\'d have to fit it around our home games, but the work is light.',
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
      feel: ["The comps and the staff come to about {misc_cost_xs}.", "All in, about {misc_cost_xs} in comp tickets and staff."],
      open: [
        '{party_name_cap} reached out to say thank you, and they want to show it.',
        'A nice note from {party_name} today.',
        'We\'ve built real goodwill with {party_name}, and they\'d like to give some back.',
        'Good news from {party_name}: they want to do something for the club.',   // r325 §122.225 more versions (Hardcore's pace)
        '{party_name_cap} called our office with an offer, and it\'s a generous one.',
        { text: '{party_name_cap} hasn\'t forgotten {party_moment}.', when: { recall: true } },
        { text: 'After {party_moment}, {party_name} wants to return the favor.', when: { recall: true } },
      ],
      ask: [
        'Their idea is a block of seats for a weeknight game, with their members in team shirts and a pregame salute.',
        'They\'d send volunteers to help at our next youth clinic, then bring their members to a game.',
        'They\'d like to bring a few hundred of their families to a weekday game and fill the upper deck, with volunteers working the concourse.',
        'They want to organize a thank-you night: their people in the stands, a banner on the concourse, and a check presentation on the field.',
        'They\'re offering volunteers for our next community event and a group outing to a home game.',
      ],
      stakes: [
        'It costs us a few comp tickets and some staff time. The crowd and the goodwill are worth more.',
        'It\'s a light lift for us, and the players notice a full upper deck.',
        'Nothing to lose except an hour of planning.',
        'A few comps and a staffer for the evening, against a louder ballpark and a happy partner.',
        'Small effort from us; it\'s their night to show up for the club.',
      ],
      close: ['Shall we set it up?', 'Your call.', 'Can we say yes?', 'Shall we tell them yes?'],
    },
    subject: ['A thank-you from {party_name}', '{party_name_cap} wants to give back', 'Goodwill, returned', 'An offer from {party_name}', '{party_name_cap} wants to show up'],
    preview: ['{party_name_cap} reached out to say thank you…', 'A nice note from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@feel} {@close}',
    yesLabel: ['Set it up', 'Say yes', 'Welcome them'], noLabel: ['Not right now', 'Thank them, but no', 'Pass'],
    yesMsg: ['The night is set, and the upper deck will be full.', 'Done. They were delighted.'],
    noMsg: ['We thanked them; maybe another time.', 'Not right now; they understood.'],
    yesEffect: { atmo: 2 }, noEffect: {}, _budgetCost: 'misc_cost_xs',   // (r394 §122.292 the comps and staff)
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
        'They\'ll waive the event permit fees for our next few home games, worth about {favor_amt}.',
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
    _revenueToken: 'favor_amt', yesEffect: {}, noEffect: {},   /* (r394 §122.292 the fans never see a permit) */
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

  { id: 'mem_cold_media', _style:{yes:'outgoing', no:'quiet'}, _around: 'memory', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'urgent',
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
      close: ['Will you do it?', 'Your call.', 'Shall we set it up?', {"text": "Honestly, they expect a yes from you.", "when": {"gmStyle": "outgoing"}}, {"text": "You've said yes to them before. Again?", "when": {"gmStyle": "outgoing"}}, {"text": "They half expect you to pass.", "when": {"gmStyle": "quiet"}}, {"text": "They know you rarely do these. An exception?", "when": {"gmStyle": "quiet"}}],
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
    yesEffect: {}, noEffect: {},   // r396 §122.294 the money, a louder park and grumbling regulars: it evens out
    autoResolve: 'no', _ttl: 1 },

  // ── r322 §122.221 Hardcore's new sets, shared by Normal and Hardcore (AroundSets.js; each a GM decision, §122.214) ──

  // A promotion night, pitched 10–20 days ahead (the Ticket Office): paid now, that night's crowd up.
  { id: 'ag_promo_night', _around: 'promo', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎁', type: 'normal',
    _gmReason: 'fans', _tier: 'optional',
    parts: { last: [{ text: " After the giveaways ran short last time, we'd count them when they arrive.", when: { againWent: 'bad' } }, { text: " The last promotion night sold out.", when: { againWent: 'good' } }], 
      open: [
        'We\'re planning ahead for {promo_game}, {promo_days} days out.',
        '{promo_game_cap} is {promo_days} days away, and it\'s open on the promotions calendar.',
        'Looking at the calendar: {promo_game}, {promo_days} days from now, has nothing on it yet.',
        'We have a date we\'d like to build up: {promo_game}, in {promo_days} days.',
      ],
      ask: [
        'Our pitch is {promo_what}.',
        'We\'d like to make it a promotion night: {promo_what}.',
        'The idea is {promo_what}.',
        'What we have in mind is {promo_what}.',
      ],
      stakes: [
        'It costs {promo_cost}, paid now so the order is in on time, and nights like this usually bring about {promo_more} more people through the gates.',
        'The order is {promo_cost} up front. We\'d expect roughly {promo_more} more fans that night.',
        'It\'s {promo_cost} now, and we\'d count on about {promo_more} more in the seats for it.',
      ],
      close: [
        'Shall we book it?',
        'Do we go ahead?',
        'Or we leave the date as it is.',
      ],
    },
    subject: ['A promotion night?', 'Planning {promo_game}', 'Something for {promo_game}', 'A night to build up'],
    preview: ['We\'re planning ahead for {promo_game}…', 'A promotion for {promo_game}…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Book the Night', 'Place the Order', 'Make It a Night'],
    noLabel: ['Leave the Date', 'Not This Time', 'Keep It Simple'],
    yesMsg: ['It\'s booked. The order is in.', 'Done. We\'ll start promoting it this week.'],
    noMsg: ['The date stays as it is.', 'No promotion that night.'],
    _budgetCost: 'promo_cost', onYes: 'promo_night',
    _followup: { on: 'yes', delayMin: 21, delayMax: 24, learn: 0.5 },   /* r407 §122.305 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 1 }, noEffect: {},
    autoResolve: 'no', _ttl: 2 },

  // The night's order, a few days before: more stock, or what's ordered. If the player on the bobblehead has left the
  // club (the `gone` angle): swap the giveaway, or run it anyway.
  { id: 'ag_promo_order', _around: 'promoStep', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎁', type: 'normal',
    _gmReason: 'fans', _tier: 'optional',
    parts: {
      open: [
        '{promo_game_cap} is {promo_days} days off, and it\'s selling.',
        'Advance sales for {promo_game} are ahead of a normal night.',
        'The promotion for {promo_game} is getting noticed. Sales are up.',
      ],
      ask: [
        'We could add to the order so the giveaway reaches about {order_more} more people.',
        'If we order more now, about {order_more} more fans get one, and the line forms earlier.',
        'A bigger order would cover about {order_more} more fans, and it\'s the line out the gate people talk about.',
      ],
      stakes: [
        'The extra order is {order_cost}. A few more would come for it.',
        'It\'s {order_cost} more, and a little more of a crowd.',
        'That\'s another {order_cost}, for a slightly bigger night.',
      ],
      close: [
        'Or we keep the order as it is.',
        'Or what we ordered is enough.',
        'Your call.',
      ],
    },
    subject: ['The order for {promo_game}', 'More for {promo_game}?', '{promo_game_cap}: the order'],
    preview: ['Advance sales for {promo_game}…', '{promo_game_cap} is selling…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Order More', 'Add to the Order', 'Make It Bigger'],
    noLabel: ['Keep the Order', 'It\'s Enough', 'As It Is'],
    yesMsg: ['The bigger order is in.', 'More are on the way.'],
    noMsg: ['The order stays as it is.', 'What we ordered will do.'],
    _budgetCost: 'order_cost', onYes: 'promo_more',
    yesEffect: {}, noEffect: {},
    autoResolve: 'no', _ttl: 1,
    _angles: {
      gone: {
        parts: {
          open: [
            'We have a problem with {promo_game}: the bobbleheads are of {promo_player}, who isn\'t with the club anymore.',
            '{promo_player} is gone, and {promo_player}\'s bobbleheads are sitting in our warehouse for {promo_game}.',
            'The giveaway for {promo_game} is a {promo_player} bobblehead, and {promo_player} plays somewhere else now.',
          ],
          ask: [
            'We could swap in a different giveaway, youth gloves, with a rush order.',
            'A rush order of something else, youth gloves, would cover it in time.',
            'We can still switch: youth gloves, rushed, instead.',
          ],
          stakes: [
            'The rush is {order_cost}. If we run the bobbleheads anyway, some fans will love the oddity, but most of the extra crowd won\'t come.',
            'It\'s {order_cost} to switch. Running a former player\'s bobblehead would draw about half the crowd we planned on, and some jokes.',
            'Switching costs {order_cost}. Keeping it means a smaller night and a story the papers will enjoy more than we do.',
          ],
          close: [
            'Or we run it as planned.',
            'Your call.',
            'Or the bobbleheads go out anyway.',
          ],
        },
        subject: ['The {promo_player} bobbleheads', 'A giveaway problem', 'Bobbleheads of a former player'],
        preview: ['We have a problem with {promo_game}…', '{promo_player} is gone, and the bobbleheads…'],
        yesLabel: ['Swap the Giveaway', 'Rush the Gloves', 'Switch It'],
        noLabel: ['Run It Anyway', 'Keep the Bobbleheads', 'Go Ahead as Planned'],
        yesMsg: ['Youth gloves it is; the rush order is in.', 'Switched. The gloves arrive in three days.'],
        noMsg: ['The bobbleheads go out as planned.', 'We\'ll run it and take the jokes.'],
        onYes: 'promo_swap', onNo: 'promo_run_anyway',
        yesEffect: {}, noEffect: { atmo: -1 },
      },
    } },

  // What's left after the night: sold in the team store (money), or given to the remembered charity (its memory).
  { id: 'ag_promo_left', _around: 'promoStep', from: 'dept:ticket_office', sender: 'Ticket Office', tag: 'MARKETING', avatar: '🎁', type: 'normal',
    _gmReason: 'money', _tier: 'optional',
    partyW: { yes: 0, no: 1, ignored: 0 }, partyMoment: { no: 'the giveaways we sent them' },
    parts: {
      open: [
        'The promotion for {promo_game} went well, and we have {left_what} left over.',
        '{promo_game_cap} is done, and there are boxes of {left_what} still in the storeroom.',
        'We came out of {promo_game} with {left_what} to spare.',
      ],
      ask: [
        'The team store can sell them, about {left_amt} all told.',
        'We could sell them in the team store for about {left_amt}.',
        'They\'d bring about {left_amt} in the team store.',
      ],
      stakes: [
        'Or we give them to {party_name}, who would put them to good use, and remember it.',
        '{party_name_cap} would take them for the kids they work with. That kind of thing gets remembered.',
        'The other option is {party_name}: they\'d hand them out, and they wouldn\'t forget it.',
      ],
      close: [
        'Which way?',
        'Your call.',
        'Let us know.',
      ],
    },
    subject: ['Leftover {left_what}', 'What\'s left from {promo_game}', 'The extra {left_what}'],
    preview: ['The promotion went well, and there are {left_what} left…', 'Boxes of {left_what} in the storeroom…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Sell Them', 'Team Store', 'Put Them on Sale'],
    noLabel: ['Give Them to {party_name_cap}', 'Donate Them', 'Send Them Over'],
    yesMsg: ['They\'re on the shelves in the team store.', 'On sale in the team store.'],
    noMsg: ['They\'re on their way to {party_name}.', '{party_name_cap} sent a thank-you already.'],
    _revenueToken: 'left_amt',
    yesEffect: {}, noEffect: { atmo: 1 },
    autoResolve: 'yes', _ttl: 2 },

  // The local press in a road city (PR): a player of ours (a hometown player first), or the GM.
  { id: 'ag_road_media', _around: 'roadMedia', from: 'dept:media_relations', sender: 'PR Dept.', tag: 'MARKETING', avatar: '🎙️', type: 'normal',
    _gmReason: 'press', _tier: 'optional',
    parts: { last: [{ text: " The last road interview made it back home the wrong way, so we'll go over it first.", when: { againWent: 'bad' } }], 
      open: [
        '{media_outlet_cap} called ahead of the series with {media_opp}.',
        'We heard from {media_outlet_local} this morning, before the series.',
        '{media_outlet_cap} wants a piece on us while we\'re in {media_city}.',
      ],
      ask: [
        'They\'d like {media_player} for twenty minutes before the game.',
        'They want {media_player}: a sit-down in the visiting clubhouse before the game.',
        'Their ask is {media_player}, for a short interview before first pitch.',
      ],
      stakes: [
        'It plays well back home and around the league, but it cuts into {media_player}\'s quiet time on a game day.',
        'Good coverage for the club, and a chore for {media_player}, who\'d rather be left alone before a game.',
        'It\'s good for how the club looks. {media_player} won\'t love giving up the time.',
      ],
      close: [
        'Or we pass this time.',
        'Shall we set it up?',
        'Your call.',
      ],
    },
    subject: ['{media_outlet_cap} wants {media_player}', 'An interview in {media_city}', 'The press in {media_city}'],
    preview: ['{media_outlet_cap} called ahead of the series…', 'An interview request in {media_city}…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Set It Up', 'Make {media_player} Available', 'Do the Interview'],
    noLabel: ['Pass', 'Not This Trip', 'Decline'],
    yesMsg: ['It\'s set for three o\'clock.', 'Set up for before the game.'],
    noMsg: ['We passed, politely.', 'Not this time; they understood.'],
    yesEffect: { atmo: 2, morale: -1 }, _followup: { on: 'yes', chance: 0.15, delayMin: 0.3, delayMax: 1, backfire: true }, noEffect: {},
    autoResolve: 'no', _ttl: 1,
    _angles: {
      home: {
        parts: {
          open: [
            '{media_player} grew up near {media_city}, and {media_outlet_local} knows it.',
            '{media_outlet_cap} wants the hometown story: {media_player}, back in {media_city}.',
            'It\'s a homecoming for {media_player} this series, and {media_outlet_local} called.',
          ],
          ask: [
            'They\'d like {media_player} for a feature: the old neighborhood, the high school, the family in the stands.',
            'They want a sit-down with {media_player} about growing up here.',
            'Their ask is a long interview with {media_player}, with a camera crew at the old high school field.',
          ],
          stakes: [
            'It takes a morning, and {media_player} would enjoy it. It plays well back home too.',
            '{media_player} is all for it, and it\'s the kind of story that gets the club noticed.',
            'A morning\'s work, a happy player, and good press.',
          ],
          close: ['Shall we set it up?', 'Your call.', 'Or we keep the morning free.'],
        },
        subject: ['{media_player}\'s homecoming', '{media_player}, back in {media_city}', 'A hometown story'],
        preview: ['{media_player} grew up near {media_city}…', 'It\'s a homecoming for {media_player}…'],
        yesEffect: { atmo: 2, morale: 1 }, noEffect: {},
      },
      gm: {
        parts: {
          open: [
            '{media_outlet_cap} wants you, not a player, while we\'re in {media_city}.',
            'An ask for you: {media_outlet_local} would like the GM before the series with {media_opp}.',
            '{media_outlet_cap} called about the series, and they asked for you by title.',
          ],
          ask: [
            'Fifteen minutes on the club, the season and what comes next.',
            'A short interview about where the club is going.',
            'They want your read on the season, live, about fifteen minutes.',
          ],
          stakes: [
            'Owners like seeing their GM out front. You\'d be on the record about this season, though.',
            'It\'s a chance to set the story about the club, and a chance to be quoted on a bad day.',
            'Good for how ownership sees the front office, as long as it goes well.',
          ],
          close: ['Shall we book it?', 'Your call.', 'Or we pass.'],
        },
        subject: ['{media_outlet_cap} wants the GM', 'An interview for you in {media_city}', 'The GM on the air?'],
        preview: ['{media_outlet_cap} wants you, not a player…', 'An ask for you…'],
        yesLabel: ['Do the Interview', 'Book It', 'I\'ll Talk to Them'],
        noLabel: ['Pass', 'Not This Time', 'Decline'],
        yesMsg: ['You\'re on at four.', 'Booked.'],
        yesEffect: { ownerTrust: 1, atmo: 1 }, noEffect: {},
      },
    } },

  // A charity visit (Community Relations): at home for a remembered charity or the youth league, on the off day when
  // there is one; on the road, the city's children's hospital (rd8, merged in: the `road` angle).
  { id: 'ag_charity_visit', _around: 'charity', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🤝', type: 'good',
    _gmReason: 'fans', _tier: 'optional',
    partyAsk: 'request', partyMoment: { yes: 'the players\' visit' },
    parts: { last: [{ text: " After the photo from the last visit, we'd talk with the players beforehand this time.", when: { againWent: 'bad' } }, { text: " Our last visit went over so well that they asked for us again.", when: { againWent: 'good' } }], 
      open: [
        '{party_name_cap} asked whether a few of our players could visit.',
        'A request from {party_name}: a visit from some of our players.',
        '{party_name_cap} wrote to us about a visit from the club.',
        { text: '{party_name_cap} still talks about {party_moment}, and they\'ve asked again.', when: { recall: true, standing: 'warm' } },
      ],
      ask: [
        'Three or four players for a couple of hours: the kids, some photos, a few signed balls.',
        'A short visit on a free morning, with a few players and something signed to leave behind.',
        'A few players for a morning, with caps and signed balls for the kids.',
      ],
      stakes: [
        'The vans and the gifts run {charity_cost}, and the players give up a free morning.',
        'It\'s {charity_cost} for the vans and the signed things, and a morning of the players\' time.',
        'About {charity_cost} all in, plus a few players\' free morning.',
      ],
      close: [
        'Shall we ask for volunteers?',
        'Can we say yes?',
        'Or we send our regrets.',
      ],
    },
    subject: ['A visit for {party_name}', '{party_name_cap} asks for a visit', 'A morning with {party_name}'],
    preview: ['{party_name_cap} asked whether a few players could visit…', 'A request from {party_name}…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Send a Few Players', 'Ask for Volunteers', 'Say Yes'],
    noLabel: ['Send Our Regrets', 'Not This Time', 'Pass'],
    yesMsg: ['Four players signed up, and the visit is set.', 'Volunteers already; the hospital has the list.'],   // (r338 §122.239 no pictures promised)
    noMsg: ['We sent our regrets.', 'Not this time.'],
    _budgetCost: 'charity_cost',
    _followup: { on: 'yes', delayMin: 1, delayMax: 3, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 2, morale: 1 }, noEffect: { atmo: -1 },
    autoResolve: 'no', _ttl: 2,
    _angles: {
      youth: {
        parts: {
          open: [
            '{party_name_cap} asked for a few of our players at a clinic.',
            'A request from {party_name}: a clinic on their fields, with some of our players.',
            '{party_name_cap} would love a few players at their fields for a clinic.',
            '{party_name_cap} wrote to ask whether some of our players could run a clinic for their kids.',
          ],
          ask: [
            'An hour of teaching, catch with the kids, and autographs after.',
            'A short clinic: grounders, swings, and photos at the end.',
            'Two hours with the kids on a free morning, and some signed balls left behind.',
            'Grounders and a few swings with the kids, then a stack of signed balls to leave with them.',
          ],
          stakes: [
            'The vans and the equipment run {charity_cost}, and the players give up a free morning.',
            'It\'s {charity_cost} for the vans and the gear, and a few players\' morning.',
            'About {charity_cost}, plus a free morning.',
          ],
          close: ['Shall we ask for volunteers?', 'Can we say yes?', 'Or we pass this time.'],
        },
        subject: ['A clinic with {party_name}', '{party_name_cap} asks for a clinic', 'Kids, a field and our players'],
        preview: ['{party_name_cap} asked for a few of our players at a clinic…', 'A clinic on their fields…'],
      },
      road: {
        _budgetCost: null,
        parts: {
          open: [
            'The children\'s hospital in {road_city} asked whether a few of our players could visit before {game_day}\'s game.',
            'A request from {road_city}: the pediatric ward hopes some of our players can come by before {game_day}\'s game.',
            'We\'re in {road_city} for the series, and their children\'s hospital called about a morning visit.',
            'A nurse at the hospital in {road_city} wrote to us. The kids there follow the league, and they\'d love a visit from a few players.',
          ],
          ask: [
            'It isn\'t our city, and nobody would blame us for saying no, but a club that shows up on the road gets noticed around the league.',
            'Nobody expects it of a visiting club, which is exactly why it gets noticed.',
            'Most visiting teams don\'t do these. The ones that do are remembered for it.',
            'It isn\'t our fan base, but word of a visit like this travels, back home too.',
          ],
          stakes: [
            'It\'s an early morning before a night game.',
            'The players would be up early before a night game.',
            'It costs the players some sleep on a game day.',
            'The only cost is a short night for whoever goes.',
          ],
          close: ['Shall we send a few players?', 'Should we ask for volunteers?', 'Do we go?', 'Your call.'],
        },
        subject: ['A hospital visit in {road_city}', 'Kids in {road_city} asked for us', 'A morning visit on the road', 'The pediatric ward in {road_city}'],
        preview: ['The children\'s hospital in {road_city} asked whether a few players could visit…', 'A request from {road_city}\'s pediatric ward…', 'A morning visit while we\'re in {road_city}…'],
        yesLabel: ['Send a Few Players', 'Ask for Volunteers', 'We\'ll Go'],
        noLabel: ['Not This Trip', 'Pass', 'Not This Time'],
        noMsg: ['We passed this time.', 'Not this trip.'],
        yesEffect: { atmo: 2, morale: -1 }, noEffect: {},
        partyAsk: null, partyMoment: null,
      },
    } },

  // Sponsor hospitality (Partnerships): a player at a suite meet-and-greet; on the road, the GM and a player at a
  // client dinner. The sponsor pays for the appearance and remembers the answer.
  { id: 'ag_sponsor_host', _around: 'sponsorHost', from: 'dept:partnerships', sender: 'Partnerships', tag: 'MARKETING', avatar: '🤝', type: 'normal',
    _gmReason: 'money', _tier: 'optional',
    partyAsk: 'request', partyMoment: { yes: 'the suite visit' },
    parts: {
      open: [
        '{party_name_cap} has clients in their suite for {host_game}.',
        '{party_name_cap} is hosting clients at {host_game} and called us.',
        'A request from {party_name}: they have a suite full of clients for {host_game}.',
        { text: 'After {party_moment}, {party_name} asked again: clients in the suite for {host_game}.', when: { recall: true, standing: 'warm' } },
      ],
      ask: [
        'They\'d like {host_player} to stop by after the game: handshakes, photos, ten minutes.',
        'They want {host_player} in the suite after the game for photos and a few signatures.',
        'Their ask is {host_player}, after the game, for a meet-and-greet with the clients.',
      ],
      stakes: [
        'They\'d pay {host_amt} for it, and it keeps them close for the renewal. {host_player} would rather go home.',
        'It\'s {host_amt} from them, and goodwill at renewal time. A late night for {host_player}, though.',
        '{host_amt} and a happy sponsor, against a long night for {host_player}.',
      ],
      close: [
        'Shall we tell them yes?',
        'Your call.',
        'Or we tell them it doesn\'t work this time.',
      ],
    },
    subject: ['{party_name_cap}\'s suite', 'A suite visit for {party_name}', '{host_player} and {party_name}'],
    preview: ['{party_name_cap} has clients in their suite…', 'A request from {party_name}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Send {host_player} Up', 'Tell Them Yes', 'Set It Up'],
    noLabel: ['Not This Time', 'Decline', 'It Doesn\'t Work'],
    yesMsg: ['{host_player} will stop by after the game.', 'Set. They were thrilled.'],
    noMsg: ['We told them it doesn\'t work this time.', 'Declined, politely.'],
    _revenueToken: 'host_amt',
    yesEffect: { morale: -1 }, noEffect: {},
    autoResolve: 'no', _ttl: 1,
    _angles: {
      road: {
        partyMoment: { yes: 'the client dinner on the road' },
        parts: {
          open: [
            '{party_name_cap} has clients in {road_city} and wants to host a dinner while we\'re in town.',
            'A request from {party_name}: they\'re hosting regional clients in {road_city} during the series.',
            '{party_name_cap} has a client dinner in {road_city} on our off night there.',
          ],
          ask: [
            'They\'d like you and {host_player} at the table.',
            'They want the GM and {host_player} for the evening.',
            'Their ask is you and {host_player}, for dinner and an hour of baseball talk.',
          ],
          stakes: [
            'They\'d pay {host_amt} for it, and it keeps them close for the renewal. {host_player} would rather have the night off.',
            'It\'s {host_amt} and goodwill at renewal time. A long evening for {host_player}.',
            '{host_amt} and a happy sponsor, against a road night {host_player} would rather keep.',
          ],
          close: ['Shall we tell them yes?', 'Your call.', 'Or we pass this time.'],
        },
        subject: ['Dinner with {party_name} in {road_city}', '{party_name_cap}\'s clients in {road_city}', 'A client dinner on the road'],
        preview: ['{party_name_cap} has clients in {road_city}…', 'A client dinner in {road_city}…'],
        yesLabel: ['We\'ll Be There', 'Tell Them Yes', 'Book the Dinner'],
        yesMsg: ['Dinner at seven. {host_player} is coming.', 'Booked.'],
      },
    } },

  // ── r327 §122.227 road days' own sets (AroundSets.js; the user's choice; shared by Normal and Hardcore) ──

  // Getaway day (Travel): the series ends today and the next game is tomorrow somewhere else.
  // r357 §122.258 the club goes by bus and flies only a long leg (GameDay legOut): versions for each, and one for both.
  // No "tonight's game": the getaway game can be in the afternoon.
  { id: 'ag_getaway', _around: 'getaway', from: 'dept:travel', sender: 'Travel Coordinator', tag: 'OPERATIONS', avatar: '🚌', type: 'normal',
    _gmReason: 'money', _tier: 'optional',
    parts: {
      open: [
        { text: 'Getaway day: the bus {getaway_leg} leaves after the game.', when: { legOut: 'bus' } },
        { text: 'Bags are packed. The buses {getaway_leg} go straight from the park after the last out.', when: { legOut: 'bus' } },
        { text: 'Getaway day: we fly {getaway_leg} after the game.', when: { legOut: 'flight' } },
        { text: 'Bags are packed. The charter {getaway_leg} leaves straight from the park after the last out.', when: { legOut: 'flight' } },
        { text: 'Last game of the series today, and we head {getaway_leg} right after it.', when: { legOut: ['bus', 'flight', null] } },
        { text: 'We\'re on the move after today\'s game: the trip {getaway_leg} starts about an hour after the last out.', when: { legOut: ['bus', 'flight', null] } },
      ],
      ask: [
        { text: 'We could hold the group here tonight and drive in the morning instead.', when: { legOut: 'bus' } },
        { text: 'There\'s another option: one more night in the hotel and the bus after breakfast.', when: { legOut: 'bus' } },
        { text: 'We could hold the group here tonight and fly in the morning instead.', when: { legOut: 'flight' } },
        { text: 'There\'s another option: one more night in the hotel and a morning flight.', when: { legOut: 'flight' } },
        { text: 'Or the players sleep here tonight and we leave after breakfast.', when: { legOut: ['bus', 'flight', null] } },
      ],
      stakes: [
        { text: 'That\'s {getaway_cost} for the rooms and the change to the bus, and the players arrive rested for {getaway_next}.', when: { legOut: 'bus' } },
        { text: 'That\'s {getaway_cost} for the rooms and the change to the charter, and the players arrive rested for {getaway_next}.', when: { legOut: 'flight' } },
        { text: 'The extra night runs {getaway_cost}. They\'d get a full night\'s sleep before {getaway_next}.', when: { legOut: ['bus', 'flight', null] } },
        { text: 'It costs {getaway_cost}, and it means a real night\'s sleep ahead of {getaway_next}.', when: { legOut: ['bus', 'flight', null] } },
      ],
      close: [
        'Otherwise we go as booked.',
        'Or we stick with the plan.',
        'Your call; the usual is to go tonight.',
      ],
    },
    subject: [{ text: 'Getaway day', when: { legOut: ['bus', 'flight', null] } }, { text: 'The trip {getaway_leg}', when: { legOut: ['bus', 'flight', null] } }, { text: 'Tonight or in the morning?', when: { legOut: ['bus', 'flight', null] } },
      { text: 'Tonight\'s bus {getaway_leg}', when: { legOut: 'bus' } }, { text: 'Tonight\'s flight {getaway_leg}', when: { legOut: 'flight' } }],
    preview: [{ text: 'Getaway day: the bus {getaway_leg} leaves after the game…', when: { legOut: 'bus' } },
      { text: 'Getaway day: we fly {getaway_leg} after the game…', when: { legOut: 'flight' } }, { text: 'We head {getaway_leg} after the game…', when: { legOut: ['bus', 'flight', null] } }],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: [{ text: 'One More Night', when: { legOut: ['bus', 'flight', null] } }, { text: 'Hold Them Here', when: { legOut: ['bus', 'flight', null] } }, { text: 'Leave in the Morning', when: { legOut: 'bus' } }, { text: 'Fly in the Morning', when: { legOut: 'flight' } }],
    noLabel: [{ text: 'As Booked', when: { legOut: ['bus', 'flight', null] } }, { text: 'Go Tonight', when: { legOut: ['bus', 'flight', null] } }, { text: 'Fly Tonight', when: { legOut: 'flight' } }],
    yesMsg: ['Rooms extended. We leave in the morning.', 'Done: one more night here.'],
    noMsg: ['We go tonight, as booked.', 'On our way after the game.'],
    _budgetCost: 'getaway_cost',
    yesEffect: { morale: 1 }, noEffect: {},
    autoResolve: 'no', _ttl: 1,
    _angles: {
      day: {
        parts: {   // (an angle's parts replace the message's: all four, the stakes its own)
          open: [
            { text: 'Getaway day: the bus {getaway_leg} leaves after the game.', when: { legOut: 'bus' } },
            { text: 'Bags are packed. The buses {getaway_leg} go straight from the park after the last out.', when: { legOut: 'bus' } },
            { text: 'Getaway day: we fly {getaway_leg} after the game.', when: { legOut: 'flight' } },
            { text: 'Bags are packed. The charter {getaway_leg} leaves straight from the park after the last out.', when: { legOut: 'flight' } },
            { text: 'Last game of the series today, and we head {getaway_leg} right after it.', when: { legOut: ['bus', 'flight', null] } },
            { text: 'We\'re on the move after today\'s game: the trip {getaway_leg} starts about an hour after the last out.', when: { legOut: ['bus', 'flight', null] } },
          ],
          ask: [
            { text: 'We could hold the group here tonight and drive in the morning instead.', when: { legOut: 'bus' } },
            { text: 'There\'s another option: one more night in the hotel and the bus after breakfast.', when: { legOut: 'bus' } },
            { text: 'We could hold the group here tonight and fly in the morning instead.', when: { legOut: 'flight' } },
            { text: 'There\'s another option: one more night in the hotel and a morning flight.', when: { legOut: 'flight' } },
            { text: 'Or the players sleep here tonight and we leave after breakfast.', when: { legOut: ['bus', 'flight', null] } },
          ],
          stakes: [
            { text: 'That\'s {getaway_cost} for the rooms and the change to the bus. {getaway_next_cap} is a day game, so leaving tonight means pulling in around two and playing that afternoon.', when: { legOut: 'bus' } },
            { text: 'That\'s {getaway_cost} for the rooms and the change to the charter. {getaway_next_cap} is a day game, so flying tonight means landing around two and playing that afternoon.', when: { legOut: 'flight' } },
            { text: 'The extra night runs {getaway_cost}. With {getaway_next} in the afternoon, traveling overnight costs them most of a night\'s sleep.', when: { legOut: ['bus', 'flight', null] } },
            { text: 'It costs {getaway_cost}. Going tonight gets us in the middle of the night, and {getaway_next} starts early.', when: { legOut: ['bus', 'flight', null] } },
          ],
          close: [
            'Otherwise we go as booked.',
            'Or we stick with the plan.',
            'Your call; the usual is to go tonight.',
          ],
        },
        subject: ['Getaway day, then a day game', 'A late night into a day game', 'Go tonight, play tomorrow afternoon?'],
        yesEffect: { morale: 1 }, noEffect: { morale: -1 },
      },
    } },

  // The family road trip (Travel): once a season, the players ask to bring their families on a long trip.
  { id: 'ag_family_trip', _around: 'familyTrip', from: 'dept:travel', sender: 'Travel Coordinator', tag: 'OPERATIONS', avatar: '✈️', type: 'good',
    _gmReason: 'money', _tier: 'optional',
    parts: { last: [{ text: " The last family trip got hectic, so we'd keep the schedule tighter this time.", when: { againWent: 'bad' } }, { text: " The last family trip brought the room together.", when: { againWent: 'good' } }], 
      open: [
        'The players have a request for the next road trip, the {trip_games}-game swing through {trip_cities} that starts with {trip_when}.',
        'A request from the clubhouse about the long trip coming up: {trip_games} games, {trip_cities}, starting with {trip_when}.',
        'The player reps came to us about the trip that opens with {trip_when}: {trip_games} games through {trip_cities}.',
      ],
      ask: [
        'They\'d like the families along for it: spouses, partners and kids on the team buses, rooms at the team hotels.',
        'They want a family trip: the families ride with us and stay at the team hotels for the swing.',
        'Their ask is a family trip, with spouses and kids on the road with us and in the hotels the whole way.',
      ],
      stakes: [
        'Done properly, with the extra seats, rooms and someone to look after the kids during games, it\'s about {family_cost}. Clubs that do it once a season say the clubhouse remembers it.',
        'The extra seats, the rooms and a family host on each stop come to about {family_cost}. It\'s the kind of thing players remember about a club.',
        'All in, it\'s about {family_cost}. It\'s a once-a-season thing for the clubs that do it, and players talk about it for years.',
      ],
      close: [
        'Shall we make it happen?',
        'Can we tell them yes?',
        'Or we tell them it doesn\'t fit this year.',
      ],
    },
    subject: ['A family trip?', 'Families on the next trip', 'A request from the player reps', 'The family road trip'],
    preview: ['The players have a request for the next road trip…', 'A family trip for the swing through {trip_cities}…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Make It Happen', 'Bring the Families', 'Book the Family Trip'],
    noLabel: ['Not This Year', 'Doesn\'t Fit', 'Pass'],
    yesMsg: ['Booked. The families fly with us.', 'Done. The clubhouse is thrilled.'],
    noMsg: ['We told the reps it doesn\'t fit this year.', 'Not this year; they took it well enough.'],
    _budgetCost: 'family_cost',
    _followup: { on: 'yes', delayMin: 5, delayMax: 12, learn: 0.5 },   /* r402 §122.300 luck both ways (cards-backfire.js) */
    yesEffect: { morale: 2 }, noEffect: { morale: -1 },
    autoResolve: 'no', _ttl: 3 },

  // The players' guests in a road city (Travel): more requests than the visitors' allotment.
  { id: 'ag_road_tickets', _around: 'roadTickets', from: 'dept:travel', sender: 'Travel Coordinator', tag: 'OPERATIONS', avatar: '🎟️', type: 'normal',
    _gmReason: 'money', _tier: 'optional',
    parts: {
      open: [
        'Ticket requests for {road_city} are piling up: {tickets_asks} for {tickets_game} alone.',
        'The players want {tickets_asks} seats for friends and family at {tickets_game} in {road_city}.',
        'We\'ve had {tickets_asks} guest requests for the weekend in {road_city}, most of them for {tickets_game}.',
      ],
      ask: [
        'The visitors\' allotment covers about half of that. We can buy the rest from the home club.',
        'Our allotment won\'t stretch that far, but the home club will sell us a block behind our dugout.',
        'That\'s well past what visitors get. The home club has seats it would sell us.',
      ],
      stakes: [
        'It\'s {tickets_cost}, and it means a lot to the players whose people are coming.',
        'The extra block is {tickets_cost}. Players notice when their families get in.',
        'That\'s {tickets_cost}. Holding to the allotment means telling some families no.',
      ],
      close: [
        'Shall we buy the block?',
        'Or we hold to the allotment.',
        'Your call.',
      ],
    },
    subject: ['Tickets in {road_city}', 'Guest requests for {road_city}', 'More guests than seats', 'Family seats for the weekend'],
    preview: ['Ticket requests for {road_city} are piling up…', 'The players want {tickets_asks} seats in {road_city}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Buy the Block', 'Get the Seats', 'Cover the Guests'],
    noLabel: ['Hold to the Allotment', 'Allotment Only', 'Not This Time'],
    yesMsg: ['The block is ours, behind the dugout.', 'Seats bought. Everyone\'s people get in.'],
    noMsg: ['We\'re holding to the allotment.', 'Allotment only; first come, first served.'],
    _budgetCost: 'tickets_cost',
    yesEffect: { morale: 1 }, noEffect: { morale: -1 },
    autoResolve: 'no', _ttl: 1 },

  // The home club asks a favor (Community Relations): the reverse of the visitors' favor at our park.
  { id: 'ag_hosts_favor', _around: 'hosts', from: 'dept:community', sender: 'Community Relations', tag: 'MARKETING', avatar: '🤝', type: 'normal',
    _gmReason: 'relations', _tier: 'optional',
    parts: {
      open: [
        '{host_club_cap} called ahead of the series with a request.',
        'A request from {host_club}\'s front office for this series.',
        'Our hosts in {road_city} have asked us for something.',
      ],
      ask: [
        'It\'s their community night, and they\'d like two of our players on the field before the game with their kids\' league.',
        'They\'re honoring their youth league before the game and want a couple of our players out there too.',
        'Their community night is this series, and they\'ve asked for two of our players to join the pregame.',
      ],
      stakes: [
        'It costs us nothing but a little of two players\' afternoon, and it\'s remembered when we call them about a deal.',
        'A little of two players\' time, and goodwill with a club we may want to trade with.',
        'Easy to do, and clubs remember who helped, the next time we\'re on the phone with them.',
      ],
      close: [
        'Shall we say yes?',
        'Your call.',
        'Or we tell them it doesn\'t work this trip.',
      ],
    },
    subject: ['A request from {host_club}', 'Our hosts in {road_city}', '{host_club_cap} asks a favor'],
    preview: ['{host_club_cap} called ahead of the series…', 'A request from our hosts in {road_city}…'],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Say Yes', 'Send Two Players', 'Happy To'],
    noLabel: ['Not This Trip', 'Decline', 'Pass'],
    yesMsg: ['Two volunteers already. They were grateful.', 'Done. Their front office sent thanks.'],
    noMsg: ['We told them it doesn\'t work this trip.', 'Declined, politely.'],
    onYes: 'hosts_favor_yes', onNo: 'hosts_favor_no',
    yesEffect: { morale: -1 }, noEffect: {},
    autoResolve: 'no', _ttl: 1,
    _angles: {
      auction: {
        parts: {   // (all four: an angle's parts replace the message's)
          open: [
            '{host_club_cap} called ahead of the series with a request.',
            'A request from {host_club}\'s front office for this series.',
            'Our hosts in {road_city} have asked us for something.',
          ],
          ask: [
            'Their foundation\'s auction is this weekend, and they\'d like a dozen signed items from our players.',
            'They\'re running a charity auction and asked for signed bats and jerseys from our club.',
            'Their foundation wants a few signed jerseys and bats from our players for its auction.',
          ],
          stakes: [
            'It\'s an hour of signing in the clubhouse, and it\'s remembered when we call them about a deal.',
            'Some of the players\' time with a marker, and goodwill with a club we may want to trade with.',
            'Easy enough, and clubs remember who helped, the next time we\'re on the phone with them.',
          ],
          close: [
            'Shall we say yes?',
            'Your call.',
            'Or we tell them it doesn\'t work this trip.',
          ],
        },
        subject: ['Signed items for {host_club}', 'An auction ask from {road_city}', '{host_club_cap}\'s charity auction'],
      },
      schools: {
        parts: {   // (all four: an angle's parts replace the message's)
          open: [
            '{host_club_cap} called ahead of the series with a request.',
            'A request from {host_club}\'s front office for this series.',
            'Our hosts in {road_city} have asked us for something.',
          ],
          ask: [
            'Their high school all-stars play a showcase on {host_club}\'s field the day of game two, and they\'d like two of ours to throw out first pitches and sign.',
            'The city\'s high school championship is at their ballpark during the series, and they asked for two of our players at the trophy presentation.',
            'They\'re hosting the local high school final at their park this series, and want two of ours to hand out the medals.',
          ],
          stakes: [
            'An hour at their park on a game day, and it\'s remembered when we call them about a deal.',
            'An hour of two players\' day, and goodwill with a club we may want to trade with.',
            'One hour, and clubs remember who helped, the next time we\'re on the phone with them.',
          ],
          close: [
            'Shall we say yes?',
            'Your call.',
            'Or we tell them it doesn\'t work this trip.',
          ],
        },
        subject: ['High schoolers at {host_club}\'s park', 'A showcase in {road_city}', '{host_club_cap}\'s high school final'],
      },
    } },
  // ── r328 §122.228 each department in the other half of the schedule ──

  // The groundskeeper while we're on the road: the empty park, rented (the field's next home game plays soft).
  { id: 'ag_gk_rental', _around: 'gkAway', from: 'dept:grounds', sender: 'Head Groundskeeper', tag: 'OPERATIONS', avatar: '🌱', type: 'normal',
    _gmReason: 'ballpark', _tier: 'optional',
    parts: {
      open: [
        "With the club away, {gk_who} asked to hold a day of its tournament at our park.",
        "{gk_who_cap} is looking for a big-league park for a day of games while you're on the road.",
        "The park sits empty while you're away, and {gk_who} would like a day of it.",
      ],
      ask: [
        "They'd pay {gk_rent} for the day, and they'd be out well before we're home.",
        'The offer is {gk_rent} for one day.',
        "They're offering {gk_rent}, one day, cleanup on them.",
      ],
      stakes: [
        "Two games a day in spikes tears up the dirt. We'll rebuild what we can, and the rest shows in {gk_home}: a soft infield.",
        "Their games will dig up the base paths. We can redo most of it before we're back, but expect soft dirt for {gk_home}.",
        "The catch: tournament games leave the infield torn, and it won't be fully back for {gk_home}.",
      ],
      close: [
        'Or the field stays ours.',
        'Your call.',
        { text: "Your call; I'll make it work either way.", when: { tone: 'warm' } },
        { text: 'Or we keep it.', when: { tone: 'cool' } },
      ],
    },
    subject: ['A tournament on our field?', '{gk_who_cap} wants the park', 'A day of their games at our park'],
    preview: ['{gk_who_cap} wants a day at our park…', "A tournament, while you're on the road…"],
    body: '{@open} {@ask} {@stakes} {@close}',
    yesLabel: ['Host the Tournament', 'Take Their Money', 'Let Them Play'],
    noLabel: ['Turn Them Down', 'Not on Our Infield', 'Tell Them No'],
    yesMsg: ["They're booked. We'll rebuild the dirt before you're back.", "Done. A day of their games, then the crew goes to work on the infield."],
    noMsg: ['I told them no. The infield gets a quiet week.', 'They\'ll look elsewhere; our dirt stays untouched.'],
    _revenueToken: 'gk_rent', onYes: 'rent_park',
    yesEffect: {}, noEffect: {},
    autoResolve: 'no', _ttl: 2 },

  // The groundskeeper while we're on the road: a new logo behind the plate for the homestand.
  { id: 'ag_gk_logo', _around: 'gkAway', from: 'dept:grounds', sender: 'Head Groundskeeper', tag: 'OPERATIONS', avatar: '🌱', type: 'normal',
    _gmReason: 'ballpark', _tier: 'optional',
    parts: { last: [{ text: " After the last logo smeared, we'd seal this one.", when: { againWent: 'bad' } }, { text: " The last logo was all over the broadcasts.", when: { againWent: 'good' } }], 
      open: [
        "While you're away, the crew has the field to themselves.",
        'With the club on the road, we have a few quiet days on the field.',
        "We've got the field to ourselves until {gk_home}.",
      ],
      ask: [
        "We'd like to paint a new club logo behind home plate for the homestand, the kind the cameras pick up on every pitch.",
        "I'd like to put a fresh logo in the grass behind the plate before the homestand; the TV shots and the fans love it.",
        'The idea: a new logo painted behind home plate, ready for {gk_home}.',
      ],
      stakes: [
        "Paint and the crew's hours come to {gk_cost}.",
        'It runs {gk_cost}, paint and overtime.',
        "That's {gk_cost} for the paint and the extra hours.",
      ],
      close: [
        'Or we leave the grass as it is.',
        'Your call.',
        { text: "The crew would enjoy this one, for what it's worth.", when: { tone: 'warm' } },
        { text: 'Yes or no.', when: { tone: 'cool' } },
      ],
    },
    subject: ['A new logo behind the plate?', 'Paint for the homestand', 'Something new on the field'],
    preview: ["While you're away, the crew has the field…", 'A new logo behind home plate…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Paint It', 'Go Ahead', 'Do It'],
    noLabel: ['Leave the Grass', 'Not Now', 'Skip It'],
    yesMsg: ["The logo goes in before you're home.", "Paint ordered. It'll be ready for the homestand."],
    noMsg: ['The grass stays as it is.', 'No paint this time.'],
    _budgetCost: 'gk_cost',
    _followup: { on: 'yes', delayMin: 2, delayMax: 6, learn: 0.5 },   /* r402 §122.300 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 2 }, noEffect: {},
    autoResolve: 'no', _ttl: 2 },

  // The Travel Coordinator during a homestand: the next road trip (the radio crew on our charter; the `gear` angle: the
  // equipment truck can't make the jump in time).
  { id: 'ag_tc_trip', _around: 'tcHome', from: 'dept:travel', sender: 'Travel Coordinator', tag: 'OPERATIONS', avatar: '✈️', type: 'normal',
    _gmReason: 'money', _tier: 'optional',
    parts: { last: [{ text: " After the story from the last flight made the air, we'd set ground rules about the plane.", when: { againWent: 'bad' } }, { text: " The last time they flew with us, the broadcasts were the best of the year.", when: { againWent: 'good' } }], 
      open: [
        'Our radio crew asked whether they can fly with us on the trip to {tc_city} that starts {tc_when}.',
        'The broadcasters would like seats on our charter to {tc_city} for {tc_when}.',
        'A request for the next trip: the radio crew wants to travel with the team to {tc_city}.',
      ],
      ask: [
        "There's room only on a bigger plane for that leg, which runs {tc_cost} more.",
        "We'd need the larger charter for that leg: {tc_cost} more.",
        'It means upsizing the plane to {tc_city}, {tc_cost} over what we pay now.',
      ],
      stakes: [
        'Time around the players shows on the air, and the fans listening at home notice. Otherwise they fly commercial, as always.',
        'They get better stories riding with the club, and the broadcast is better for it. Or they keep flying commercial.',
        'A better broadcast for the fans at home, against the money. Commercial is what they do now.',
      ],
      close: ['Your call.', 'Shall I upsize the plane?', "Let me know and I'll tell them."],
    },
    subject: ['The radio crew on our charter?', 'Seats for the broadcasters', 'The next trip: a request from the booth'],
    preview: ['Our radio crew asked to fly with us…', 'The broadcasters would like seats on our charter…'],
    body: '{@open}{@last} {@ask} {@stakes} {@close}',
    yesLabel: ['Bring Them Along', 'Upsize the Plane', 'Seats for the Booth'],
    noLabel: ['Commercial, as Usual', 'Not This Trip', 'Save the Money'],
    yesMsg: ["They're on the manifest. The booth is thrilled.", 'Bigger plane booked; the radio crew flies with us.'],
    noMsg: ["They'll fly commercial, as usual.", 'Commercial for the booth this time.'],
    _budgetCost: 'tc_cost',
    _followup: { on: 'yes', delayMin: 3, delayMax: 8, learn: 0.5 },   /* r402 §122.300 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 1 }, noEffect: {},
    autoResolve: 'no', _ttl: 2,
    _angles: {
      // r357 §122.258 the trip's first leg by bus (most are: the club flies only the long ones): a second coach for the booth
      bus: {
        avatar: '🚌',
        parts: {
          open: [
            'Our radio crew asked whether they can ride with us on the trip to {tc_city} that starts {tc_when}.',
            'The broadcasters would like seats on the team bus to {tc_city} for {tc_when}.',
            'A request for the next trip: the radio crew wants to travel with the team to {tc_city}.',
          ],
          ask: [
            "The bus is full, so it means a second coach for the booth and their equipment: {tc_cost}.",
            "We'd need a second coach for them and their gear, {tc_cost}.",
            'It takes another coach to {tc_city}, {tc_cost} over what we pay now.',
          ],
          stakes: [
            'Time around the players shows on the air, and the fans listening at home notice. Otherwise they drive themselves, as always.',
            'They get better stories riding with the club, and the broadcast is better for it. Or they keep driving themselves.',
            'A better broadcast for the fans at home, against the money. They drive themselves now.',
          ],
          close: ['Your call.', 'Shall I book the second coach?', "Let me know and I'll tell them."],
        },
        subject: ['The radio crew on the team bus?', 'Seats for the broadcasters', 'The next trip: a request from the booth'],
        preview: ['Our radio crew asked to ride with us…', 'The broadcasters would like seats on the team bus…'],
        yesLabel: ['Bring Them Along', 'Book the Second Coach', 'Seats for the Booth'],
        noLabel: ['They Drive, as Usual', 'Not This Trip', 'Save the Money'],
        yesMsg: ["They're on the list. The booth is thrilled.", 'Second coach booked; the radio crew rides with us.'],
        noMsg: ["They'll drive, as usual.", 'The booth drives this time.'],
      },
      gear: {
        parts: {   // (all four: an angle's parts replace the message's)
          open: [
            "The jump to {tc_city} for {tc_when} is a long one, and the equipment truck can't make that drive in time.",
            "Our equipment can't reach {tc_city} by truck before the {tc_when} game: it's too far, too fast.",
            "The truck won't get our equipment to {tc_city} in time for {tc_when}.",
          ],
          ask: [
            'A cargo flight would have everything in the clubhouse when we land, for {tc_cost}.',
            'Shipping it all by air gets it there in time: {tc_cost}.',
            'For {tc_cost} it goes by air with everything the clubhouse staff packs.',
          ],
          stakes: [
            'Or the players pack light: one bag each, and the extra bats, gloves and the video gear wait for the next stop.',
            "Otherwise it's carry-on only for the series, and the players will grumble about what they left behind.",
            'Packing light saves the money, but the players go a series without half their gear.',
          ],
          close: ['Your call.', 'Shall I book the flight?', 'Let me know today.'],
        },
        subject: ['Getting our equipment to {tc_city}', 'The equipment for the next trip', 'A tight jump to {tc_city}'],
        preview: ["The equipment truck can't make it to {tc_city} in time…", 'Our equipment and the trip to {tc_city}…'],
        yesLabel: ['Book the Cargo Flight', 'Fly the Equipment', 'Ship It by Air'],
        noLabel: ['Pack Light', 'One Bag Each', 'Save the Money'],
        yesMsg: ["Booked. It'll be in the clubhouse when we land.", "The equipment flies; it'll be waiting."],
        noMsg: ["One bag each. I've told the clubhouse staff.", 'Packing light for the series.'],
        yesEffect: {}, noEffect: { morale: -1 },
      },
    } },
];
