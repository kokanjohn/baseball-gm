/**
 * data/cards-winter.js
 * r218 §122.97 The winter, a day at a time (message plan, release 5): from the day after our last game to the eve of
 * spring, a quiet day (fewer than two decisions due that day) gets one of these, at midday (WinterStory).
 *
 *   _winter: 'out'     while the postseason goes on without us
 *            'winter'  once the postseason is over (the summary, the offseason)
 *            'any'     either
 *   _winterMax         how many times a winter it may come (default once)
 *   _needsChampion     the World Series is over, and we didn't win it (a parade has its own message)
 *
 * Each is an ordinary pool card otherwise (tokens, money, actions, relationships).
 */

export const WINTER_POOL = [

  // ── while the postseason goes on without us ──
  {id:'wt_exit', _gmReason:'roster',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["I finished the exit meetings today. {pl_player_name} asked straight out for a bigger role next year.", "Exit meetings are done. {pl_player_name} asked me directly for a bigger role next year.", "The last exit meeting was {pl_player_name}'s, and they asked for a bigger role next season."], "ask": ["I'd like to tell them we'll look at it honestly this winter — it keeps them working, and it's true.", "I want to say we'll look at it honestly this winter; it's true, and it keeps them working.", "My instinct is to promise an honest look this winter, which is true and keeps them working."], "stakes": ["Or I tell them where they stand right now, which is harder to hear and cleaner in the spring.", "Or I tell them where they stand now: harder to hear, cleaner come spring.", "The other way is the truth about where they stand today, which is hard now and cleaner later."], "close": ["Your call.", {"text": "I'd value your read.", "when": {"tone": "warm"}}, {"text": "Either way, I'll handle it.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What should I tell them?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{pl_player_name}'s exit meeting", "{pl_player_name} wants a bigger role", "After the exit meetings"],
   preview:["{pl_player_name} asked for a bigger role next year…", "Exit meetings are done…"],
   yesMsg:["Told them. They left the room lighter.", "Told them; they left lighter."],
   noMsg:["Told them. They didn't like it, but they heard it.", "Told them. They didn't like it, and they heard it."],_winter:'out',autoResolve:'no',type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   yesLabel:"Tell Them We'll Look",noLabel:'Tell Them Where They Stand',
   yesEffect:{morale:1},noEffect:{},
   _relYes:{pl_nm:2},_relNo:{pl_nm:-1,mgr_nm:1}},

  // r304 §122.196 one message for the postseason without us (wtn_series, the series notice, merged in): it opens with
  // the real series result, and asks about the scouts
  {id:'wt_scouts_october',from:'dept:scouting',_winter:'out',_needsSeries:true,autoResolve:'no',type:'normal',tag:'SCOUTING',sender:'Scouting',avatar:'🔭',
   parts: {
     open: [
       '{series_line}',
       '{series_line} We had the game on in the office.',
       '{series_line} Another series we watched from home.',
     ],
     ask: [
       'We\'d like to keep two scouts on the road through the rest of the postseason, {misc_cost_xs} in travel.',
       'We want two scouts at the rest of these games, about {misc_cost_xs} in travel.',
       'Two scouts could follow the rest of October for {misc_cost_xs}.',
     ],
     stakes: [
       'Half the players in this winter\'s free-agent class are still playing, and October is where you see who they really are. Or we bring everyone home and work from video.',
       'Most of the clubs still playing have players in this winter\'s class. We\'d come back with a read on the market before it opens.',
       'We\'re watching every game on video either way; in person, you see how they handle it.',
     ],
     close: ['Do we keep them out?', 'Your call.', 'Shall we?'],
   },
   subject:["Scouts at the rest of the postseason?", 'The postseason, without us', 'October scouting'],
   preview:["{series_line}", "We'd like to keep two scouts on the road through October…"],
   body:'{@open} {@ask} {@stakes} {@close}',
   yesLabel:['Keep Them Out','Send them','Keep watching'],noLabel:['Bring Them Home','Video is enough','Not this year'],
   yesEffect:{},noEffect:{},
   yesMsg:["Two scouts stay out. Their read on the market will follow.", 'The scouts stay on the road.'],noMsg:["Everyone's home. Video it is.", 'Home for the winter. Video it is.'],
   onYes:'fd_fa_look',_budgetCost:'misc_cost_xs'},
  {id:'wt_winterball', _gmReason:'roster',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:hittingCoach",
   parts:{"open": ["A winter league club wants {active_hitter_name} ({active_hitter_pos}) for six weeks.", "{active_hitter_name} ({active_hitter_pos}) has an offer from a winter league club: six weeks.", "A winter league team has asked for {active_hitter_name} ({active_hitter_pos}) for six weeks."], "ask": ["Everyday at-bats against good pitching is the best development there is this time of year.", "At-bats every day against good pitching: nothing develops a hitter better this time of year.", "Daily at-bats against real pitching is the best work they could get this winter."], "stakes": ["It's also more baseball on a body that just played a full season, and they come to spring a little more tired.", "It's also more baseball after a full season, and they'd come to spring a bit more tired.", "But it's more wear after a full season, and spring would find them more tired."], "close": ["Your call.", {"text": "I'd love for them to go, but it's your call.", "when": {"tone": "warm"}}, {"text": "Either way, I'll keep in touch.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Winter ball for {active_hitter_name}", "Six weeks of winter ball?", "{active_hitter_name} and winter ball"],
   preview:["A winter league club wants {active_hitter_name} for six weeks…", "Winter ball for {active_hitter_name}…"],
   yesMsg:["They're going. I'll keep in touch with their manager down there.", "Going. I'll stay in touch with their manager."],
   noMsg:["Resting. Fresh legs for spring.", "Resting this winter; fresh for spring."],_winter:'out',autoResolve:'no',type:'normal',tag:'TRAINING',sender:'{hitting_coach_name} (Hitting Coach)',avatar:'🎯',
   yesLabel:'Let Them Go',noLabel:'Rest This Winter',
   yesEffect:{morale:-1},noEffect:{morale:1},
   onYes:'offday_session',_trainGain:2},

  {id:'wt_renewals',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ticket_office",
   parts:{"open": ["Season-ticket renewals open next week, and we need a price.", "We need a price: season-ticket renewals open next week.", "Renewals for season tickets go out next week, and we need your price."], "ask": ["Raising it brings in {event_rev_sm} more before spring, and most renewals will come through anyway.", "A raise means {event_rev_sm} more before spring, and most will renew regardless.", "A price increase is {event_rev_sm} before spring; most renewals come through either way."], "stakes": ["Some won't, and the ones who do will grumble all season. Or we hold the price and thank them for sticking with us.", "Some won't, and those who do will grumble. Holding the price is a thank-you for sticking with us.", "A few will drop, and the rest will grumble. Or we hold it and thank them."], "close": ["Your call.", "Raise it, or hold?", {"text": "Whatever you decide, we'll make it work.", "when": {"tone": "warm"}}, {"text": "Let us know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Season-ticket renewals", "The renewal price", "Renewals open next week"],
   preview:["Renewals open next week, and we need a price…", "We need a renewal price…"],
   yesMsg:["Raised. The letters go out in two days.", "Raised; the letters go out this week."],
   noMsg:["Held. The letters go out in two days with a thank-you.", "Held, and this week's letters say thank you."],_winter:'out',autoResolve:'no',type:'normal',tag:'FINANCE',sender:'Ticket Office',avatar:'🎟️',
   yesLabel:'Raise the Price',noLabel:'Hold the Price',
   yesEffect:{atmo:-2},noEffect:{atmo:1},
   _revenueToken:'event_rev_sm'},

  {id:'wt_studio', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{ last: [{ text: " After last winter's clip, we'd go over the likely questions beforehand.", when: { againWent: 'bad' } }], "open": ["A network wants you in the studio for one of the postseason games this week — an hour of talk on the studio set.", "There's an invitation for you: an hour in a network's postseason studio this week, ahead of a game.", "A network has asked you into the studio for an hour before one of this week's postseason games."], "ask": ["It puts the club in front of the whole league.", "The whole league would see the club.", "It's the club in front of everyone."], "stakes": ["It also puts you on the record about clubs you'll be trading with this winter, so choose your words.", "You'd be on the record about clubs you'll trade with this winter; words matter.", "You'll be talking about clubs you'll be dealing with this winter, on the record."], "close": ["Interested?", "Your call.", "Shall we book it?", {"text": "The station knows you're good on air. Interested?", "when": {"gmStyle": "outgoing"}}, {"text": "They asked for you by name. Book it?", "when": {"gmStyle": "outgoing"}}, {"text": "They know you don't do much of this. Interested anyway?", "when": {"gmStyle": "quiet"}}, {"text": "We know studios aren't your thing. Want it anyway?", "when": {"gmStyle": "quiet"}}]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A night in the postseason studio", "The postseason studio", "On TV for the postseason?"],
   preview:["A network wants you in the studio for a postseason game…", "A postseason studio invitation…"],
   yesMsg:["Booked. A car picks you up at five.", "Booked; a car comes at five."],
   noMsg:["Passed. They'll ask again next year.", "We passed; they'll ask next year."],_winter:'out',autoResolve:'no',type:'normal',tag:'MARKETING',sender:'PR Dept.',avatar:'🎙️',
   yesLabel:'Do the Show',noLabel:'Pass',
   yesEffect:{atmo:2},_followup: { on: 'yes', chance: 0.25, delayMin: 0.5, delayMax: 2, backfire: true, learn: 0.5 },noEffect:{},
   },

  {id:'wtn_series',_retired:true,_retiredWhy:'merged into wt_scouts_october (§122.196)',_winter:'out',_winterMax:2,_needsSeries:true,autoResolve:'yes',type:'normal',tag:'SCOUTING',sender:'Scouting',avatar:'📺',_toastOnly:true,
   subject:"The postseason, without us",
   preview:"{series_line}",
   body:"{series_line} We're watching every game; most of the clubs still playing have players in this winter's free-agent class.",
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  {id:'wtn_cleanout', _retired:true, _retiredWhy:"r330 §122.231 pure filler (clean-out day): nothing to decide",
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:equipment",
   parts:{"open": ["The lockers are empty. Everyone's gone home — a few hugs, a few long goodbyes.", "Clean-out day is done. The lockers are empty, and everyone's gone home after a few long goodbyes.", "Everyone's cleared out: a few hugs, some long goodbyes, empty lockers."], "more": ["We've packed the gear for the winter and sent the bats out to be checked. The room is very quiet.", "The gear is packed for winter and the bats are out to be checked. It's very quiet in here.", "We've boxed the gear and sent the bats to be checked. The room is quiet."]},
   body:"{@open} {@more}",
   subject:["Clean-out day", "The lockers are empty", "Everyone's gone home"],
   preview:["The lockers are empty…", "Clean-out day…"],_winter:'out',_winterMax:1,autoResolve:'yes',type:'normal',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧢',_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  // ── the winter ──
  {id:'wt_caravan',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{ last: [{ text: " Last winter's bus broke down and cost us three stops, so this time we'd book a newer coach and a backup.", when: { againWent: 'bad' } }, { text: " Last winter's caravan sold tickets in every town, and they want us back.", when: { againWent: 'good' } }], "open": ["We'd like to take a few players around the region this winter — schools, hospitals, a stop in every town within three hours.", "We want a winter caravan: a few players, schools and hospitals, every town within three hours.", "A winter caravan is our idea: a few players visiting schools and hospitals in every town within three hours."], "ask": ["It costs {misc_cost_xs}, and it's the best way we know to sell tickets in January.", "It's {misc_cost_xs}, and nothing sells January tickets better.", "The cost is {misc_cost_xs}; it's our best January ticket-seller."], "stakes": ["The players who go give up a week of their winter.", "It costs the players who go a week of their winter.", "Those players lose a week of their winter."], "close": ["Shall we?", "Your call.", "Let us know."]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A winter caravan", "A caravan around the region?", "Players on the road this winter"],
   preview:["We'd like to take a few players around the region this winter…", "A winter caravan…"],
   yesMsg:["The caravan is on. We'll have the route by next week.", "On; the route comes next week."],
   noMsg:["Skipped this year.", "Not this year."],_winter:'any',autoResolve:'no',type:'good',tag:'MARKETING',sender:'Community Relations',avatar:'🚌',
   yesLabel:'Run the Caravan',noLabel:'Skip It',
   _followup: { on: 'yes', delayMin: 10, delayMax: 25, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect:{atmo:4,morale:-1},noEffect:{},
   _budgetCost:'misc_cost_xs'},

  {id:'wt_party',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"owner",
   parts:{"open": ["The coaches and the front office worked hard this year.", "Everyone on the staff and in the front office earned something this year.", "The coaches and the front office put in a lot this year."], "ask": ["I'd like to throw something for them — dinner, families welcome, a few awards. It's {misc_cost_xs} out of the club's funds.", "I want to throw them a dinner: families, a few awards, {misc_cost_xs} from club funds.", "A dinner for them, with families and a few awards, would be {misc_cost_xs} from the club's funds."], "stakes": ["Or we skip it; nobody expects it.", "Or we skip it, since no one expects it.", "Nobody expects it, so we could skip it."], "close": ["What do you think?", "Let me know.", "Your call."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A party for the staff", "A dinner for the staff?", "Thanking the staff"],
   preview:["I'd like to throw something for the staff…", "A dinner for the staff…"],
   yesMsg:["Good. I'll take care of the details.", "Good. I'll handle the details."],
   noMsg:["Fair enough. Another year.", "Fair. Another year."],_winter:'any',autoResolve:'no',type:'good',tag:'STAFF',sender:'{owner_name}',avatar:'🎉',
   yesLabel:'Throw the Party',noLabel:'Skip It',
   yesEffect:{},noEffect:{},
   _relYes:{mgr_nm:1,pc_nm:1,hc_nm:1,bc_nm:1},_budgetCost:'misc_cost_xs'},

  {id:'wt_strength',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:trainers",
   parts:{"open": ["We'd like {active_pitcher_who} ({active_pitcher_pos}) on a supervised strength program this winter — one of our trainers with them three days a week.", "A supervised winter strength program for {active_pitcher_who} ({active_pitcher_pos}), with a trainer three days a week: that's our ask.", "We want one of our trainers with {active_pitcher_who} ({active_pitcher_pos}) three days a week this winter on a strength program."], "ask": ["It's {misc_cost_xs}, and pitchers who do it come to spring stronger.", "It costs {misc_cost_xs}, and pitchers who do it show up stronger in spring.", "{misc_cost_xs}, and they arrive in spring stronger for it."], "stakes": ["Or they train on their own, the way most do.", "Or they train alone, like most.", "Most train on their own instead."], "close": ["Do we fund it?", "Your call.", "Shall we?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A winter program for {active_pitcher_who}", "Strength work for {active_pitcher_who}", "{active_pitcher_who}'s winter"],
   preview:["We'd like {active_pitcher_who} on a supervised winter program…", "A winter strength program…"],
   yesMsg:["Funded. The trainer flies out next week.", "Funded; the trainer goes next week."],
   noMsg:["On their own, then.", "Their own program, then."],_winter:'any',autoResolve:'no',type:'normal',tag:'TRAINING',sender:'Head Trainer',avatar:'🏋️',
   yesLabel:'Fund the Program',noLabel:'Train on Their Own',
   yesEffect:{},noEffect:{},
   onYes:'offday_session',_trainGain:2,_budgetCost:'misc_cost_xs'},

  {id:'wt_fanfest',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["We'd like to open the ballpark for a fan fest in January — autographs, tours of the clubhouse, the new season's schedule unveiled on the scoreboard.", "A January fan fest is our idea: autographs, clubhouse tours, and next season's schedule on the scoreboard.", "We want a fan fest at the ballpark in January, with autographs, tours and the schedule unveiled on the board."], "ask": ["It's {misc_cost_sm} to put on, and it fills the season-ticket line before spring.", "It costs {misc_cost_sm} and fills the season-ticket line before spring.", "{misc_cost_sm}, and the season-ticket line fills up before spring."], "stakes": ["Or we wait for Opening Day.", "Or we wait until Opening Day.", "Waiting for Opening Day is the other way."], "close": ["Shall we?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A winter fan fest", "A fan fest in January?", "Fan fest"],
   preview:["We'd like to open the ballpark for a fan fest in January…", "A January fan fest…"],
   yesMsg:["Fan fest is on the calendar.", "It's on the calendar."],
   noMsg:["We'll wait for spring.", "Spring, then."], _promise:{no:{kind:'outcome',when:'spring',params:{key:'wt_fanfest_spring'}}},_winter:'winter',autoResolve:'no',type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'🎪',
   yesLabel:'Hold the Fan Fest',noLabel:'Wait for Spring',
   yesEffect:{atmo:4},noEffect:{atmo:-1},
   _budgetCost:'misc_cost_sm'},

  // r254 §122.133 two Opening Day decisions that take weeks to set up: out of the Opening Day morning, into the winter
  {id:'wt_flyover',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ops",
   parts:{ last: [{ text: " Last year's flyover was called off at the last minute.", when: { againWent: 'bad' } }, { text: " Last year's flyover was the photo of Opening Day.", when: { againWent: 'good' } }], "open": ["The requests for Opening Day flyovers are due this month, and they take weeks to approve.", "Opening Day flyover requests are due this month, and approvals take weeks.", "This month is the deadline for Opening Day flyover requests, which take weeks."], "ask": ["A flyover for the anthem runs {misc_cost_sm}. It's a big moment, and the crowd will remember it.", "An anthem flyover is {misc_cost_sm}: a big moment the crowd remembers.", "{misc_cost_sm} gets a flyover during the anthem, which the crowd won't forget."], "stakes": ["Keeping the ceremony on the ground saves the money, and nobody will miss what they didn't expect.", "On the ground saves the money, and nobody misses what they didn't expect.", "Without it, we save the money, and no one misses it."], "close": ["Do we request it?", "Your call.", "Let us know."]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["An Opening Day flyover?", "A flyover for the anthem", "Flyover requests are due"],
   preview:["The requests for Opening Day flyovers are due this month…", "An Opening Day flyover…"],
   yesMsg:["Requested. We'll have the approval before spring.", "Requested; approval before spring."],
   noMsg:["A clean, simple ceremony, then.", "A simple ceremony, then."], _promise:{yes:{kind:'outcome',when:'spring',params:{key:'wt_flyover_word'}}},_winter:'winter',autoResolve:'no',type:'normal',tag:'OPERATIONS',sender:'Stadium Ops.',avatar:'✈️',
   yesLabel:'Request the Flyover',noLabel:'Keep It on the Ground',
   yesEffect:{atmo:4},noEffect:{},
   _budgetCost:'misc_cost_sm'},

  {id:'wt_scarves',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{ last: [{ text: " Last year's scarves came late, so this time we'd order early and from a bigger supplier.", when: { againWent: 'bad' } }, { text: " Last year's scarves caught on, and fans keep asking whether we're doing it again.", when: { againWent: 'good' } }], "open": ["If we order now, the scarves are here in time for every fan at the gate on Opening Day ({misc_cost_xs}).", "Ordered now, scarves would be here for every fan at the gate on Opening Day ({misc_cost_xs}).", "We can order scarves now, {misc_cost_xs}, for every fan at the gate on Opening Day."], "ask": ["A small thank-you for sticking with us, and it wins back the ones who were thinking about it.", "It's a thank-you for sticking with us, and it wins back the ones on the fence.", "A thank-you for staying with us, and a reason for the doubters to come back."], "stakes": ["Saving it keeps the money, but the fans who come back will notice nobody thanked them.", "Saving it keeps the money; the fans who return will notice no one thanked them.", "Without it, we keep the money and the returning fans go unthanked."], "close": ["Do we order?", "Your call.", "Shall we?"]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A scarf for every fan on Opening Day?", "Scarves for Opening Day", "A thank-you at the gate"],
   preview:["If we order now, every fan gets a scarf at the gate on Opening Day…", "Scarves for Opening Day…"],
   yesMsg:["Ordered. They'll be in the warehouse by spring.", "Ordered; in the warehouse by spring."],
   noMsg:["Saved.", "Saved, then."], _promise:{yes:{kind:'outcome',when:'spring',params:{key:'wt_scarves_day'}}},_winter:'winter',autoResolve:'no',type:'normal',tag:'CULTURE',sender:'Community Relations',avatar:'🎟️',
   yesLabel:'Order the Scarves',noLabel:'Save It',
   yesEffect:{atmo:4},noEffect:{atmo:-1},
   _budgetCost:'misc_cost_xs'},

  {id:'wt_clubhouse',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ops",
   parts:{"open": ["The clubhouse is empty until spring, which makes this the time for work.", "With the clubhouse empty until spring, now's the time for work.", "Nobody's in the clubhouse until spring: a chance for work."], "ask": ["New lockers, a bigger kitchen, the training room redone. It's {misc_cost_sm}.", "We'd do new lockers, a bigger kitchen and a new training room, for {misc_cost_sm}.", "{misc_cost_sm} gets new lockers, a bigger kitchen and the training room redone."], "stakes": ["The players would come back to a room that feels like the club cares. Or we paint it and wait another year.", "The players would come back to a room that shows we care; or we paint it and wait.", "They'd return to a room that feels cared for. Paint is the other option, and another year."], "close": ["Do we do it?", "Your call.", "Shall we?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The clubhouse, over the winter", "Redo the clubhouse?", "Winter work in the clubhouse"],
   preview:["The clubhouse is empty until spring — a good time for work…", "Work on the clubhouse this winter…"],
   yesMsg:["Work starts in three days. It'll be done before camp.", "It starts in a few days, done before camp."],
   noMsg:["A fresh coat of paint, then.", "Paint, then."],_winter:'winter',autoResolve:'no',type:'normal',tag:'FACILITIES',sender:'Facilities Mgmt.',avatar:'🔧',
   yesLabel:'Redo the Clubhouse',noLabel:'Paint It',
   yesEffect:{morale:3},noEffect:{},
   _budgetCost:'misc_cost_sm'},

  {id:'wt_clinic', _gmReason:'fans',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:pitchingCoach",
   parts:{"open": ["The high school coaches around town asked me to run a pitching clinic this winter — one day, a few hundred coaches and players.", "I've been asked to run a pitching clinic for the high school coaches this winter: one day, a few hundred people.", "The local high school coaches want a winter pitching clinic from me, one day with a few hundred coaches and kids."], "ask": ["It's good for the club, and some of those kids will be ballplayers one day.", "It's good for the club, and some of those kids will play one day.", "Good for the club, and a few of those kids will be ballplayers."], "stakes": ["It's also a day of my winter, and I'd want a couple of our pitchers there with me.", "It's a day of my winter too, and I'd bring a couple of our pitchers.", "I'd give up a day and want two of our pitchers along."], "close": ["Your call.", {"text": "I'd enjoy doing it.", "when": {"tone": "warm"}}, {"text": "Happy either way.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A clinic for the high school coaches", "A winter pitching clinic", "The high school clinic"],
   preview:["The high school coaches asked me to run a clinic…", "A winter clinic for the coaches…"],
   yesMsg:["I'll set it up for a weekend in January.", "A January weekend, then."],
   noMsg:["Not this winter. I'll tell them next year.", "Not this year; next winter, maybe."],_winter:'any',autoResolve:'no',type:'good',tag:'MARKETING',sender:'{pitching_coach_name} (Pitching Coach)',avatar:'⚾',
   yesLabel:'Run the Clinic',noLabel:'Not This Winter',
   yesEffect:{atmo:1,morale:-1},noEffect:{},
   _relYes:{pc_nm:1}},

  {id:'wt_uniform',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:partnerships",
   parts:{ last: [{ text: " After last year's reaction, we'd show the design to the season-ticket holders first.", when: { againWent: 'bad' } }, { text: " The last alternate uniform caught on.", when: { againWent: 'good' } }], "open": ["Our apparel partner has designs for an alternate uniform — the city's colors, worn on Friday nights.", "The apparel partner has designed an alternate uniform: the city's colors, for Friday nights.", "There are designs from our apparel partner for an alternate uniform in the city's colors, for Fridays."], "ask": ["It's {misc_cost_sm} to produce, and the merchandise usually pays it back over a season or two.", "Production is {misc_cost_sm}, usually paid back by merchandise in a season or two.", "It costs {misc_cost_sm}, which merchandise tends to repay over a season or two."], "stakes": ["The traditionalists will grumble.", "Traditionalists won't love it.", "Some purists will grumble."], "close": ["Do we approve it?", "Your call.", "Shall we?"]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["An alternate uniform", "Friday-night uniforms?", "The city's colors"],
   preview:["An apparel partner has designs for an alternate uniform…", "An alternate uniform…"],
   yesMsg:["Approved. The unveiling will be at the fan fest.", "Approved; unveiled at the fan fest."],
   noMsg:["Keeping what we have.", "We'll keep what we have."],_winter:'winter',autoResolve:'no',type:'good',tag:'MARKETING',sender:'Partnerships',avatar:'👕',
   yesLabel:'Approve the Uniform',noLabel:'Keep What We Have',
   _followup: { on: 'yes', delayMin: 15, delayMax: 30, learn: 0.5 },   /* r407 §122.305 luck both ways (cards-backfire.js) */
    yesEffect:{atmo:3},noEffect:{},
   _budgetCost:'misc_cost_sm'},

  {id:'wt_analyst',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:scouting",
   parts:{"open": ["We'd like to add an analyst for the winter — someone to go through every pitch we threw this year and tell us what we're missing.", "We want a winter analyst to go through every pitch we threw and find what we're missing.", "An analyst for the winter, to review every pitch from this year: that's our ask."], "ask": ["It's {misc_cost_xs} for the contract.", "The contract is {misc_cost_xs}.", "It would cost {misc_cost_xs}."], "stakes": ["The coaches are skeptical; they think they already know.", "The coaches doubt it; they think they know already.", "The coaches aren't convinced; they believe they already know."], "close": ["Do we hire?", "Your call.", "Shall we?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A winter hire for the numbers", "A winter analyst?", "An analyst for the winter"],
   preview:["We'd like to add an analyst for the winter…", "A winter analyst…"],
   yesMsg:["Hired. The first report will be ready before camp.", "Hired; the first report comes before camp."],
   noMsg:["No hire. The coaches have it.", "No hire; it's the coaches'."],_winter:'any',autoResolve:'no',type:'normal',tag:'STAFF',sender:'Scouting',avatar:'📊',
   yesLabel:'Make the Hire',noLabel:'Trust the Coaches',
   yesEffect:{morale:1},noEffect:{},
   _relNo:{pc_nm:1,hc_nm:1},_budgetCost:'misc_cost_xs'},

  {id:'wt_mentor',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{ last: [{ text: " Last winter's workouts had some friction.", when: { againWent: 'bad' } }, { text: " Last winter's workouts did a lot for the kids.", when: { againWent: 'good' } }], "open": ["{leader_player_name} offered to have our young players work out with them this winter — a month together, their place, their routine.", "{leader_player_name} wants our young players to train with them this winter: a month, their place, their routine.", "An offer from {leader_player_name}: a month of winter workouts with the young players, at their place."], "ask": ["It's the kind of thing that builds a clubhouse. The club would cover the travel and the housing, {misc_cost_xs}.", "That builds a clubhouse. We'd cover travel and housing, {misc_cost_xs}.", "It's how clubhouses get built; the travel and housing would be {misc_cost_xs} on us."], "stakes": ["Or everyone trains at home.", "Or they all train at home.", "Otherwise everyone works out at home."], "close": ["Your call.", {"text": "I love the idea.", "when": {"tone": "warm"}}, {"text": "I think it's a good one.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["{leader_player_name}'s winter workouts", "Winter workouts with {leader_player_name}", "A month with {leader_player_name}"],
   preview:["{leader_player_name} offered to have the young players work out with them…", "Winter workouts with {leader_player_name}…"],
   yesMsg:["Covered. The young ones are excited.", "Covered; the young players are excited."],
   noMsg:["At home this winter. I'll let them know.", "Home workouts this winter; I'll tell them."],_winter:'any',autoResolve:'no',type:'good',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   yesLabel:'Cover the Travel',noLabel:'Train at Home',
   _followup: { on: 'yes', delayMin: 20, delayMax: 35 },   /* r403 §122.301 luck both ways (cards-backfire.js) */
    yesEffect:{morale:2},noEffect:{},
   _relYes:{ldr_nm:2},_relNo:{ldr_nm:-1},_budgetCost:'misc_cost_xs'},

  {id:'wt_minicamp',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:player_dev",
   parts:{ last: [{ text: " Last year's minicamp didn't land with everyone, so we'd ease into it this time.", when: { againWent: 'bad' } }, { text: " Last year's minicamp worked.", when: { againWent: 'good' } }], "open": ["We'd like to bring the young players in for a week in January — conditioning, fundamentals, a first look at the new staff's way of doing things.", "We want the young players in for a January week: conditioning, fundamentals, and the staff's way of doing things.", "A January minicamp for the young players, a week of conditioning and fundamentals, is our idea."], "ask": ["It's {misc_cost_xs}, and they come to camp a step ahead.", "It costs {misc_cost_xs}, and they arrive at camp a step ahead.", "{misc_cost_xs}, and they're ahead when camp opens."], "stakes": ["The veterans won't be invited, and a few will notice.", "The veterans aren't invited, and some will notice.", "A few veterans will notice they weren't asked."], "close": ["Do we hold it?", "Your call.", "Shall we?"]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A January minicamp", "A minicamp for the young players?", "January, with the young players"],
   preview:["We'd like to bring the young players in for a week in January…", "A January minicamp…"],
   yesMsg:["Minicamp is set for the second week of January.", "Set for the second week of January."],
   noMsg:["We'll wait for camp.", "Camp, then."],_winter:'winter',autoResolve:'no',type:'normal',tag:'TRAINING',sender:'Player Development',avatar:'🏋️',
   yesLabel:'Hold the Minicamp',noLabel:'Wait for Camp',
   _followup: { on: 'yes', delayMin: 7, delayMax: 14, learn: 0.5 },   /* r403 §122.301 luck both ways (cards-backfire.js) */
    yesEffect:{morale:1},noEffect:{},
   _budgetCost:'misc_cost_xs'},

  // ── the winter's news ──
  {id:'wtn_champ',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["The {champion_name} won the World Series.", "So the {champion_name} won it all.", "The World Series went to the {champion_name}."], "more": ["I watched every inning of it, and I'll be honest: I'd rather it had been us. Every club starts at zero in the spring.", "I watched every inning, and I'd rather it had been us. Everyone starts at zero in spring.", "I saw every inning and wished it were us. Spring starts everyone at zero."]},
   body:"{@open} {@more}",
   subject:["The {champion_name} won it all", "The World Series is over", "Champions: the {champion_name}"],
   preview:["The {champion_name} won the World Series…", "The World Series…"],_winter:'winter',_needsChampion:true,autoResolve:'yes',type:'normal',tag:'SCOUTING',sender:'{manager_name} (Manager)',avatar:'🏆',_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  {id:'wtn_mail',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The mail keeps coming, even in winter — cards, drawings, a few strong opinions about the lineup.", "Even in winter, the mail doesn't stop: cards, drawings, opinions about the lineup.", "Fan mail is still arriving: cards, drawings and some strong views on the lineup."], "more": ["The most common question by far: when do tickets go on sale.", "By far the most asked: when do tickets go on sale?", "Most of all, they want to know when tickets go on sale."]},
   body:"{@open} {@more}",
   subject:["Mail from the fans", "Winter mail", "The fans are writing"],
   preview:["The mail keeps coming, even in winter…", "Fan mail…"],_winter:'winter',_winterMax:2,autoResolve:'yes',type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'✉️',_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  // r233 §122.112 two decisions that belong to the winter, not the first day of spring
  {id:'wtn_uniforms',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:equipment",
   parts:{"open": ["The order for next season's uniforms goes in soon, and we need to know which set goes in the lockers on Opening Day.", "We're placing next season's uniform order soon and need to know which set is in the lockers on Opening Day.", "Next season's uniform order goes in soon. Which set do we hang for Opening Day?"], "ask": ["Our uniform sponsor has offered {misc_cost_xs} to debut the new set that day.", "The uniform sponsor will pay {misc_cost_xs} to debut the new set that day.", "There's {misc_cost_xs} from the uniform sponsor if the new set debuts that day."], "stakes": ["The fans love the throwbacks, and the stands would be full of them.", "The fans love the throwbacks; the stands would be full of them.", "Throwbacks are what the fans love, and wear."], "close": ["Which set?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Which uniforms for Opening Day?", "Opening Day uniforms", "The sponsor's set, or the throwbacks?"],
   preview:["The order for next season's uniforms goes in soon…", "Which uniforms for Opening Day?…"],
   yesMsg:["The new set it is. The sponsor's check is on the way.", "The new set; the sponsor's check is coming."],
   noMsg:["Throwbacks for Opening Day. The fans will love it. The sponsor won't call.", "Throwbacks. The fans will love it, and the sponsor won't call."],_winter:'winter',autoResolve:'yes',type:'normal',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧢',
   yesLabel:'The Sponsor\'s Set',noLabel:'The Throwbacks',
   yesEffect:{atmo:-1},noEffect:{atmo:3},
   _revenueToken:'misc_cost_xs'},

  {id:'wtn_field_prep',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:grounds",
   parts:{"open": ["I'd like to start on the field before spring — regrading the warning track, resodding the infield corners and testing the irrigation.", "Before spring, I want to start on the field: regrade the warning track, resod the infield corners, test the irrigation.", "The field needs work before spring: the warning track regraded, the corners resodded, the irrigation tested."], "ask": ["Full prep runs {grounds_crew_cost}.", "Full prep is {grounds_crew_cost}.", "It's {grounds_crew_cost} for the full job."], "stakes": ["A partial job saves money but leaves the field below standard for Opening Day.", "A partial job saves money and leaves the field below standard for Opening Day.", "Doing part of it saves money, and the field opens below standard."], "close": ["Your call.", "What would you like?", {"text": "I'd love to do it right.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Field prep before spring", "The field, before spring", "Getting the field ready"],
   preview:["I'd like to start on the field before spring…", "Field prep before spring…"],
   yesMsg:["Full prep it is. The ballpark will be ready.", "Full prep; the park will be ready."],
   noMsg:["Partial prep. A few rough edges heading into the season.", "Partial prep, with a few rough edges."],_winter:'winter',autoResolve:'no',type:'normal',tag:'OPERATIONS',sender:'Head Groundskeeper',avatar:'🌱',
   _fieldNote:{days:120,yes:"The full prep before spring is under way.",no:"We're doing a partial prep before spring, like you said."},
   yesLabel:'Full Prep',noLabel:'Partial Job',
   yesEffect:{morale:2,atmo:3},noEffect:{atmo:-2},
   _budgetCost:'grounds_crew_cost'},

  {id:'wtn_field',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:grounds",
   parts:{"open": ["The field is put away for the winter — the grass is cut low and covered, the mound and the plate areas are tarped.", "We've put the field away for winter: the grass low and covered, the mound and plate areas tarped.", "The field is tucked in for winter, grass cut low and covered, the mound and plate under tarps."], "more": ["We'll start bringing it back a month before Opening Day.", "We'll bring it back a month before Opening Day.", "A month before Opening Day, we'll start bringing it back."]},
   body:"{@open} {@more}",
   subject:["The field is put away for the winter", "The field, for the winter", "Winter on the field"],
   preview:["The field is put away for the winter…", "The field is covered for winter…"],_winter:'winter',autoResolve:'yes',type:'normal',tag:'FACILITIES',sender:'Head Groundskeeper',avatar:'🌱',_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  {id:'wtn_checkin',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{ last: [{ text: " One of last winter's calls ended up in a column.", when: { againWent: 'bad' } }, { text: " Last winter's calls got noticed.", when: { againWent: 'good' } }], "open": ["I've been calling around to the players.", "I've been checking in with the players by phone.", "I've made the rounds with the players this week."], "more": ["{leader_player_name} is already throwing and hitting again, and most of the others are resting the way they should. Nobody is hurt.", "{leader_player_name} is back to throwing and hitting already; the rest are mostly resting, as they should. No one's hurt.", "{leader_player_name} has started throwing and hitting again. Most of the others are resting properly, and nobody is hurt."]},
   body:"{@open}{@last} {@more}",
   subject:["Checking in on the players", "The players this winter", "A winter check-in"],
   preview:["I've been calling around to the players…", "Checking in with the players…"],_winter:'any',_winterMax:2,autoResolve:'skip',type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   _result:true,_gmReason:'relations',_noRec:true,   // r331 §122.232 a call from the GM to the players too, or Thank You (the manager)
   yesLabel:['I\'ll Call a Few of Them Myself', 'A Call From Me to the Players', 'Let Me Call Them Too'],noLabel:'Thank You',onYes:null,onNo:'report_thanks',_thanks:{staff:'manager'},
   yesMsg:['The players were surprised to hear from you, in a good way.', 'A few calls, and they appreciated every one.'],noMsg:['Glad to help.', 'Anytime.'],
   _followup: { on: 'yes', delayMin: 5, delayMax: 15 },   /* r403 §122.301 luck both ways (cards-backfire.js) */
    yesEffect:{morale:1},noEffect:{}},
];
