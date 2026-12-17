/**
 * data/cards-city.js
 * r299 §122.187 The city (the design: §122.186), written in parts (MessageParts): each comes back without reading alike.
 * The sender is the person in the office ({person}: Memory.personOf), writing for it; the party is the office, and the
 * answer is remembered there (Memory.js). A version may read the office's standing (`when: { standing }`): the tone.
 * City.js finds the situation and its facts ({game_day}, {opp_club}, {city_cost}).
 *
 *   in season   city_first_pitch (the second homestand's first game, r303), city_celebration (the mayor's office); city_police_crowd (the police);
 *               city_late_trains (transit); city_street_closure, city_parking, city_council_seats (the council);
 *               city_chamber_lunch (the Chamber); city_visitors_push (the visitors bureau); city_reading (the schools)
 *               r303 §122.195 angles: city_council_seats `soft` (the schools' seats, mon_soft_community merged in);
 *               city_reading `career` (a career day in March and September, x5 merged in)
 *   the winter  city_budget_hearing (the council); city_holiday_drive (the mayor's office); city_season_planning
 *               (the police); city_chamber_dinner (the Chamber); city_transit_winter (transit)
 */

const WARM = { standing: 'warm' }, COOL = { standing: ['cool', 'sour'] };
// (the mayor's office writes as the office, about the mayor; the others' person writes for the office)
const base = (id, party, avatar, extra) => ({ id, _around: 'city', party, from: `party:${party}`, sender: party === 'city' ? '{party_name_cap}' : '{person}', tag: 'MARKETING', avatar, type: 'normal', body: '{@open} {@ask} {@stakes} {@close}', autoResolve: 'no', _ttl: 3, ...extra });

export const CITY_POOL = [

  base('city_first_pitch', 'city', '🏛️', {
    // r303 §122.195 a later home game (the second homestand's first), never Opening Day: that day's first pitch is the
    // club's own choice (mo_od_first_pitch), and the two met on the same day
    partyAsk: 'request', partyBig: 'no', partyMoment: { yes: 'the mayor\'s first pitch at the ballpark', no: 'the first pitch you turned down' },
    parts: {
      open: [
        'The mayor\'s schedule has opened up for {game_day}, and the office would love to be part of it.',
        'The home season is under way, and the mayor would like to come out to the ballpark.',
        'A request ahead of {game_day}.',
        { text: 'After the year we\'ve had together, the office would be honored to be out at the ballpark.', when: WARM },
        { text: 'Things between the city and the club haven\'t been easy lately. A night at the ballpark could help.', when: COOL },
      ],
      ask: [
        'The mayor would like to throw the ceremonial first pitch at {game_day}.',
        'We\'d like the mayor on the mound for the first pitch, with a short word to the crowd.',
        'The mayor hopes to throw out the first pitch and thank the fans for a good start.',
      ],
      stakes: [
        'It\'s a small moment for the club and a big one for City Hall.',
        'The city notices who makes room for it on days like this.',
        'Saying no would be noticed downtown, and remembered.',
      ],
      close: ['Can we count on it?', 'Will you have us?', 'We hope to hear yes.'],
    },
    subject: ['A first pitch for the mayor', 'The mayor at the ballpark', 'A request from the mayor\'s office'],
    preview: ['The mayor\'s schedule has opened up…', 'A request ahead of {game_day}…'],
    yesLabel: ['Welcome the mayor', 'Yes, the first pitch', 'Make room for it'], noLabel: ['Not this year', 'Keep the ceremony ours', 'Decline'],
    yesMsg: ['The mayor will throw the first pitch.', 'Done; City Hall is thrilled.'], noMsg: ['We declined; City Hall noticed.', 'The ceremony stays ours.'],
    yesEffect: { ownerTrust: 1 }, noEffect: {} }),   // (r394 §122.292 City Hall's moment, not the crowd's)

  base('city_celebration', 'city', '🎆', {
    partyAsk: 'request', partyMoment: { yes: 'the club\'s part in the city celebration', no: 'the celebration the club sat out' },
    parts: {
      open: [
        'The city\'s summer celebration is around the corner.',
        'Planning is underway for the holiday weekend downtown.',
        'The city\'s big summer weekend is close, and we\'re hoping the club joins in.',
        { text: 'The club has been a real partner this year, so this felt like an easy ask.', when: WARM },
        { text: 'We know the city and the club have had some friction, but this weekend is for everyone.', when: COOL },
      ],
      ask: [
        'We\'d like the club in the parade, a float and a few players, and the ballpark\'s lights for the fireworks. The club\'s share would be {city_cost}.',
        'We\'re asking the club to sponsor the fireworks after {game_day}, about {city_cost}, with the city handling the rest.',
        'Would the club host a family festival on the plaza before {game_day}? The setup runs about {city_cost}.',
      ],
      stakes: [
        'It\'s the city\'s biggest weekend, and the whole region shows up.',
        'Everyone in town will be out. It\'s good to be seen with them.',
        'Families remember who was part of the holiday.',
      ],
      close: ['Can the club join us?', 'Will you be part of it?', 'We\'d love a yes.'],
    },
    subject: ['The summer celebration', 'Join the holiday weekend?', 'The city\'s big weekend'],
    preview: ['The city\'s summer celebration…', 'Planning for the holiday weekend…'],
    yesLabel: ['Join in', 'Count us in', 'Be part of it'], noLabel: ['Sit this one out', 'Not this year', 'Pass'],
    yesMsg: ['The club is part of the celebration.', 'We\'re in; the city is thrilled.'], noMsg: ['We sat it out.', 'Not this year.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 2 }, noEffect: { atmo: -1 } }),

  base('city_police_crowd', 'police', '🚓', {
    partyAsk: 'request', partyMoment: { yes: 'the overtime plan for the big crowd', no: 'the crowd plan the club wouldn\'t share' },
    parts: {
      open: [
        'We\'re planning for {game_day}, and we expect a big crowd.',
        'Heads-up on {game_day}: the department expects heavy traffic and a full house.',
        'A planning note about {game_day}.',
        { text: 'The department appreciates how well the club has worked with us, so straight to it: {game_day} needs more officers.', when: WARM },
        { text: 'We haven\'t always seen eye to eye, but {game_day} needs a plan.', when: COOL },
      ],
      ask: [
        'We want extra officers on the streets around the ballpark and asked the club to cover {city_cost} of the overtime.',
        'We\'d put more officers on traffic and the gates, with the club sharing {city_cost} of the cost.',
        'Our plan adds officers for the crowd and the exits. The club\'s share is {city_cost}.',
      ],
      stakes: [
        'Without them, exits back up and the concourse gets rough.',
        'A safe night for fans is a better night for everyone.',
        'If something goes wrong out there, it reflects on all of us.',
      ],
      close: ['Can the club cover its share?', 'Let the department know.', 'Shall we go ahead?'],
    },
    subject: ['{game_day_cap}: the crowd plan', 'Extra officers for {game_day}', 'A big crowd expected'],
    preview: ['We expect a big crowd…', 'Heads-up on {game_day}…'],
    yesLabel: ['Cover our share', 'Add the officers', 'Yes, go ahead'], noLabel: ['Keep the usual plan', 'Not this time', 'Decline'],
    yesMsg: ['The extra officers are scheduled.', 'Our share is covered.'], noMsg: ['The usual plan stands.', 'We declined the overtime.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 1 }, noEffect: { atmo: -1 } }),

  base('city_late_trains', 'transit', '🚆', {
    partyAsk: 'offer', partyMoment: { yes: 'the late trains after night games' },
    parts: {
      open: [
        'An offer for the next night games at the ballpark.',
        'Transit has a proposal for the homestand.',
        'Night games end late, and a lot of fans miss the last train home.',
        { text: 'Our riders loved the service last time, so we\'d like to do it again.', when: WARM },
        { text: 'We\'d like to start fresh with the club, and this seems like the place.', when: COOL },
      ],
      ask: [
        'We\'d run extra late trains after each night game this homestand if the club covers {city_cost} of the cost.',
        'For {city_cost} from the club, we\'ll hold the last trains until the crowd clears after night games.',
        'We can add late service on the lines to the ballpark for the next night games, with the club paying {city_cost}.',
      ],
      stakes: [
        'Fans who know they can get home stay through the ninth, and more come at all.',
        'It\'s real money, but it brings people who would otherwise stay home.',
        'Late service sells tickets to the people who don\'t drive.',
      ],
      close: ['Shall we run them?', 'Your call.', 'Let us know this week.'],
    },
    subject: ['Late trains after night games', 'An offer from transit', 'Getting fans home'],
    preview: ['Late trains after night games…', 'An offer for the homestand…'],
    yesLabel: ['Run the late trains', 'Pay our share', 'Yes'], noLabel: ['Not this homestand', 'Pass', 'Decline'],
    yesMsg: ['The late trains run after every night game this homestand.', 'Done; transit will hold the last trains.'], noMsg: ['No late service this time.', 'We passed.'],
    _budgetCost: 'city_cost', yesEffect: { gate: { price: 0, fill: 0.04, homeGames: 4 } }, noEffect: {} }),

  base('city_street_closure', 'council', '🏘️', {
    partyAsk: 'request', partyMoment: { yes: 'the block party outside the ballpark', no: 'the block party the club passed on' },
    body: '{@open}{@last} {@ask} {@stakes} {@close}', parts: { last: [{ text: " After the trouble at the gates last time, the district wants more security and an earlier end.", when: { againWent: 'bad' } }, { text: " The last block party was the district's favorite night, and they'd love another.", when: { againWent: 'good' } }], 
      open: [
        'The district would love a block party outside the ballpark for the weekend series.',
        'Neighbors have been asking for a street fair on a game weekend.',
        'A request for this weekend\'s series.',
        { text: 'The neighborhood has loved having the club as a partner, and this would show it.', when: WARM },
        { text: 'The neighborhood feels a little shut out by the ballpark lately. This could help.', when: COOL },
      ],
      ask: [
        'We\'d close the street before {game_day} for food trucks and music, with the club covering {city_cost} of the setup.',
        'We want to close the block for a fan street fair on the weekend. The club\'s part would be {city_cost}.',
        'A street party before {game_day}: the city handles permits, the club covers {city_cost} for the stage and the cleanup.',
      ],
      stakes: [
        'The neighbors who live with the traffic would feel part of the game.',
        'It costs a little, and it means a lot to the people who live here.',
        'A good day on the block goes a long way at the council.',
      ],
      close: ['Can the club help?', 'Will you join in?', 'I hope to hear yes.'],
    },
    subject: ['A block party for the weekend series', 'Closing the street for fans', 'A street fair on game day'],
    preview: ['A block party outside the ballpark…', 'A request for this weekend…'],
    yesLabel: ['Throw the party', 'Cover the setup', 'Yes'], noLabel: ['Not this weekend', 'Pass', 'Decline'],
    yesMsg: ['The street closes before the game; the party is on.', 'Done; the block will be full.'], noMsg: ['No street party this time.', 'We passed.'],
    _budgetCost: 'city_cost', _followup: { on: 'yes', delayMin: 2, delayMax: 4, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 2 }, noEffect: {} }),

  base('city_parking', 'council', '🅿️', {
    partyAsk: 'request', partyMoment: { yes: 'the shuttle that cleared the neighborhood streets', no: 'the parking complaints the club let sit' },
    parts: {
      open: [
        'The big crowds lately are a good problem, but the neighbors are fed up with the parking.',
        'My office has had a run of complaints about game-day parking on residential streets.',
        'The neighborhood streets are jammed every home game now.',
        { text: 'The club has always listened to the neighborhood, so I\'m bringing this straight to you.', when: WARM },
        { text: 'I\'m hearing a lot about the ballpark from residents, and none of it is good.', when: COOL },
      ],
      ask: [
        'A shuttle from the downtown garages for the next homestand, about {city_cost}, would take the pressure off.',
        'If the club funds extra parking staff and a shuttle, about {city_cost}, I can hold off on permit-only parking.',
        'I\'m asking the club to cover {city_cost} for a park-and-ride lot and the signs to get people there.',
      ],
      stakes: [
        'If nothing changes, the council will vote on resident-only parking around the park.',
        'Residents vote, and they\'re tired of driveways being blocked.',
        'It\'s a fair ask given how full the park has been.',
      ],
      close: ['Can the club step up?', 'What do you say?', 'I\'d like an answer soon.'],
    },
    subject: ['Game-day parking complaints', 'The neighbors and the parking', 'A shuttle for the homestand?'],
    preview: ['The neighbors are fed up with the parking…', 'A run of complaints…'],
    yesLabel: ['Fund the shuttle', 'Fix the parking', 'Step up'], noLabel: ['Not our problem', 'Let it ride', 'Decline'],
    yesMsg: ['The shuttle runs from the downtown garages this homestand.', 'Done; the streets should clear.'], noMsg: ['We let it ride.', 'We declined.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 1 }, noEffect: { atmo: -1 } }),

  base('city_council_seats', 'council', '🎟️', {
    partyAsk: 'request', partyMoment: { yes: 'the seats for the district\'s families', no: 'the district night the club turned down' },
    parts: {
      open: [
        'A small ask from the district.',
        'We\'re putting together a district night for local families.',
        'The district has a community night coming up, and the ballpark is the dream venue.',
        { text: 'The club has been such a good neighbor that I hope this one is easy.', when: WARM },
        { text: 'I know the club is busy, but the district would really notice this one.', when: COOL },
      ],
      ask: [
        'Could the club donate a block of seats, about {city_cost} worth, for families from the neighborhood?',
        'I\'d love forty seats for district families at an upcoming game, about {city_cost} worth.',
        'Would the club set aside a section, roughly {city_cost} worth, for a district night?',
      ],
      stakes: [
        'For a lot of these families, it would be their first game.',
        'It\'s a small cost for the club and a big night for the neighborhood.',
        'People in the district talk about who shows up for them.',
      ],
      close: ['Can the club help?', 'I hope you can.', 'Let me know.'],
    },
    subject: ['A district night', 'Seats for district families?', 'A small ask from the district'],
    preview: ['A small ask from the district…', 'A district night for local families…'],
    yesLabel: ['Donate the seats', 'Yes, a section', 'Happy to'], noLabel: ['Not this time', 'We can\'t right now', 'Decline'],
    yesMsg: ['The seats are set aside for the district.', 'Done; the families are coming.'], noMsg: ['We couldn\'t this time.', 'We declined.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 1 }, noEffect: {},
    // r303 §122.195 a losing year with soft crowds: the upper deck for school groups (mon_soft_community, merged in).
    // The party is the schools (City.js names it), so it's their person writing.
    _angles: {
      soft: {
        from: 'party:schools', partyMoment: { yes: 'the free seats for students', no: 'the empty seats the schools asked for' },
        parts: {
          open: [
            'The upper deck has been empty lately, about {empty_seats} seats a night.',
            'We\'ve noticed the ballpark has room these days, about {empty_seats} empty seats a game.',
            'It\'s been a hard year at the ballpark, and the seats show it.',
            { text: 'The club has been so good to our students that I hope this one is easy.', when: WARM },
            { text: 'I know the schools and the club haven\'t talked much lately, but this would mean a lot.', when: COOL },
          ],
          ask: [
            'Could the next three home games\' upper-deck seats go to our schools and youth leagues?',
            'Would the club give the upper deck for three home games to school groups and youth teams?',
            'We\'d love three nights of upper-deck seats for students and youth leagues.',
          ],
          stakes: [
            'The club takes less at the gate, but the park gets loud, and those kids are next decade\'s season-ticket holders.',
            'It costs some ticket money. It fills a quiet park with kids who\'ll remember it.',
            'For a lot of these students, it would be their first game.',
          ],
          close: ['Can the club help?', 'I hope you can.', 'Let me know.'],
        },
        subject: ['Free seats for our students?', 'The upper deck, for the schools', 'Three nights for the schools'],
        preview: ['The upper deck has been empty lately…', 'An idea for the empty seats…'],
        yesLabel: ['Fill it with kids', 'Give them the seats', 'Yes'], noLabel: ['Keep selling the seats', 'Not this time', 'Decline'],
        yesMsg: ['Three nights of school groups. The park will be loud.', 'Done; the students are coming.'], noMsg: ['The seats stay on sale.', 'We declined.'],
        _budgetCost: null, yesEffect: { gate: { price: -0.10, fill: 0.20, homeGames: 3 }, atmo: 4, morale: 2 }, noEffect: {},
      },
    } }),

  base('city_chamber_lunch', 'chamber', '💼', {
    partyAsk: 'request', partyMoment: { yes: 'the players at the business luncheon', no: 'the luncheon the club skipped' },
    body: '{@open}{@last} {@ask} {@stakes} {@close}', parts: { last: [{ text: " The last luncheon didn't go well, so the Chamber would like the talks short and prepared this time.", when: { againWent: 'bad' } }, { text: " The last talk turned into a sponsorship, and the members want to hear more.", when: { againWent: 'good' } }], 
      open: [
        'The Chamber\'s monthly luncheon is next week, and the business community would love to hear from the club.',
        'A request from the downtown business community.',
        'Our members keep asking when they\'ll see the ballclub at a luncheon.',
        { text: 'Our members still talk about the club\'s last visit, so we\'re hoping for a repeat.', when: WARM },
        { text: 'Some of our members feel the club keeps its distance. A visit would help.', when: COOL },
      ],
      ask: [
        'Could two players and someone from the front office join us for an hour?',
        'We\'d love a couple of players to speak and sign a few things for members.',
        'Two players and a short talk about the season would make the room\'s year.',
      ],
      stakes: [
        'It\'s an hour on an off morning, and the people in that room buy suites and sponsorships.',
        'The players lose a morning, but the club gains a lot of friends downtown.',
        'Business leaders remember who comes when asked.',
      ],
      close: ['Can you spare them?', 'Will the club join us?', 'We hope to see you.'],
    },
    subject: ['The Chamber luncheon', 'Players at a business luncheon?', 'A request from the Chamber'],
    preview: ['The Chamber\'s monthly luncheon…', 'A request from the downtown business community…'],
    yesLabel: ['Send two players', 'Join the luncheon', 'Yes'], noLabel: ['Not this month', 'The players need rest', 'Decline'],
    yesMsg: ['Two players and the front office will be there.', 'Done; the Chamber is delighted.'], noMsg: ['Not this month.', 'We declined.'],
    _followup: { on: 'yes', delayMin: 7, delayMax: 12, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect: { morale: -1, ownerTrust: 1, atmo: 1 }, noEffect: {} }),

  base('city_visitors_push', 'visitors', '🧳', {
    partyAsk: 'offer', partyMoment: { yes: 'the tourism push for the long homestand' },
    parts: {
      open: [
        'A long homestand is coming, and we\'d like to bring visitors to it.',
        'We have an idea for the upcoming homestand.',
        'Visitors to the region are looking for things to do, and the ballpark is one of the best.',
        { text: 'The last campaign together worked so well that we\'d like another.', when: WARM },
        { text: 'We haven\'t worked together much lately, but this one should pay off for both of us.', when: COOL },
      ],
      ask: [
        'A joint campaign: hotels and visitor packages with game tickets, the club putting in {city_cost}.',
        'We\'d promote the homestand to out-of-town visitors in hotels and at the airport, with the club covering {city_cost}.',
        'For {city_cost} from the club, we\'ll put the homestand in every visitor guide and hotel lobby in the region.',
      ],
      stakes: [
        'Visitors fill seats on weeknights the locals don\'t.',
        'It\'s money up front for crowds over the next two weeks.',
        'A full park helps the whole downtown.',
      ],
      close: ['Shall we run it?', 'Your call.', 'Let us know.'],
    },
    subject: ['A tourism push for the homestand', 'Visitors for the long homestand', 'An idea from the bureau'],
    preview: ['A long homestand is coming…', 'We have an idea for the homestand…'],
    yesLabel: ['Run the campaign', 'Put in our share', 'Yes'], noLabel: ['Not this time', 'Pass', 'Decline'],
    yesMsg: ['The campaign runs through the homestand.', 'Done; the visitor guides are printing.'], noMsg: ['We passed on the campaign.', 'Not this time.'],
    _budgetCost: 'city_cost', yesEffect: { gate: { price: 0, fill: 0.05, homeGames: 6 } }, noEffect: {} }),

  base('city_reading', 'schools', '📚', {
    partyAsk: 'request', partyMoment: { yes: 'the reading program with the players', no: 'the reading program the club passed on' },
    parts: {
      open: [
        'The district\'s spring reading program is looking for a partner.',
        'An idea for the last months of the school year.',
        'Our students read more when someone they look up to asks them to.',
        { text: 'Our students still talk about the club\'s last visit.', when: WARM },
        { text: 'The schools haven\'t heard much from the club lately, so we\'re reaching out.', when: COOL },
      ],
      ask: [
        'A ballpark reading challenge: players visit two schools, and readers who finish earn tickets. About {city_cost} for the club.',
        'We\'d love players to read to classrooms once a month, with {city_cost} for books and ticket prizes.',
        'Would the club sponsor the program, {city_cost} in books and tickets, and send a few players to the kickoff?',
      ],
      stakes: [
        'It\'s a small amount of time and money, and it reaches thousands of kids.',
        'Families notice which teams show up at their schools.',
        'The players lose an off morning or two.',
      ],
      close: ['Can the club join?', 'We hope you can.', 'Let us know.'],
    },
    subject: ['A reading program with the club', 'Players in the classroom?', 'The spring reading challenge'],
    preview: ['The spring reading program…', 'An idea for the school year…'],
    yesLabel: ['Join the program', 'Send the players', 'Yes'], noLabel: ['Not this year', 'Pass', 'Decline'],   // (r357: the school year's spring read like camp)
    yesMsg: ['The players start visiting schools next week.', 'Done; the challenge kicks off soon.'], noMsg: ['Not this spring.', 'We passed.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 1 }, noEffect: {},
    // r303 §122.195 March and September: a career day at a high school (x5, merged in), three players named
    _angles: {
      career: {
        _group: { n: 3 }, partyMoment: { yes: 'the career day', no: 'the career day you skipped' },
        parts: {
          open: [
            'One of our high schools is holding a career day.',
            'A request from the district\'s high schools.',
            'Our seniors are thinking about what comes next, and a career day helps.',
            { text: 'The students still talk about the club\'s last visit.', when: WARM },
            { text: 'The schools haven\'t heard much from the club lately, so we\'re reaching out.', when: COOL },
          ],
          ask: [
            'Could three players come and talk to the students: {group_players}?',
            'We\'d love {group_players} for a morning with the seniors.',
            'Would the club send {group_players} to speak at the school?',
          ],
          stakes: [
            'It\'s strong visibility in the community, and players tend to enjoy it, but it pulls them from a workout.',
            'The players miss a scheduled workout. The students will remember it for years.',
            'It costs the three of them a morning of work, and it means a lot to the school.',
          ],
          close: ['Can the club help?', 'We hope you can.', 'Let us know.'],
        },
        subject: ['Career day at a local school', 'Three players for career day?', 'A morning at the high school'],
        preview: ['A high school wants three players for career day…', 'A request from the high schools…'],
        yesLabel: ['Send the players', 'Yes, all three', 'Happy to'], noLabel: ['Too busy right now', 'Not this time', 'Decline'],
        yesMsg: ['{group_players} are going. They\'ll miss the workout, but they\'re looking forward to it.', 'Done; {group_players} will be at the school.'],
        noMsg: ['Declined. The players who wanted to go are quietly disappointed.', 'Not this time.'],
        _budgetCost: null, yesEffect: { morale: 2, atmo: 3, ovr: -1 }, noEffect: { morale: -2, atmo: -2 },
        // r384 §122.285 the missed workout: on each player's card, not a trainer's note (this message already said it)
        _dip: { what: 'the missed workout', lead: 'Missed a workout', quiet: true },
      },
    } }),

  // ── The winter ─────────────────────────────────────────────────────────────

  base('city_budget_hearing', 'council', '🏛️', {
    partyAsk: 'request', _winterCity: true, _ttl: 4, partyMoment: { yes: 'the testimony at the budget hearing', no: 'the budget hearing the club skipped' },
    body: '{@open}{@last} {@ask} {@stakes} {@close}', parts: { last: [{ text: " Last year's hearing turned on the lease, so this time we'd want the club ready for it.", when: { againWent: 'bad' } }, { text: " The club's testimony helped last year, and the council hasn't forgotten.", when: { againWent: 'good' } }], 
      open: [
        'The council\'s budget hearings are next month.',
        'Budget season at City Hall, and the ballpark district is on the agenda.',
        'A heads-up from the council about the coming budget.',
        { text: 'The club has been a strong voice for the district, and we could use it again.', when: WARM },
        { text: 'Frankly, some on the council wonder whether the club cares about the district\'s budget.', when: COOL },
      ],
      ask: [
        'Would someone from the front office testify for the streets and lighting money around the ballpark?',
        'We\'d like the club to speak at the hearing in support of the district\'s improvements.',
        'A few minutes of testimony from the club would help the neighborhood\'s projects get funded.',
      ],
      stakes: [
        'The streets and transit around the park depend on that money.',
        'Projects with a voice behind them get funded; the rest wait.',
        'It\'s a morning of your time in a long winter.',
      ],
      close: ['Can the club be there?', 'Will you speak?', 'Let me know.'],
    },
    subject: ['The council\'s budget hearings', 'Testify for the district?', 'Budget season at City Hall'],
    preview: ['The council\'s budget hearings are next month…', 'Budget season at City Hall…'],
    yesLabel: ['Testify', 'Be there', 'Speak up'], noLabel: ['Not this year', 'Pass', 'Decline'],
    yesMsg: ['The club will testify at the hearing.', 'Done; the council has us on the list.'], noMsg: ['We passed this year.', 'We declined.'],
    _followup: { on: 'yes', delayMin: 25, delayMax: 35, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect: { ownerTrust: 1 }, noEffect: {} }),

  base('city_holiday_drive', 'city', '🎁', {
    partyAsk: 'request', _winterCity: true, _ttl: 4, partyMoment: { yes: 'the holiday drive at the ballpark', no: 'the holiday drive the club sat out' },
    body: '{@open}{@last} {@ask} {@stakes} {@close}', parts: { last: [{ text: " Last year's drive set a record, and the office hopes to beat it.", when: { againWent: 'good' } }], 
      open: [
        'The city\'s holiday toy drive needs a home this year.',
        'A holiday request from City Hall.',
        'The holiday drive is coming together, and the ballpark would be the perfect place for it.',
        { text: 'Last time the club made the holidays brighter for a lot of families. We hope to do it together again.', when: WARM },
        { text: 'The city would welcome the club back into the holiday drive.', when: COOL },
      ],
      ask: [
        'We\'d like to hold the drop-off at the ballpark one weekend, with the club covering {city_cost} for lights and staff.',
        'Would the club host the holiday drive on the concourse and put in {city_cost} toward gifts?',
        'A winter weekend at the ballpark: toys collected at the gates, the club adding {city_cost}.',
      ],
      stakes: [
        'It\'s the city\'s favorite winter tradition, and people remember who hosted it.',
        'The park is empty in the winter anyway. This fills it with families.',
        'A small cost for a lot of goodwill.',
      ],
      close: ['Will the club host?', 'We hope to hear yes.', 'Can we count on you?'],
    },
    subject: ['The holiday toy drive', 'The ballpark for the holidays?', 'A holiday request from City Hall'],
    preview: ['The city\'s holiday toy drive…', 'A holiday request…'],
    yesLabel: ['Host the drive', 'Yes, at the ballpark', 'Happy to'], noLabel: ['Not this year', 'Pass', 'Decline'],
    yesMsg: ['The ballpark hosts the drive this year.', 'Done; the lights go up next week.'], noMsg: ['Not this year.', 'We declined.'],
    _budgetCost: 'city_cost', _followup: { on: 'yes', delayMin: 15, delayMax: 30 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect: { atmo: 1 }, noEffect: {} }),

  base('city_season_planning', 'police', '🚓', {
    partyAsk: 'request', _winterCity: true, _ttl: 4, partyMoment: { yes: 'the winter planning session', no: 'the planning session the club missed' },
    parts: {
      open: [
        'The department is planning next season\'s game days.',
        'Before spring, we\'d like to sit down about game-day security.',
        'Next season\'s schedule is out, and we\'re building our staffing around it.',
        { text: 'Last season went smoothly, so let\'s keep it that way.', when: WARM },
        { text: 'Last season had some rough edges. We should fix them before spring.', when: COOL },
      ],
      ask: [
        'A planning session with the club\'s operations staff and someone from the front office.',
        'We\'d like a winter meeting on traffic, the gates and the big dates on the schedule.',
        'Can the club join us for an afternoon to plan the high-crowd dates?',
      ],
      stakes: [
        'An afternoon now saves a lot of trouble in July.',
        'The better we plan, the less the club pays in overtime later.',
        'It\'s easier to fix problems in the winter than in the eighth inning.',
      ],
      close: ['Can you make time?', 'Let the department know.', 'Shall we set a date?'],
    },
    subject: ['Planning next season\'s game days', 'A winter planning session', 'Game-day security for next season'],
    preview: ['The department is planning next season…', 'Before spring, a sit-down…'],
    yesLabel: ['Set a date', 'Make time', 'Yes'], noLabel: ['Not now', 'The usual plan is fine', 'Decline'],
    yesMsg: ['The planning session is on the calendar.', 'Done; operations will be there.'], noMsg: ['We\'ll keep the usual plan.', 'Not now.'],
    yesEffect: {}, noEffect: {} }),

  base('city_chamber_dinner', 'chamber', '💼', {
    partyAsk: 'request', _winterCity: true, _ttl: 4, partyMoment: { yes: 'the club\'s table at the annual dinner', no: 'the annual dinner the club skipped' },
    parts: {
      open: [
        'The Chamber\'s annual dinner is the business community\'s big night of the winter.',
        'Our annual dinner is coming up.',
        'Every major employer in the region will be at the Chamber dinner this year.',
        { text: 'The club\'s table was the liveliest in the room last time. We saved a spot.', when: WARM },
        { text: 'Several of our members asked whether the club will finally be there this year.', when: COOL },
      ],
      ask: [
        'A table for the club would be {city_cost}, and we\'d love a short word from the front office.',
        'We\'d like the club to sponsor a table, {city_cost}, and bring a player or two.',
        'Would the club take a table at {city_cost} and help present the community award?',
      ],
      stakes: [
        'The people in that room buy suites, sponsorships and season tickets.',
        'It\'s the best room of the year for the club\'s business side.',
        'Being seen there matters more than the dinner itself.',
      ],
      close: ['Will the club join us?', 'Can we hold the table?', 'We hope to see you.'],
    },
    subject: ['The Chamber\'s annual dinner', 'A table at the annual dinner?', 'The business community\'s big night'],
    preview: ['The Chamber\'s annual dinner…', 'Our annual dinner is coming up…'],
    yesLabel: ['Take the table', 'Be there', 'Yes'], noLabel: ['Not this year', 'Pass', 'Decline'],
    yesMsg: ['The club has a table at the dinner.', 'Done; the Chamber has us down.'], noMsg: ['Not this year.', 'We declined.'],
    _budgetCost: 'city_cost', yesEffect: { ownerTrust: 1 }, noEffect: {} }),

  base('city_transit_winter', 'transit', '🚌', {
    partyAsk: 'request', _winterCity: true, _ttl: 4, partyMoment: { yes: 'the game-day shuttle partnership', no: 'the shuttle partnership the club turned down' },
    parts: {
      open: [
        'Transit is planning next season\'s service.',
        'We\'re setting next year\'s routes and wanted to talk about game days.',
        'An early look at next season from the transit side.',
        { text: 'The partnership has worked well for our riders, and we\'d like to grow it.', when: WARM },
        { text: 'We\'d like to rebuild the game-day partnership before next season.', when: COOL },
      ],
      ask: [
        'A season-long shuttle partnership on game days, with the club putting in {city_cost}.',
        'We\'d add a ballpark express line next season if the club covers {city_cost} of the startup.',
        'For {city_cost} from the club, game tickets would ride free on the lines to the park.',
      ],
      stakes: [
        'Easier trips mean bigger crowds, especially at night.',
        'It\'s an investment in every game next season.',
        'Our board decides the routes next month.',
      ],
      close: ['Can the club commit?', 'Your call.', 'Let us know before the board meets.'],
    },
    subject: ['Next season\'s game-day service', 'A shuttle partnership', 'Transit and next season'],
    preview: ['Transit is planning next season\'s service…', 'Next year\'s routes…'],
    yesLabel: ['Commit to it', 'Fund the partnership', 'Yes'], noLabel: ['Not this year', 'Pass', 'Decline'],
    yesMsg: ['The partnership is set for next season.', 'Done; transit is adding the service.'], noMsg: ['Not this year.', 'We declined.'],
    _budgetCost: 'city_cost', yesEffect: { atmo: 1 }, noEffect: {} }),
];
