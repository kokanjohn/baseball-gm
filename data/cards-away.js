/**
 * data/cards-away.js
 * r217 §122.96 Off days and road trips (message plan, release 4).
 *
 *   OFFDAY_POOL     the off day's messages (CardEngine's 'offday' moment: the first whole day with no game before
 *                   the next one, 9am–7pm; one with a time of day in it, `_offDayBy`, arrives by that hour, r254) — a player's request, an early workout, a bullpen session, a community
 *                   visit, a scouting trip, another club's GM, the trainer's rest day; and the day's news.
 *   ROAD_POOL       the road's messages (the 'road' moment, when our next game is away): how the park plays, the
 *                   local media, a player's hometown, the hotel, a long trip; and the ballpark's bookings while
 *                   we're away (`_parkEvent`, one per road trip) — a festival, a high school championship, a film
 *                   shoot, a charity run, fireworks, a wedding, and the older ones (rv1–rv4).
 *   AWAY_FOLLOWUPS  how a booking went, the morning of our first home game back (CardActions park_event picks one
 *                   of the booking's `_outcomes`): a repair to approve, a bonus, a complaint.
 */

export const OFFDAY_POOL = [

  {id:'od1',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["{pl_player_name} asked if they could fly home today — family, and they haven't been back since spring.", "{pl_player_name} came by to ask about flying home for the day: family, and they haven't been home since spring.", "{pl_player_name} wants to use the off day to see family. They haven't been home since spring."], "ask": ["The flight back lands late tonight, so it's tight, and it's {misc_cost_xs} if the club books it.", "It's {misc_cost_xs} if we book it, and the flight back lands late, so it's tight.", "We'd book it for {misc_cost_xs}; the return lands late tonight, which makes it tight."], "stakes": ["Saying yes buys a lot of goodwill. Saying no keeps everyone in town and on schedule; they'll understand, even if they won't like it.", "A yes earns a lot of goodwill. A no keeps everyone here and on schedule, and they'll understand.", "Yes buys real goodwill. No keeps the schedule clean, and they'll take it, if not happily."], "close": ["Your call.", "What do you want to do?", {"text": "I'd love to say yes, but it's your call.", "when": {"tone": "warm"}}, {"text": "Either way, I'll handle the conversation.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{pl_player_name} wants to fly home today", "A trip home for {pl_player_name}?", "{pl_player_name} and the off day"],
   preview:["{pl_player_name} asked if they could fly home for the off day…", "{pl_player_name} wants to see family today…"],
   yesMsg:["Booked. {pl_player_name} was out the door in ten minutes.", "The flight is booked, and {pl_player_name} is already gone."],
   noMsg:["{pl_player_name} is staying in town. They took it well enough.", "{pl_player_name} stays. They understood."],autoResolve:'no',_weight:1.0,type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   _minGames:8,_repeat:{gapDays:21,max:2},_offDayBy:14,
   yesLabel:'Book the Flight',noLabel:'Keep Them Here',
   yesEffect:{morale:1},noEffect:{morale:-1},
   _relYes:{pl_nm:2},_relNo:{pl_nm:-2},_budgetCost:'misc_cost_xs'},

  {id:'od2',
   // r308 §122.202 in versions. r318 §122.214–215 the line: the work is the coach's; the GM's part is opening the
   // closed building on the off day (the staff on overtime).
   from:"staff:hittingCoach", _gmReason:'money',
   parts:{"open": ["{active_hitter_name} ({active_hitter_pos}) wants to come in today and hit.", "{active_hitter_name} ({active_hitter_pos}) asked to use the off day for cage work.", "{active_hitter_name} ({active_hitter_pos}) called this morning about coming in to hit."], "ask": ["The swing has been a tick late all week, and an hour in the cage on an empty day is the best chance to fix it. I'm happy to be there.", "The swing has been late all week. An hour in an empty cage is the best shot at fixing it, and I'll come in for it.", "They've been a tick late all week, and a quiet hour in the cage is the fix I'd want. I'll be there."], "stakes": ["The building is closed today, so it means a clubhouse attendant and security on overtime: {misc_cost_xs}.", "With the park closed, opening the cage takes an attendant and security on overtime, {misc_cost_xs}.", "Opening the building on an off day is {misc_cost_xs} in overtime for the attendant and security."], "close": ["Or it waits for batting practice.", "Or we get to it in BP.", {"text": "Or it waits for BP. We'll get it fixed either way.", "when": {"tone": "warm"}}, {"text": "Or we fix it in BP. I'm good either way.", "when": {"tone": "warm"}}, {"text": "Or it waits.", "when": {"tone": "cool"}}, {"text": "Or we wait for BP.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["An off-day workout for {active_hitter_name}", "{active_hitter_name} wants to hit today", "Open the cage on the off day?"],
   preview:["{active_hitter_name} wants to come in today and hit…", "{active_hitter_name} asked about the cage today…"],
   yesMsg:["The cage is open. We'll be there until it clicks.", "Cage is open; we'll stay until it's right."],
   noMsg:["The building stays closed. We'll get to it in BP.", "Closed today; we'll work on it in BP."],autoResolve:'no',_weight:1.0,type:'normal',tag:'TRAINING',sender:'{hitting_coach_name} (Hitting Coach)',avatar:'🎯',
   _minGames:10,_repeat:{gapDays:18,max:3},_offDayBy:14,
   yesLabel:'Open the Building',noLabel:'Keep It Closed',
   yesEffect:{},noEffect:{},_budgetCost:'misc_cost_xs',
   onYes:'offday_session',_trainGain:1},
  {id:'od3',_retired:true,_retiredWhy:'merged into ag_form_arm_cold offday angle (§122.195)',autoResolve:'no',_weight:1.0,type:'normal',tag:'TRAINING',sender:'{pitching_coach_name} (Pitching Coach)',avatar:'⚾',
   _minGames:10,_repeat:{gapDays:18,max:3},_offDayBy:13,
   subject:"A bullpen session for {active_bp_who}",
   preview:"{active_bp_who} has been leaving the breaking ball up…",
   body:"{active_bp_who} ({active_bp_pos}) has been leaving the breaking ball up. I'd like a bullpen session today, with nobody around, to work on the release point. It's a day of rest given up in the middle of the season, and the arm will feel it tomorrow. Or they rest, and we fix it between outings.",
   yesLabel:'Schedule the Session',noLabel:'Let Them Rest',
   yesEffect:{},noEffect:{morale:1},
   yesMsg:"Session set for this afternoon.",noMsg:"Resting. We'll work on it between outings.",
   onYes:'offday_session',_trainGain:1},

  {id:'od4',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{ last: [{ text: " We were late to the last one, so this time the bus leaves an hour early.", when: { againWent: 'bad' } }, { text: " The last one made the evening news, and they'd love to have us back.", when: { againWent: 'good' } }], "open": ["We've been asked to bring a few players to {od_community_event} today, with {leader_player_name} leading the group.", "An invitation for today: {od_community_event}, and they'd love {leader_player_name} and a few teammates there.", "{od_community_event} is today, and the organizers asked for a few players, {leader_player_name} among them."], "ask": ["It's the kind of thing the city remembers.", "It's the kind of day the city doesn't forget.", "Moments like this are what people remember about a club."], "stakes": ["The players who go always come back glad they did. It's also their one day off, and asking them to give it up has a cost in the clubhouse.", "Players who go always come back glad, but it is their one day off, and that has a cost in the clubhouse.", "It would mean giving up their one day off, and the clubhouse feels that, even if the players who go are glad they did."], "close": ["Shall we send a group?", "Should we put a group together?", "Do we ask them?"]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A few players for {od_community_event}?", "An invitation: {od_community_event}", "{od_community_event} today"],
   preview:["We've been asked to bring a few players to {od_community_event}…", "An invitation for today…"],
   yesMsg:["{leader_player_name} has the group together, and they're on their way.", "The group is going, with {leader_player_name} in front."],   // (r338 §122.239 no pictures promised)
   noMsg:["We passed this time. They'll ask again.", "Not this time. They said they'd ask again."],autoResolve:'no',_weight:0.9,type:'good',tag:'MARKETING',sender:'Community Relations',avatar:'🤝',
   _repeat:{gapDays:15,max:3},_offDayBy:11,
   yesLabel:'Send a Group',noLabel:'Give Them the Day',
   _followup: { on: 'yes', delayMin: 0.3, delayMax: 1.5, learn: 0.5 },   /* r401 §122.299 luck both ways (cards-backfire.js) */
    yesEffect:{atmo:3,morale:-1},noEffect:{},
   _relYes:{ldr_nm:1}},

  {id:'od5',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:scouting",
   parts:{"open": ["There's a college game an hour away today, and one of the players in it will be in this winter's free-agent class.", "An hour away today, a college game has one of this winter's free agents in it.", "One of this winter's free agents is playing in a college game an hour from here today."], "ask": ["We'd like you to come with us and see them yourself — the travel and the seats are {misc_cost_xs}.", "Come with us and see them yourself? Travel and seats are {misc_cost_xs}.", "We'd like you along to see them in person; it's {misc_cost_xs} for the travel and seats."], "stakes": ["A GM in the stands gets us the coaches' time and a closer look, and we'll know that player better than anyone when the winter comes. Or we send one of ours with a radar gun, and we know what everybody knows.", "With a GM there, the coaches give us their time, and we'll know that player better than anyone this winter. Send one of ours with a radar gun instead, and we know what everyone knows.", "A GM in the stands opens doors with the coaches, and we'd know the player best of anyone come winter. One of ours with a radar gun learns what everyone else learns."], "close": ["Coming?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Come see a player with us today", "A college game today", "A look at a future free agent"],
   preview:["There's a college game an hour away today…", "One of this winter's free agents is playing nearby…"],
   yesMsg:["We'll pick you up at noon.", "We'll come by for you at noon."],
   noMsg:["One of ours is on the way with a radar gun.", "We've sent one of ours with a radar gun."],autoResolve:'no',_weight:0.8,type:'normal',tag:'SCOUTING',sender:'Scouting',avatar:'🔭',
   _minGames:20,_oncePerSeason:true,_promise:{yes:{kind:'college_look',when:'fa_opens'}},_offDayBy:11,
   yesLabel:'Go See Them',noLabel:'Send One of Ours',
   yesEffect:{},noEffect:{},
   _budgetCost:'misc_cost_xs'},

  {id:'od6',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["We both have the day off, and I've got a tee time at one.", "Off day for both of us, and I have a tee time at one.", "Neither of us is working today, and I've booked a tee time at one."], "ask": ["Come play — no business, I promise, though you know how these things go.", "Join me? No business, I promise. Well, you know how it goes.", "Come along: no business, I swear, though it usually comes up."], "stakes": ["Fair warning: I take the game more seriously than I should.", "I should warn you: I take golf too seriously.", "Fair warning, I'm more competitive out there than I should be."], "close": ["You in?", "Interested?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Golf today?", "A round on the off day?", "Tee time at one"],
   preview:["We both have the day off, and I've got a tee time at one…", "Off day for both of us…"],
   yesMsg:["One o'clock. Bring a lot of balls.", "One o'clock. Bring extra balls."],
   noMsg:["Another time, then.", "Next time, then."],autoResolve:'no',_weight:0.8,type:'normal',tag:'TRADE',sender:'{other_gm_name} ({other_gm_club} GM)',avatar:'⛳',
   _minGames:10,_repeat:{gapDays:30,max:2},_aboutOtherGm:true,onYes:'gm_rapport_yes',onNo:'gm_rapport_no',_rapport:{yes:4,no:-1},_offDayBy:11,
   yesLabel:'Play the Round',noLabel:"Can't Make It",
   yesEffect:{},noEffect:{},
   _expiresAfterMs:2*3600000},

  {id:'od7',
   // r308 §122.202 in versions. r318 §122.214–215 the line: the off day's schedule is the staff's; the GM's part is
   // paying for a recovery day (the therapists, the clinic's tubs).
   from:"dept:trainers", _gmReason:'money',
   parts:{"open": ["The legs are heavy after the last stretch.", "After the last run of games, the legs are heavy.", "We can see it in the treatment room: the legs are heavy after this stretch."], "ask": ["We'd like to make today a real recovery day: massage therapists brought in, and the sports clinic's cold tubs and pool booked for the afternoon.", "We'd like a recovery day today: outside massage therapists, and the clinic's tubs and pool for the afternoon.", "Our ask: bring in massage therapists today and book the sports clinic's recovery rooms for the afternoon."], "stakes": ["It's {misc_cost_sm}, and the players come back fresher for the next game.", "The cost is {misc_cost_sm}; the next game, they'd play on fresh legs.", "It runs {misc_cost_sm}, and it shows the next time out."], "close": ["Or they rest on their own, the usual way.", "Or the usual off day: rest on their own.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A real day of recovery", "A recovery day for the legs", "Recovery, on an off day"],
   preview:["The legs are heavy after the last stretch…", "After the last run of games…"],
   yesMsg:["The therapists are here, and the clinic is booked for the afternoon.", "Recovery day: therapists in, the clinic booked."],
   noMsg:["The usual off day; they rest on their own.", "They're resting on their own today."],autoResolve:'no',_weight:0.8,type:'normal',tag:'HEALTH',sender:'Head Trainer',avatar:'🩹',
   _minGames:30,_repeat:{gapDays:20,max:2},_offDayBy:12,
   yesLabel:'Book the Recovery Day',noLabel:'The Usual Off Day',
   yesEffect:{teamFresh:1,morale:1},noEffect:{},_budgetCost:'misc_cost_sm',
   },

  // ── r319 §122.217 the off day at home: the GM's side of it (the park, the money, the fans) ──
  {id:'od_family_day',
   from:"dept:fan_relations", _gmReason:'money',
   parts:{"open": ["The players' families have been asking about a day at the park, and today is open.", "With the park empty today, a few players asked whether their families could come out.", "An open day at home, and the families keep asking to see the field."], "ask": ["We'd open the field this afternoon: the kids run the bases, the families eat in the clubhouse, the players play host.", "We'd like to give them the afternoon: the field open, a meal in the clubhouse, the players showing them around.", "The plan: the field open to the families for the afternoon, with lunch in the clubhouse."], "stakes": ["Staff and food come to {misc_cost_xs}, and a room that feels like a family is worth a lot this time of year.", "It's {misc_cost_xs} for the staff and the catering; the players would remember it.", "The cost is {misc_cost_xs}. The room gets a lift out of days like this."], "close": ["Or the park stays closed today.", "Or we keep the day quiet.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A family day at the park?", "The families on the field today", "An afternoon for the families"],
   preview:["The players' families have been asking about a day at the park…", "With the park empty today…"],
   yesMsg:["The gates open at one for the families.", "Family day: the field is theirs this afternoon."],
   noMsg:["The park stays closed today.", "A quiet day; maybe another time."],autoResolve:'no',_weight:0.9,type:'good',tag:'CULTURE',sender:'Fan Relations',avatar:'👨‍👩‍👧',
   _offDayAtHome:true,_minGames:20,_repeat:{gapDays:30,max:2},_offDayBy:11,
   yesLabel:'Open the Field to Them',noLabel:'Keep the Park Closed',
   yesEffect:{morale:3},noEffect:{},_budgetCost:'misc_cost_xs'},

  {id:'od_rent_field',
   // (the field is the groundskeeper's to talk about: check-field-messages)
   from:"dept:grounds", _gmReason:'ballpark',
   parts:{"open": ["A company called this morning: they want my field today for their employees' softball game.", "We had a call: a local company wants to play its softball game on the field today.", "Short notice, but a company wants the field this afternoon for an employee softball game."], "ask": ["They'd pay {event_rev_sm} for the afternoon, on the big-league field itself.", "The offer is {event_rev_sm} for the afternoon on the real field.", "They're offering {event_rev_sm} to play on it this afternoon."], "stakes": ["I'll tell you straight: a couple hundred amateurs in cleats chew up an infield, and it won't be back to what it was by our next home game.", "I can patch it tonight, but not all the way: the infield will play soft for the next home game.", "Our next home game would be on an infield that's had a softball game on it. It'll play soft for a game."], "close": ["Or we say no and keep it for us.", "Or the field stays ours.", "Your call."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Rent out the field today?", "A softball game on our field?", "An offer for the empty field"],
   preview:["A company wants the field today…", "A softball game on the big-league field…"],
   yesMsg:["The field is theirs this afternoon. I start patching at six.", "Rented. The patch-up is tonight."],
   noMsg:["The field stays ours.", "We passed; the infield stays as it is."],autoResolve:'no',_weight:0.8,type:'normal',tag:'OPERATIONS',sender:'Head Groundskeeper',avatar:'🌱',
   _offDayAtHome:true,_minGames:10,_repeat:{gapDays:25,max:2},_offDayBy:10,
   yesLabel:'Rent It Out',noLabel:'Keep the Field',
   yesEffect:{},noEffect:{},_revenueToken:'event_rev_sm',onYes:'rent_park'},

  {id:'od_open_house',
   from:"dept:ticket_office", _gmReason:'fans',
   parts:{ last: [{ text: " Last time one holder took the open house to the press.", when: { againWent: 'bad' } }, { text: " Last time, renewals jumped after it.", when: { againWent: 'good' } }], "open": ["Renewal season isn't far off, and the park is empty today.", "With the park closed today, we have an idea for the season-ticket holders.", "An empty park and season-ticket renewals coming: a good combination."], "ask": ["We'd open it to the season-ticket holders this afternoon: the clubhouse, the dugouts, the field, the press box.", "We'd like to give the season-ticket holders tours this afternoon: the clubhouse, the dugouts, a walk on the field.", "Our idea: an open house for the season-ticket holders, with tours of the clubhouse and the field."], "stakes": ["Guides, security and the clubhouse staff are {misc_cost_xs}, and the people who pay for the full season would see the places they never get to.", "It's {misc_cost_xs} for the staff. Holders who feel like insiders renew.", "The staff runs {misc_cost_xs}; it's the kind of thing holders talk about at renewal time."], "close": ["Or we save it for another day.", "Or the park stays closed.", "Let us know."]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["An open house for the season-ticket holders?", "Tours for the season-ticket holders", "The park, open to the holders"],
   preview:["The park is empty today, and renewals are coming…", "An open house for the season-ticket holders…"],
   yesMsg:["The tours start at two. We've emailed every holder.", "Open house this afternoon; every holder is invited."],
   noMsg:["Another day, then.", "The park stays closed today."],autoResolve:'no',_weight:0.8,type:'good',tag:'MARKETING',sender:'Ticket Office',avatar:'🎟️',
   _minGames:25,_repeat:{gapDays:40,max:1},_offDayBy:11,   // (r320 §122.219 any off day: the tours don't need the team)
   yesLabel:'Open the Park to Them',noLabel:'Not Today',
   _followup: { on: 'yes', delayMin: 2, delayMax: 8 },   /* r407 §122.305 luck both ways (cards-backfire.js) */
    yesEffect:{atmo:3},noEffect:{},_budgetCost:'misc_cost_xs'},

  // ── r320 §122.219 the off day before a homestand: the park gets ready while the team is on its way home ──
  {id:'od_hs_staffing',
   from:"dept:ops", _gmReason:'money',
   parts:{"open": ["The homestand starts against {next_home_opp}, and the forecast says big crowds.", "We're looking at big crowds for the homestand, starting with {next_home_opp}.", "Advance sales for the homestand against {next_home_opp} are strong."], "ask": ["We'd like extra gate and concession staff for the whole homestand: more scanners at the gates, more people at the stands.", "We want to add gate and concession staff for the homestand, so the lines move.", "Our ask is extra staff at the gates and the stands for every game of the homestand."], "stakes": ["It's {misc_cost_sm}. Without it, the lines back up at the gates and the stands, and the fans feel it.", "That runs {misc_cost_sm}. With the usual crew and crowds like these, the waits get long.", "The cost is {misc_cost_sm}; the usual crew can't keep up with crowds this size."], "close": ["Or we go with the usual crew.", "Or the regular staff, and patience.", "Let us know today so we can call people in."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Extra staff for the homestand?", "Big crowds coming: more staff?", "Staffing the homestand"],
   preview:["The homestand's forecast says big crowds…", "Advance sales for the homestand are strong…"],
   yesMsg:["Extra staff are booked for every game of the homestand.", "Booked: more gates open, more people at the stands."],
   noMsg:["The usual crew for the homestand.", "Regular staffing; the lines will be what they are."],autoResolve:'no',_weight:1.0,type:'normal',tag:'OPERATIONS',sender:'Stadium Ops.',avatar:'🏟️',
   _offDayBeforeHomestand:true,_bigHomestand:0.85,_minGames:6,_repeat:{gapDays:14,max:4},_offDayBy:12,
   yesLabel:'Staff Up',noLabel:'The Usual Crew',
   yesEffect:{atmo:2},noEffect:{atmo:-2},_budgetCost:'misc_cost_sm'},

  {id:'od_hs_vendor',
   from:"dept:concessions", _gmReason:'money',
   parts:{"open": ["A local restaurant wants a stand on the main concourse for the homestand.", "One of the city's best-known restaurants asked about a concourse stand for the homestand.", "We have a local place that wants to sell on the concourse this homestand."], "ask": ["They'll pay a flat {event_rev_sm} up front, or give us a share of everything they sell.", "Their offer: {event_rev_sm} flat, now, or a cut of their sales instead.", "Either {event_rev_sm} up front or a share of their sales; we pick."], "stakes": ["The share should beat the flat fee if the crowds come as forecast, and do worse if they don't.", "With the crowds we're forecasting, the share comes out ahead. With soft crowds, the flat fee would have.", "It's a bet on the crowds: the share wins if they show up, the fee wins if they don't."], "close": ["The flat fee is the safe money.", "If we don't hear back, we take the fee.", "Your call."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A local stand for the homestand", "A restaurant on the concourse?", "A vendor's offer: flat or a share"],
   preview:["A local restaurant wants a concourse stand…", "A flat fee or a share of sales…"],
   yesMsg:["The flat fee is in. Their stand opens with the homestand.", "We took the fee; the stand opens with the homestand."],
   noMsg:["We're on a share of their sales for the homestand.", "A share of sales: now we want crowds."],autoResolve:'yes',_weight:0.9,type:'normal',tag:'OPERATIONS',sender:'Concessions Mgmt.',avatar:'🌭',
   _offDayBeforeHomestand:true,_minGames:15,_repeat:{gapDays:30,max:2},_offDayBy:12,
   yesLabel:'Take the Flat Fee',noLabel:'Take a Share of Sales',
   yesEffect:{},noEffect:{},_revenueToken:'event_rev_sm',onNo:'vendor_share'},

  {id:'od_hs_clubhouse',
   from:"dept:equipment", _gmReason:'money',
   parts:{"open": ["With the clubhouse empty while the team is away, it's a good time to freshen it up.", "The clubhouse is empty until the team gets home, and it shows its age.", "Nobody's in the clubhouse until the homestand, which makes this the time."], "ask": ["New chairs in the lounge, the video room rewired, fresh paint, new nameplates on the lockers.", "We'd redo the lounge chairs, fix the video room, and paint.", "The lounge, the video room, and a coat of paint: done before anyone's back."], "stakes": ["It's {misc_cost_xs}, and the players walk into something that feels new.", "That's {misc_cost_xs}; the first thing they'd notice coming home.", "It runs {misc_cost_xs}. Small things, but the room notices."], "close": ["Or it waits for the winter.", "Or we leave it for the offseason.", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Freshen up the clubhouse?", "The clubhouse, while it's empty", "A refresh before the homestand"],
   preview:["The clubhouse is empty until the team gets home…", "A good time to freshen up the clubhouse…"],
   yesMsg:["The crew starts today. It'll be done before the team is back.", "Done before they're home."],
   noMsg:["It waits for the winter.", "We'll leave it."], _promise:{no:{kind:'deferred_work',when:'winter',params:{sender:'Equipment Mgr.',avatar:'🧰',tag:'OPERATIONS',was:'During the season',intro:'The clubhouse freshening we left for the winter is on the list now, and the season wore it down further.',yesLabel:'Freshen It Up',noLabel:'Leave It',yesText:'We can have it done before the players report.',noText:'Or it stays as it is for another year.',yesEffect:{morale:2},noEffect:{morale:-1},yesMsg:['Done before the players report.'],noMsg:['It stays as it is.']}}},autoResolve:'no',_weight:0.8,type:'good',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧰',
   _offDayBeforeHomestand:true,_minGames:20,_repeat:{gapDays:45,max:1},_offDayBy:12,
   yesLabel:'Freshen It Up',noLabel:'Wait for the Winter',
   yesEffect:{morale:2},noEffect:{},_budgetCost:'misc_cost_xs'},

  // ── the off day's news ──
  {id:'odn1', _retired:true, _retiredWhy:"r330 §122.231 pure filler (a quiet day): nothing to decide, nothing that follows", _hardcorePace: false,   // r322 §122.221 read alike at Hardcore's pace: stays at Normal's
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["A quiet day. {div_race_line}", "Nothing on the schedule today. {div_race_line}", "An off day, and the players needed it. {div_race_line}"], "more": ["The players scattered — a few went fishing, a few slept, and the cage was empty for once. We go again tomorrow.", "Most of the players' cars were gone by noon. A couple came in to hit; everyone else stayed away. Back at it tomorrow.", "The clubhouse was empty by lunch: golf, family, a long nap. We'll be back at it tomorrow.", {"text": "The clubhouse emptied out early, which is how it should be. Thanks for giving them the room. Back at it tomorrow.", "when": {"tone": "warm"}}, {"text": "The players took the day. We're back at it tomorrow.", "when": {"tone": "cool"}}]},
   body:"{@open} {@more}",
   subject:["A quiet day", "An off day", "Nothing doing today"],
   preview:["A quiet day. The players scattered…", "An off day, and the players needed it…"],autoResolve:'yes',_weight:1.0,type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   _minGames:10,_repeat:{gapDays:12,max:4},_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  {id:'odn2',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["A box of letters came in from a third-grade class across town, most of them for {active_hitter_name}.", "A third-grade class across town sent us a box of letters, mostly for {active_hitter_name}.", "Letters arrived from a third-grade class across town, the most of them for {active_hitter_name}."], "more": ["We've set them out in the clubhouse. A few of the drawings are already taped to lockers.", "They're out in the clubhouse now, and some of the drawings are on lockers already.", "We put them in the clubhouse; a few drawings have made it onto lockers."]},
   body:"{@open} {@more}",
   subject:["Letters from a third-grade class", "A box of letters", "Mail from a third-grade class"],
   preview:["A box of letters came in from a school across town…", "A third-grade class sent letters…"],autoResolve:'skip',_weight:0.7,type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'✉️',
   _repeat:{gapDays:30,max:2},_result:true,_gmReason:'fans',_noRec:true,   // r330 §122.231 a reply or a visit (the user's example)
   yesLabel:['Send {active_hitter_name} to the School', 'A Visit From {active_hitter_name}', 'Take {active_hitter_name} to Their Class'],
   noLabel:['Write Back to the Class', 'A Letter Back, Signed', 'Send Them Signed Cards'],
   yesMsg:['{active_hitter_name} goes over on the next off day. The class is beside itself.', 'The visit is set. The teacher cried a little.'],
   noMsg:['A signed letter goes back today.', 'Signed cards for every kid in the class, in the mail.'],
   yesEffect:{atmo:2,morale:-1},noEffect:{atmo:1}},

  {id:'odn3', _retired:true, _retiredWhy:"r330 §122.231 pure filler (the equipment staff's off-day work): nothing to decide",
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:equipment",
   parts:{"open": ["With the building empty, we used the day to {od_clubhouse_job}.", "Nobody was around today, so we got to {od_clubhouse_job}.", "An empty building is a good day for work: we used it to {od_clubhouse_job}."], "more": ["Everything is ready for tomorrow.", "It's all set for tomorrow.", "The clubhouse is ready to go tomorrow."]},
   body:"{@open} {@more}",
   subject:["An empty building", "Work on the off day", "The clubhouse, on the off day"],
   preview:["With the building empty, we got some work done…", "Nobody was around, so we got some work done…"],autoResolve:'yes',_weight:0.7,type:'normal',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧢',
   _repeat:{gapDays:20,max:2},_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{},noEffect:{}},

  // ── r332 §122.233 off days: three more sets (the user's choice) ──
  // The season-ticket holders' town hall: the GM answers their questions (renewals and the crowd), or a letter.
  {id:'od_sth_town_hall', from:"dept:ticket_office", _gmReason:'fans',
   parts:{ last: [{ text: " After the last town hall turned tense, we'd bring in a moderator this time.", when: { againWent: 'bad' } }], 
     open:["Our full-season fans' advisory group asked for an evening with you, here tonight, since we're off.", "The advisory group for our full-season accounts wants a town hall tonight, with you at the microphone.", "Our longest-standing subscribers asked whether you'd sit for a question-and-answer night this evening."],
     ask:["Thirty or forty of them, the ones who've had seats for decades. They'll ask about the roster, the prices, the bullpen.", "It's the long-time accounts, a few dozen. Expect questions about the trades, the prices and the parking.", "A room of the most loyal accounts and a microphone. Nothing is off-limits."],
     stakes:["Renewals move when the GM shows up in person, and some of the questions will be hard.", "Fans who get an hour with the GM come back next year. They'll also say what they think, to your face.", "Nights like this do more for renewals than any mailing, even when the room gets tough."],
     close:["Or we mail them a note from you instead.", "If tonight doesn't work, a note from you is the fallback.", {"text":"We'd love to have you there.","when":{"tone":"warm"}}, {"text":"Your call.","when":{"tone":"cool"}}]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["A town hall with our longest-standing fans?", "The advisory group wants an evening", "A Q&A night with our full-season accounts"],
   preview:["Our full-season fans' advisory group asked for an evening with you…", "A town hall tonight, with you…"],
   yesLabel:["I'll Be There", "Hold the Town Hall", "Take Their Questions"],
   noLabel:["Mail Them a Note", "A Note From Me Instead", "Not Tonight: a Note"],
   yesMsg:["It ran long, and they left happy. Renewal calls start in two days.", "Tough questions, honest answers. The room liked it."],
   noMsg:["The note goes out tomorrow.", "A note from you, in every account's mailbox."],
   autoResolve:'no',_weight:0.9,type:'normal',tag:'MARKETING',sender:'Ticket Office',avatar:'🎟️',
   _offDayAtHome:true,_minGames:20,_repeat:{gapDays:40,max:1},_offDayBy:13,
   yesEffect:{atmo:1,gate:{price:0,fill:0.02,homeGames:3}},noEffect:{},_followup: { on: 'yes', chance: 0.25, delayMin: 0.5, delayMax: 1.5, backfire: true, learn: 0.5 }},   /* r397 §122.295 the hard questions: a chance it goes badly */

  // The groundskeeper's off-day project: a fix done today (paid; the next rain costs less to get ready for), or wait.
  {id:'od_field_project', from:"dept:grounds", _gmReason:'ballpark',
   parts:{
     open:["A day with no game is the chance I've been waiting for.", "No game, no batting practice: I finally have a day to work.", "Today's open, and I have a project that needs a full day."],
     ask:["What I have in mind: {od_field_job}, start to finish by dark.", "The job: {od_field_job}. Twelve hours and it's done.", "I want to {od_field_job} while nobody needs the grass."],
     stakes:["It's {misc_cost_xs}. Once it's done, getting ready for the next storm costs less; put off, the problem grows.", "{misc_cost_xs} in labor and materials, and the next rain is cheaper to prepare for.", "It runs {misc_cost_xs}, and it pays back the next time a storm is on the radar."],
     close:["Or I hold it for when we're away.", "Or it waits until the club is out of town.", {"text":"I'd really like to get it done.","when":{"tone":"warm"}}, {"text":"Yes or no.","when":{"tone":"cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A project for the empty day", "One day of real work?", "Today: a job on the grass"],
   preview:["A day with no game is the chance I've been waiting for…", "I finally have a day to work…"],
   yesLabel:["Do It Today ({misc_cost_xs})", "Get It Done ({misc_cost_xs})", "Go Ahead ({misc_cost_xs})"],
   noLabel:["Hold It for Later", "Not Today", "It Can Wait"],
   yesMsg:["We start at seven. Done by dark.", "Finished by sundown. You'll see the difference."],
   noMsg:["It'll wait until we're away.", "Later, then."], _promise:{no:{kind:'outcome',afterDays:[7,25],params:{key:'od_field_project'}}},
   autoResolve:'no',_weight:0.8,type:'normal',tag:'OPERATIONS',sender:'Head Groundskeeper',avatar:'🌱',
   _offDayAtHome:true,_minGames:15,_repeat:{gapDays:35,max:2},_offDayBy:10,
   onYes:'field_project',_budgetCost:'misc_cost_xs',yesEffect:{},noEffect:{}},

  // A sponsor's charity golf day: the GM and two players (the sponsor warmer; the players' day off spent), or a signed item.
  {id:'od_charity_golf', from:"dept:partnerships", _gmReason:'relations', party:'bank', partyAsk:'request', partyMoment:{ yes:'the charity golf day' },
   partyW:{ yes:1.5, no:0.5, ignored:-0.5 },
   parts:{ last: [{ text: " Last year a comment on the course ended up in their newsletter.", when: { againWent: 'bad' } }, { text: " Last year they renewed early, and bigger.", when: { againWent: 'good' } }], 
     open:["{golf_sponsor} is holding its charity golf day this afternoon, and they called.", "{golf_sponsor}'s charity outing is today, and we have an invitation.", "Today is {golf_sponsor}'s charity golf tournament, for the children's hospital."],
     ask:["They'd like you in a foursome, and two of our players to hit with donors on the first tee.", "The ask: you, plus two players for an hour at the first tee with the donors.", "They want you to play, and a couple of our players to sign and hit a few with the donors."],
     stakes:["The sponsor will remember it, and the two players give up part of their day off.", "It's goodwill with a sponsor we'd like to keep, at the cost of two players' afternoon.", "Sponsors notice who shows up. The players would rather rest."],
     close:["Or we send a signed bat for the auction.", "Otherwise, a signed jersey for their auction.", "If not, a signed item for the raffle."]},
   body:"{@open}{@last} {@ask} {@stakes} {@close}",
   subject:["{golf_sponsor}'s charity golf day", "A golf invitation from {golf_sponsor}", "Charity golf this afternoon"],
   preview:["{golf_sponsor} is holding its charity golf day…", "An invitation to the charity outing…"],
   yesLabel:["We'll Be There", "Tee It Up", "Send Two Players and Me"],
   noLabel:["Send a Signed Bat", "A Signed Jersey Instead", "Something for the Auction"],
   yesMsg:["A long afternoon and a happy sponsor. The players were good sports.", "We played, they raised a lot, and the sponsor noticed."],
   noMsg:["The bat is signed and on its way.", "A signed jersey went over this morning."],
   autoResolve:'no',_weight:0.8,type:'normal',tag:'MARKETING',sender:'Partnerships',avatar:'⛳',
   _offDayAtHome:true,_minGames:15,_repeat:{gapDays:45,max:1},_offDayBy:12,
   _followup: { on: 'yes', delayMin: 1, delayMax: 5 },   /* r407 §122.305 luck both ways (cards-backfire.js) */
    yesEffect:{morale:-1,atmo:1},noEffect:{}},
];

export const ROAD_POOL = [

  {id:'rd1',
   // r308 §122.202 in versions. r318 §122.214–215 the line: who plays is the GM's (the lineup); the order and the
   // positioning are the manager's, so the ask is only which bats play the series.
   from:"staff:benchCoach", _gmReason:'roster',
   parts:{"open": ["The park in {road_city} plays {park_quirk}.", "{road_city}'s park plays {park_quirk}, and it changes how the game goes there.", "We're in {road_city}, where the park plays {park_quirk}."], "ask": ["For this series, I'd put a bat or two in the lineup who suit this park better.", "I'd swap one or two hitters into the lineup for the series, ones who suit this park.", "I want a couple of different hitters in the lineup this series, picked for how this park plays."], "stakes": ["It squeezes a little more out of the series, but a couple of regulars will lose at-bats and notice.", "We'd get a little more out of the park; a couple of regulars would lose at-bats, and they'd notice.", "It's an edge, a small one, and it costs a couple of regulars some at-bats."], "close": ["Or we play our lineup and let the park be the park.", "Or we stick with our lineup and let the park be what it is.", {"text": "Or we play our lineup, and I'm fine with that too.", "when": {"tone": "warm"}}, {"text": "Or we play our lineup; that's fine too.", "when": {"tone": "warm"}}, {"text": "Or we play our lineup.", "when": {"tone": "cool"}}, {"text": "Or we don't.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["How the park in {road_city} plays", "Lineup changes for {road_city}?", "The park in {road_city}"],
   preview:["The park in {road_city} plays {park_quirk}…", "{road_city}'s park plays {park_quirk}…"],
   yesMsg:["The lineup is set for the park.", "Changed for the park."],
   noMsg:["Our lineup, our game.", "We play it straight."],autoResolve:'no',_weight:1.0,type:'normal',tag:'COACHING',sender:'{bench_coach_name} (Bench Coach)',avatar:'💬',
   _requiresAway:true,_repeat:{gapDays:10,max:4},
   yesLabel:'Change It for This Park',noLabel:'Keep Our Lineup',
   onYes:'park_lineup',   // r364 §122.265 one or two bench bats who suit the park start the series; the lineup goes back after
   yesEffect:{},noEffect:{morale:1},
   },
  {id:'rd2',_retired:true,_retiredWhy:'merged into ag_media_win road angle (§122.195)',autoResolve:'no',_weight:0.8,type:'normal',tag:'MARKETING',sender:'PR Dept.',avatar:'📣',
   _requiresRoad:true,_oncePerSeries:true,_repeat:{gapDays:14,max:3},
   subject:"The morning show in {road_city}",
   preview:"The morning show in {road_city} wants {leader_player_name} live…",
   body:"The morning show in {road_city} wants {leader_player_name} live tomorrow. It's good for the club's name around the league, and the hosts are friendly. It's also an early call on a road day, and the manager would rather the players rest.",
   yesLabel:'Book the Interview',noLabel:'Decline Politely',
   yesEffect:{atmo:2,morale:-1},noEffect:{},
   yesMsg:"Booked. A car picks {leader_player_name} up at six.",noMsg:"Declined. They were gracious about it."},

  {id:'rd3',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:travel",
   parts:{"open": ["{hometown_player_name} grew up near {road_city}, and about forty family and friends want to come to the series.", "We're near {hometown_player_name}'s hometown, and about forty family and friends are hoping to see the series.", "{road_city} is home for {hometown_player_name}: about forty family and friends want to come out."], "ask": ["We can hold a block of seats behind our dugout and set up a visit on the field after batting practice — {misc_cost_xs}.", "For {misc_cost_xs}, we'd hold seats behind our dugout and bring them onto the field after batting practice.", "We'd like to hold a block behind our dugout and arrange a field visit after BP, {misc_cost_xs} in all."], "stakes": ["Or we leave them to find their own tickets, which is what most clubs do.", "Most clubs leave the family to find their own tickets.", "Leaving them to buy their own is what most clubs do."], "close": ["Shall we?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{hometown_player_name}'s family in {road_city}", "Family in the stands for {hometown_player_name}", "A hometown series for {hometown_player_name}"],
   preview:["{hometown_player_name} grew up near {road_city}…", "About forty family and friends want to come…"],
   yesMsg:["Seats held, and the field visit is set.", "The seats are held, and the field visit is on."],
   noMsg:["They'll find their own seats.", "They'll get their own tickets."],autoResolve:'no',_weight:1.2,type:'good',tag:'CULTURE',sender:'Travel Coordinator',avatar:'✈️',
   _requiresAway:true,_requiresHometown:true,_oncePerSeries:true,_repeat:{gapDays:10,max:3},
   yesLabel:'Hold the Seats',noLabel:'Leave It to Them',
   yesEffect:{morale:1},noEffect:{},
   _relYes:{ht_pl:3},_relNo:{ht_pl:-1},_budgetCost:'misc_cost_xs'},

  // r303 §122.195 one message for a long trip wearing on the club (bg8, the manager's team dinner, merged in)
  {id:'rd4',from:'dept:travel',autoResolve:'no',_weight:1.1,type:'normal',tag:'OPERATIONS',sender:'Travel Coordinator',avatar:'✈️',
   _minConsecutiveRoadGames:5,_oncePerRoadTrip:true,_repeat:{gapDays:20,max:3},
   parts: {
     open: [
       'We\'re deep into this trip, and it shows: late check-ins, early flights, the same hotel food.',
       'The manager says the group is fraying a little. Nothing serious, but the routine is wearing on them.',
       'This trip is long, and the clubhouse feels it. The energy on the bus has gone flat.',
     ],
     ask: [
       'We can upgrade the rest of it for {misc_cost_sm}: later departures, a better hotel in the next city, a team dinner each night.',
       'For {misc_cost_sm} we\'d reset it: a team dinner, not about baseball, and a better hotel for the last stop.',
       'We\'d like {misc_cost_sm} to make the rest of the trip easier: later flights, better rooms, a night out together.',
     ],
     stakes: [
       'Or we keep the plan we have, and they push through.',
       'It\'s money spent on comfort, and the players notice when the club does it.',
       'Holding the plan saves the money. A worn-out club plays like one.',
     ],
     close: ['Do we upgrade it?', 'Your call.', 'Let us know before the next flight.'],
   },
   subject: ['The trip is wearing on them', 'A long road trip', 'Resetting the trip'],
   preview: ['We\'re deep into this trip, and it shows…', 'The group is fraying a little…'],
   body:'{@open} {@ask} {@stakes} {@close}',
   yesLabel:['Upgrade the trip','Reset the energy','Spend it'],noLabel:['Keep the plan','Push through','Not this trip'],
   yesEffect:{morale:3},noEffect:{morale:-2},
   yesMsg:['Upgraded. The players noticed.','The dinner was exactly what they needed.'],noMsg:['Same plan. A few more days.','They\'ll push through.'],
   _budgetCost:'misc_cost_sm'},

  // r303 §122.195 one message for a hotel problem on the road (bg3, the travel day's rooms, merged in)
  {id:'rd5',from:'dept:travel',autoResolve:'no',_weight:0.9,type:'urgent',tag:'OPERATIONS',sender:'Travel Coordinator',avatar:'✈️',
   _requiresRoad:true,_oncePerSeries:true,_repeat:{gapDays:20,max:2},
   parts: {
     open: [
       'The hotel in {road_city} booked a convention on our floors, and the halls were loud until two in the morning.',
       'The hotel in {road_city} has a reservation error: half our rooms won\'t be ready until late afternoon.',
       'The air conditioning is out on two of our floors at the hotel in {road_city}.',
       'The hotel in {road_city} put a wedding party on our floors, and nobody slept much.',
     ],
     ask: [
       'We can move the team to another hotel across town today for {misc_cost_xs}, with a longer ride to the ballpark.',
       'For {misc_cost_xs} we can fix it today: another hotel, or a later arrival so everyone walks into a ready room.',
       'We\'d spend {misc_cost_xs} to get everyone into rooms that work, even if it means a longer bus ride.',
     ],
     stakes: [
       'Or we ask the hotel to make it right and hope it settles down.',
       'Staying put saves the money, but tired players play tired.',
       'The players will notice either way: the money, or the lost sleep.',
     ],
     close: ['Do we move?', 'Your call.', 'We need an answer this morning.'],
   },
   subject: ['A problem at the hotel in {road_city}', 'The hotel in {road_city}', 'Road trip: a hotel problem'],
   preview: ['A problem at the hotel in {road_city}…', 'The hotel in {road_city}…'],
   body:'{@open} {@ask} {@stakes} {@close}',
   yesLabel:['Move the team','Fix it today','Spend it'],noLabel:['Stay put','Make do','Ask the hotel instead'],
   yesEffect:{morale:2},noEffect:{morale:-2},
   yesMsg:['Moving this afternoon. Bags will be in the rooms before you are.','Fixed. Everyone has a room that works.'],
   noMsg:['Staying. The hotel promised to make it right.','We made do. A few players were up late.'],
   _budgetCost:'misc_cost_xs'},

  {id:'rd6',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:equipment",
   parts:{"open": ["The visitors' clubhouse in {road_city} is the smallest in the league — no batting cage of its own, and the hot water gives out by the fifth inning.", "The visiting clubhouse in {road_city} is tiny: no cage, and the hot water runs out by the fifth.", "{road_city}'s visitors' clubhouse is the worst in the league: no batting cage, and the hot water doesn't last."], "ask": ["We can rent a cage at a training center nearby for the hitters' early work — {misc_cost_xs}.", "For {misc_cost_xs} we'd rent a cage at a training center nearby for early hitting.", "There's a training center nearby; a cage for the hitters' early work is {misc_cost_xs}."], "stakes": ["Or we make do, like every other visiting club.", "Every other visiting club makes do.", "Making do is what everyone else does here."], "close": ["Do we rent it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The visitors' clubhouse in {road_city}", "No cage in {road_city}", "A cage for {road_city}?"],
   preview:["The visitors' clubhouse here is the smallest in the league…", "No batting cage in the visitors' clubhouse…"],
   yesMsg:["Cage rented. The van leaves at one.", "The cage is ours; the van goes at one."],
   noMsg:["Making do.", "We'll make do."],autoResolve:'no',_weight:0.7,type:'normal',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧢',
   _requiresAway:true,_repeat:{gapDays:30,max:2},
   yesLabel:'Rent the Cage',noLabel:'Make Do',
   yesEffect:{morale:1},noEffect:{morale:-1},
   _budgetCost:'misc_cost_xs'},

  {id:'rd7', _retired:true, _retiredWhy:'r318 §122.214–215: a curfew is the manager\'s (small clubhouse matters); no GM angle',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["A few of the players have plans in {road_city} tonight, and it's the kind of town where a night out turns into a late one.", "Some of the players are heading out in {road_city} tonight, and nights out here run late.", "{road_city} on a free night: a few of the players have plans, and this town keeps them out late."], "ask": ["I can set a curfew — midnight, rooms checked — and we'll be sharper tomorrow.", "I'd like to set a midnight curfew, with rooms checked, so we're sharp tomorrow.", "A curfew at midnight, rooms checked, would keep us sharp tomorrow."], "stakes": ["They'll grumble, and the veterans don't like being treated like kids.", "They won't like it, and the veterans hate being treated like kids.", "The veterans will take it as an insult, and everyone will grumble."], "close": ["Or we trust them.", "Or we trust them to be smart.", {"text": "Or we trust them. I'd understand that call.", "when": {"tone": "warm"}}, {"text": "Or we trust them; I'm comfortable with that too.", "when": {"tone": "warm"}}, {"text": "Or we trust them.", "when": {"tone": "cool"}}, {"text": "Your call.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A curfew in {road_city}?", "A night out in {road_city}", "Curfew tonight?"],
   preview:["A few of the players have plans in {road_city} tonight…", "Some of the players are heading out tonight…"],
   yesMsg:["Curfew's set. Rooms get checked at midnight.", "Midnight curfew; I'll check the rooms myself."],
   noMsg:["No curfew. I told them not to make me regret it.", "No curfew. They know what's expected."],autoResolve:'no',_weight:1.0,type:'normal',tag:'DISCIPLINE',sender:'{manager_name} (Manager)',avatar:'🌙',
   _requiresRoad:true,_minConsecutiveRoadGames:1,_oncePerRoadTrip:true,_repeat:{gapDays:14,max:3},
   yesLabel:'Set a Curfew',noLabel:'Trust Them',
   yesEffect:{morale:-1},noEffect:{morale:2},
   },

  {id:'rd8', _retired: true, _retiredWhy: 'merged into ag_charity_visit, its road angle (§122.221)',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{"open": ["The children's hospital in {road_city} asked whether a few of our players could visit tomorrow morning.", "A request from the children's hospital in {road_city}: a visit from a few of our players tomorrow morning.", "{road_city}'s children's hospital wrote to ask for a few players tomorrow morning."], "ask": ["It isn't our city, and nobody would blame us for saying no — but a club that shows up on the road gets noticed around the league.", "It isn't our city, and no one would fault a no, but clubs that show up on the road get noticed.", "Nobody expects it of a visiting club, which is exactly why it gets noticed around the league."], "stakes": ["It's an early morning before a night game.", "It means an early morning before a night game.", "The players would be up early before a night game."], "close": ["Shall we send a few players?", "Should we ask for volunteers?", "Do we go?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A hospital visit in {road_city}", "The children's hospital in {road_city}", "A visit in {road_city}?"],
   preview:["The children's hospital in {road_city} asked whether a few players could visit…", "A request from the children's hospital…"],
   yesMsg:["Four players signed up, and the visit is set.", "Four volunteers already."],   // (r338 §122.239 no pictures promised)
   noMsg:["We passed this time.", "Not this trip."],autoResolve:'no',_weight:0.8,type:'good',tag:'MARKETING',sender:'Community Relations',avatar:'🤝',
   _requiresRoad:true,_minConsecutiveRoadGames:1,_repeat:{gapDays:20,max:2},
   yesLabel:'Send a Few Players',noLabel:'Not This Trip',
   yesEffect:{atmo:2,morale:-1},noEffect:{},
   },

  // ── the road's news ──
  {id:'rdn1',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["A few hundred of our fans made the trip to {road_city} — you'll see them behind our dugout.", "Our fans traveled: a few hundred of them are in {road_city}, behind our dugout.", "There's a section of our fans in {road_city} tonight, a few hundred, right behind our dugout."], "more": ["The players have noticed; a couple of them plan to toss balls into the section before the game.", "The players noticed, and a couple of them will toss balls into the section before the game.", "The clubhouse knows. A few of the players are going over before the game."]},
   body:"{@open} {@more}",
   subject:["Our fans in {road_city}", "A section of our own in {road_city}", "Fans on the road"],
   preview:["A few hundred of our fans made the trip…", "Our fans traveled to {road_city}…"],autoResolve:'skip',_weight:0.7,type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'📣',
   _requiresRoad:true,_gameWithinH:30,_oncePerSeries:true,_repeat:{gapDays:20,max:2},_result:true,_gmReason:'fans',_noRec:true,   // r330 §122.231 a meetup for them (r443 §122.343 only with the game close)
   yesLabel:['A Meetup After the Game ({misc_cost_xs})', 'Buy Their Section a Round ({misc_cost_xs})', 'Something for Them From the Club ({misc_cost_xs})'],
   noLabel:['The Players Going Over Is Plenty', 'Just the Wave From the Dugout', 'Leave It to the Players'],
   yesMsg:['Set: a meetup by the visitors\' gate after the game.', 'Done. Their section gets a round on the club.'],
   noMsg:['The players will go over before the game.', 'A wave and some baseballs; they\'ll love it.'],
   yesEffect:{atmo:2},noEffect:{atmo:1},_budgetCost:'misc_cost_xs'},

  {id:'rdn2',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The paper in {road_city} ran a long piece on {active_hitter_name} this morning — the swing, the road here, what the other clubs think.", "{active_hitter_name} got the long-feature treatment in the {road_city} paper this morning.", "This morning's paper in {road_city} has a big piece on {active_hitter_name}: the swing, the path, what rivals say."], "more": ["It's a good read, and a flattering one. We've sent it around.", "It's flattering, and well done. We've passed it around.", "A good, kind piece. It's going around the clubhouse."]},
   body:"{@open} {@more}",
   subject:["A profile in the {road_city} paper", "{active_hitter_name} in the {road_city} paper", "A feature on {active_hitter_name}"],
   preview:["The paper in {road_city} ran a long piece this morning…", "A long piece on {active_hitter_name} this morning…"],autoResolve:'skip',_weight:0.6,type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'📰',
   _requiresRoad:true,_oncePerSeries:true,_repeat:{gapDays:30,max:2},_result:true,_gmReason:'press',_noRec:true,   // r330 §122.231 for the player, or for the fans
   yesLabel:['Frame It for {active_hitter_name}', 'A Copy for {active_hitter_name}\'s Locker', 'Have It Framed'],
   noLabel:['Share It With the Fans', 'Post It on Our Channels', 'Put It in the Newsletter'],
   yesMsg:['It\'ll be framed and hanging by the next homestand.', 'Framed, for the locker. They were touched.'],
   noMsg:['It\'s on our channels. The fans are sharing it.', 'In the newsletter and online.'],
   yesEffect:{morale:1},noEffect:{atmo:1}},

  // ── the ballpark while we're away (one booking a road trip; how it went comes when we're home) ──
  // rv1: Concert/large event — can recur with cooldown, each resolves different tokens
  {id:'rv1', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'no',_weight:0.85,type:'good',tag:'REVENUE',sender:'Partnerships',relay:"{road_event_promoter}",avatar:'🎤',
   _requiresRoadAhead:3,_parkEvent:true,_requeueOnNo:false,_requeueCooldown:20,
   subject:"{road_event_type} at the ballpark while we're on the road?",
   preview:"{road_event_promoter} wants the ballpark for {road_event_type}…",
   body:"{road_event_promoter} called us about using the ballpark for {road_event_type} while we're on the road. The revenue is real ({rev_amount}), and the event would put the ballpark at the center of town for a night. The catch: lighting towers in the outfield, and a teardown that runs right up to our first home game back. Passing protects the field, which the players will appreciate, but the people who wanted the event will be let down.",
   yesLabel:'Book it — take the revenue',noLabel:'Protect the field — pass',
   yesEffect:{atmo:5},noEffect:{atmo:-3,morale:2},
   yesMsg:"Event booked. The grounds crew has its window. The first game back will be the test.",
   noMsg:"Passed. The grounds crew appreciates it. The players quietly do too.",
   _revenueToken:'rev_amount',onYes:'park_event',_outcomes:[['rv1_field_condition',0.3],['rv1_good',0.7]],
   _oncePerSeason:false},

  // rv2: Youth tournament — once per season, full vs field-only access tradeoff
  {id:'rv2', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'yes',_weight:0.8,type:'good',tag:'REVENUE',sender:"{tournament_org}",avatar:'⚾',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"Using your ballpark while you're on the road",
   preview:"We'd love to bring our tournament to your ballpark…",
   body:"We'd love to bring {tournament_org} to your ballpark while you're on the road — with full access, including the home clubhouse. Seeing a real big-league locker room is the centerpiece for these kids; it's why families drive hours to come. We'd pay more for full access. Field-only would be a lower fee, but honestly, if it's field-only we'll look for another venue.",
   yesLabel:'Full access including clubhouse',noLabel:'Field only — clubhouse stays closed',
   yesEffect:{atmo:6,morale:3},noEffect:{atmo:3,morale:1},
   yesMsg:"Thank you! The kids are going to remember this. We'll take good care of the place.",
   noMsg:"Field-only, then. We're disappointed, but we understand.",
   _revenueToken:'rev_amount',_rawBudgetCostNo:15,onYes:'park_event',_outcomes:[['rv2_clubhouse_issue',0.2],['rv2_good',0.8]]},

  // rv3: University/college game — once per season, revenue vs brand identity tradeoff
  {id:'rv3', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */ _promise:{yes:{kind:'college_look',when:'fa_opens'}},autoResolve:'no',_weight:0.75,type:'good',tag:'REVENUE',sender:'Community Relations',avatar:'🏫',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"{university_name} wants to host {university_game} here",
   preview:"{university_name} has a capacity problem for {university_game}…",
   body:"{university_name} has a capacity problem for {university_game} and wants to move it to our ballpark while we're on the road. The facility fee is fair. The complication: their athletic department wants full co-branding — their colors on every scoreboard surface and their signage for the day — and marketing is worried about diluting our identity. Hosting brings the revenue and the goodwill, and our scouts get an up-close look at the players: one of them will turn up in this winter's free-agent class, and we'll know that player better than anyone. Passing protects the brand.",
   yesLabel:'Host the game — open the ballpark',noLabel:'Pass — protect the brand',
   yesEffect:{atmo:4,morale:1},noEffect:{atmo:-2},
   yesMsg:"Game confirmed, co-branding agreed. Our scouts will be watching.",
   noMsg:"Passed. They'll find another venue; the scouts will track the player another way.",
   _revenueToken:'rev_amount',onYes:'park_event',_outcomes:[['rv3_good',1]]},

  // rv4: Corporate rental — requeues with cooldown, each resolves different corp/controversy
  {id:'rv4', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'no',_weight:0.8,type:'normal',tag:'REVENUE',sender:'Partnerships',avatar:'💼',
   _requiresRoadAhead:3,_parkEvent:true,_requeueCooldown:15,_oncePerSeason:false,
   subject:"{corp_event_name} wants to rent the ballpark",
   preview:"{corp_event_name} wants the venue for {corp_event_type}…",
   body:"{corp_event_name} wants to rent the whole ballpark for {corp_event_type} while we're on the road. No field use, no risk to the playing surface, and the best revenue of any non-game event ({rev_amount}). The contract includes full scoreboard and signage branding for the day — and {corp_event_name} has been associated with {corp_controversy}. Taking it is pure revenue. Passing leaves the money on the table and earns a little respect from the fans and the clubhouse.",
   yesLabel:'Take the rental — revenue is revenue',noLabel:'Pass — not the right partner',
   yesEffect:{},noEffect:{atmo:2,morale:1},
   yesMsg:"Rental confirmed. The ballpark is theirs for the day; the money's in the bank.",
   noMsg:"Passed. Some partners are not worth it.",
   _revenueToken:'rev_amount',onYes:'park_event',_outcomes:[['rv4_good',0.7],['rv4_press',0.3]]},

  // rv6: a music festival — the most money, the most wear
  {id:'rv6', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'no',_weight:0.85,type:'good',tag:'REVENUE',sender:'Partnerships',avatar:'🎶',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"A music festival at the ballpark while we're away",
   preview:"A festival company wants the ballpark for a weekend…",
   body:"A festival company wants the ballpark for a two-day music festival while we're on the road — {event_rev_lg} for the weekend, and it would be the biggest thing in town. Two stages go up in the outfield. The grounds crew's warning: two days of crowds on the grass is two days of crowds on the grass.",
   yesLabel:'Book the Festival',noLabel:'Protect the Field',
   yesEffect:{atmo:3},noEffect:{morale:1},
   yesMsg:"Booked. The stages go up the day after we leave.",noMsg:"Passed. The grounds crew is relieved.",
   _revenueToken:'event_rev_lg',onYes:'park_event',_outcomes:[['rv6_damage',0.45],['rv6_good',0.4],['rv6_noise',0.15]]},

  // rv7: the state high school championship
  {id:'rv7', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */ party:'schools', partyMoment:{ no:'the championship you wouldn\'t host' },  /* r298 §122.185 memory */autoResolve:'no',_weight:0.85,type:'good',tag:'MARKETING',sender:'Community Relations',avatar:'🏆',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"The high school championship, at our ballpark?",
   preview:"The state high school association wants to play its final here…",
   body:"The state high school association wants to play its championship game at our ballpark while we're on the road. The fee is modest ({event_rev_sm}), but it's a day the players and their towns will remember, and plenty of them grew up rooting for us. The mound and the infield get a full day of use.",
   yesLabel:'Host the Final',noLabel:'Not This Year',
   yesEffect:{atmo:3},noEffect:{atmo:-1},
   yesMsg:"Hosting. The association is thrilled.",noMsg:"Passed. They'll play it at the university.",
   _revenueToken:'event_rev_sm',onYes:'park_event',_outcomes:[['rv7_good',0.85],['rv7_mound',0.15]]},

  // rv8: a film shoot
  {id:'rv8', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'no',_weight:0.75,type:'good',tag:'REVENUE',sender:'Partnerships',avatar:'🎬',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"A film shoot at the ballpark",
   preview:"A film production wants to shoot a baseball scene here…",
   body:"A film production wants to shoot a baseball scene at the ballpark while we're away — {event_rev_lg} for three days. They'd bring their own crew, their own lights and a lot of trucks, and they'd want our logos covered for some of the shots. It's money and a little fame. It's also three days of people who don't know a ballpark moving heavy equipment around one.",
   yesLabel:'Sign the Contract',noLabel:'Pass',
   yesEffect:{atmo:2},noEffect:{},
   yesMsg:"Signed. Lights, camera, and a lot of trucks.",noMsg:"Passed. They'll find another park.",
   _revenueToken:'event_rev_lg',onYes:'park_event',_outcomes:[['rv8_good',0.5],['rv8_wall',0.3],['rv8_overstay',0.2]]},

  // rv9: a charity run
  {id:'rv9', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */ party:'charity', partyMoment:{ no:'the charity run you turned away' },  /* r298 §122.185 memory */autoResolve:'no',_weight:0.8,type:'good',tag:'MARKETING',sender:'Community Relations',avatar:'🏃',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"A charity run that finishes at home plate",
   preview:"A local charity wants its 5K to finish inside the ballpark…",
   body:"A local charity wants its 5K to finish inside the ballpark — runners on the warning track, families in the stands, the finish line at home plate. The fee is small ({event_rev_sm}); it's mostly goodwill. A few thousand runners on the warning track will chew it up some.",
   yesLabel:'Open the Gates',noLabel:'Not This Time',
   yesEffect:{atmo:4},noEffect:{atmo:-2},
   yesMsg:"The finish line goes in at home plate.",noMsg:"We passed. They'll finish at the park downtown.",
   _revenueToken:'event_rev_sm',onYes:'park_event',_outcomes:[['rv9_good',0.8],['rv9_track',0.2]]},

  // rv10: the city's fireworks
  {id:'rv10', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */ party:'city', partyMoment:{ yes:'the fireworks show', no:'the fireworks show you passed on' },  /* r298 §122.185 memory */autoResolve:'no',_weight:0.8,type:'good',tag:'REVENUE',sender:'Partnerships',avatar:'🎆',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"The city's fireworks show, at the ballpark",
   preview:"The city wants to hold its fireworks show here…",
   body:"The city wants to hold its fireworks show at the ballpark while we're on the road — {rev_amount}, the concourse open, and a crowd full of people who have never been to a game. The launch site would be in center field. Fireworks leave debris, and now and then a scorch mark.",
   yesLabel:'Host the Show',noLabel:'Pass',
   yesEffect:{atmo:3},noEffect:{atmo:-2},
   yesMsg:"Hosting. The launch crew arrives the day after we leave.",noMsg:"Passed. The show moves to the riverfront.",
   _revenueToken:'rev_amount',onYes:'park_event',_outcomes:[['rv10_good',0.6],['rv10_scorch',0.4]]},

  // rv11: a wedding at home plate
  {id:'rv11', _retired:true, /* r300 §122.189 now an event in the calendar (data/cards-events.js) */autoResolve:'no',_weight:0.7,type:'good',tag:'REVENUE',sender:'Partnerships',avatar:'💍',
   _requiresRoadAhead:3,_parkEvent:true,_oncePerSeason:true,
   subject:"A wedding at home plate",
   preview:"Two longtime season-ticket holders want to get married here…",
   body:"Two longtime season-ticket holders want to get married at home plate while we're away, with dinner for two hundred on the field. They'd pay {event_rev_sm}, and they'd tell everybody. A party on the infield is still a party on the infield.",
   yesLabel:'Say Yes',noLabel:'Decline Kindly',
   yesEffect:{atmo:2},noEffect:{atmo:-1},
   yesMsg:"Yes. They cried on the phone.",noMsg:"Declined. They were gracious about it.",
   _revenueToken:'event_rev_sm',onYes:'park_event',_outcomes:[['rv11_good',0.8],['rv11_grass',0.2]]},
];

const news = (id, sender, avatar, subject, body, extra = {}) => ({ type: 'park', card: {
  id, autoResolve: 'yes', type: 'normal', tag: 'OPERATIONS', sender, avatar, subject,
  preview: body.split(/(?<=[.!?])\s/)[0], body, yesLabel: 'Understood', noLabel: 'Understood', _toastOnly: true,
  yesEffect: {}, noEffect: {}, ...extra } });
// r256 §122.135 `note`: what the groundskeeper says about it afterwards (their field report), { yes, no, open, days }
const repair = (id, subject, body, yesLabel, noLabel, noEffect, yesMsg, noMsg, note) => ({ type: 'park', card: {
  id, autoResolve: 'no', type: 'urgent', tag: 'FACILITIES', sender: 'Head Groundskeeper', avatar: '🌱', subject,
  preview: body.split(/(?<=[.!?])\s/)[0], body, yesLabel, noLabel, yesEffect: {}, noEffect, yesMsg, noMsg,
  _budgetCost: 'repair_cost', ...(note ? { _fieldNote: note } : {}) } });

export const AWAY_FOLLOWUPS = [
  news('rv1_good', 'Partnerships', '🎤', 'The event went off cleanly',
    'The event went off without a problem, and the teardown finished with hours to spare. The promoter wants to come back.', { yesEffect: { atmo: 1 }, noEffect: { atmo: 1 } }),
  news('rv2_good', 'Community Relations', '⚾', 'The tournament, and the clubhouse',
    'The youth tournament wrapped up, and the clubhouse came back spotless — the coaches had the players clean it themselves. A few of the families have already bought tickets for the homestand.', { yesEffect: { atmo: 1 }, noEffect: { atmo: 1 } }),
  news('rv3_good', 'Community Relations', '🏫', 'The college game drew a full house',
    'The college game drew a full house and a lot of new faces in our colors. Our scouts sat behind the plate the whole game, and their notes are in.'),
  news('rv4_good', 'Partnerships', '💼', 'The rental went off quietly',
    'The rental went off quietly. The money is in, and nobody outside the building seemed to notice the signage.'),
  news('rv4_press', 'PR Dept.', '📰', 'A column about the rental',
    'A local columnist noticed whose name was on our scoreboard during the rental and wrote about it this morning. It\'s one column, and it will pass, but a few season-ticket holders have called.', { yesEffect: { atmo: -2 }, noEffect: { atmo: -2 } }),

  repair('rv6_damage', 'The festival tore up the outfield',
    'The festival is gone, and so is a good share of the outfield grass — the stages left two bare patches in left-center, and the crowds packed the rest down. We can resod the worst of it this morning for {repair_cost}, with batting practice moved to the cages. Or we paint the bare spots green and play on them, and the outfielders take their chances.',
    'Resod It', 'Play On It', { morale: -3 }, 'Resodding now. BP is in the cages.', 'Painted green. The outfielders are not thrilled.',
    { days: 5, yes: 'We resodded the outfield where the festival stages were.', no: 'The festival patches in left-center are painted, not fixed — the outfield plays rough there.', open: 'The festival tore up the outfield, and I\'m waiting on your word about resodding.' }),
  news('rv6_good', 'Partnerships', '🎶', 'The festival sold out',
    'The festival sold out both days. Bar sales came in high enough that our share added {event_bonus} on top of the fee, and the promoter is already asking about next summer. The grass held up better than anyone expected.', { _revenueToken: 'event_bonus', yesEffect: { atmo: 2 }, noEffect: { atmo: 2 } }),
  news('rv6_noise', 'Community Relations', '🎶', 'The neighbors and the festival',
    'The festival went off, but the neighbors were not happy — music until midnight both nights, and the city council heard about it. We\'ll smooth it over; it will take some time.', { yesEffect: { atmo: -2 }, noEffect: { atmo: -2 },
      party: 'neighbors', partyW: { yes: -1.5, no: -1.5, ignored: -1.5 }, partyMoment: { any: 'the festival noise' } }),   // r298 §122.185 memory

  news('rv7_good', 'Community Relations', '🏆', 'A walk-off at our home plate',
    'The championship game went to extra innings and ended on a walk-off. The winning school sent a signed ball and a team photo taken at our home plate; it\'s hanging in the concourse now.', { yesEffect: { atmo: 2 }, noEffect: { atmo: 2 },
      party: 'schools', partyW: { yes: 2, no: 2, ignored: 2 }, partyBig: true, partyMoment: { any: 'the state championship at our park' } }),   // r298 §122.185 memory
  repair('rv7_mound', 'The mound after the championship',
    'The championship game left the mound dug out in front of the rubber — their pitchers land in different spots than ours. We can rebuild the landing area this morning for {repair_cost}. Or we pack it and go, and our starter finds out about it in the first inning.',
    'Rebuild the Mound', 'Pack It and Go', { morale: -1 }, 'Rebuilding it now.', 'Packed. We\'ll see how it holds.',
    { days: 3, yes: 'We rebuilt the mound\'s landing area after the championship game.', no: 'The mound is still dug out in front of the rubber from the championship game.', open: 'The championship game dug out the mound, and I\'m waiting on your word about rebuilding it.' }),

  news('rv8_good', 'Partnerships', '🎬', 'The film crew wrapped',
    'The film crew wrapped on time and left the place cleaner than they found it. The director asked whether a few of our players would do a walk-on when the film comes out next summer. Everyone in the front office wants to be an extra.', { yesEffect: { atmo: 2 }, noEffect: { atmo: 2 } }),
  repair('rv8_wall', 'A dented panel in right field',
    'The film crew backed a lighting truck into the outfield wall in right — a dented panel and a seam that has come loose. We can have the panel replaced before first pitch for {repair_cost}. Or we pad over it for now, and balls off it will bounce oddly until the winter.',
    'Replace the Panel', 'Pad Over It', { morale: -1 }, 'A new panel goes in this morning.', 'Padded over. Expect a few strange bounces.',
    { days: 14, yes: 'The new panel is in the right-field wall.', no: 'The dented panel in right is padded over, and balls off it bounce oddly.', open: 'There\'s a dented panel in the right-field wall, and I\'m waiting on your word about replacing it.' }),
  news('rv8_overstay', 'Stadium Ops.', '🎬', 'The film crew ran over',
    'The film crew ran over by a day, and their trucks were still in the lot this morning. We charged them for the extra day, {event_bonus}, and the lot is clear now.', { _revenueToken: 'event_bonus', yesEffect: { morale: -1 }, noEffect: { morale: -1 } }),

  news('rv9_good', 'Community Relations', '🏃', 'The run raised more than they hoped',
    'The run raised more than the charity hoped, and the pictures of the finish line at home plate are everywhere this morning. The charity wants to make it a yearly thing.', { yesEffect: { atmo: 2 }, noEffect: { atmo: 2 },
      party: 'charity', partyW: { yes: 2, no: 2, ignored: 2 }, partyBig: true, partyMoment: { any: 'the run that finished at home plate' } }),   // r298 §122.185 memory
  repair('rv9_track', 'The warning track after the run',
    'A few thousand runners chewed up the warning track — it\'s loose and rutted in the corners. We can regrade it before batting practice for {repair_cost}. Or we rake it and live with it, and our outfielders will be feeling for the wall.',
    'Regrade the Track', 'Rake It and Play', { morale: -1 }, 'Regrading now.', 'Raked. The outfielders have been warned.',
    { days: 3, yes: 'We regraded the warning track after the run.', no: 'The warning track is still loose in the corners from the run.', open: 'The run chewed up the warning track, and I\'m waiting on your word about regrading it.' }),

  news('rv10_good', 'Partnerships', '🎆', 'The biggest crowd of the year',
    'The fireworks drew the biggest crowd the ballpark has had all year, and the concessions did well enough to add {event_bonus} to the fee. The crew had every bit of debris off the field by sunrise.', { _revenueToken: 'event_bonus', yesEffect: { atmo: 2 }, noEffect: { atmo: 2 } }),
  repair('rv10_scorch', 'Scorch marks in center field',
    'The fireworks left scorch marks in center field and debris in the warning track. We can cut out the burned sod and replace it this morning for {repair_cost}. Or we paint it and play, and center field will play hard in those spots.',
    'Replace the Sod', 'Paint It and Play', { morale: -2 }, 'New sod going in now.', 'Painted. Center field will play fast.',
    { days: 5, yes: 'The scorched sod in center field is replaced.', no: 'The painted spots in center field are playing hard.', open: 'The fireworks scorched center field, and I\'m waiting on your word about new sod.' }),

  news('rv11_good', 'Partnerships', '💍', 'The wedding at home plate',
    'The wedding went beautifully. The couple sent a photo of the two of them at home plate, and it\'s already the most-shared thing the club has posted this month.', { yesEffect: { atmo: 2 }, noEffect: { atmo: 2 } }),
  repair('rv11_grass', 'The infield after the wedding',
    'The wedding dinner left table marks in the infield grass and a few spots where the chairs sank in. We can roll and patch it this morning for {repair_cost}. Or we leave it, and a ground ball or two will take a funny hop.',
    'Roll and Patch It', 'Leave It', { morale: -1 }, 'Rolling it now.', 'Left as is. Watch the hops.',
    { days: 3, yes: 'We rolled and patched the infield after the wedding.', no: 'There are still a few soft spots in the infield grass from the wedding.', open: 'The wedding left marks in the infield grass, and I\'m waiting on your word about rolling it.' }),
];

// r300 §122.189 the ballpark's bookings are events in the calendar now (data/cards-events.js): their follow-ups retire with them
for (const e of AWAY_FOLLOWUPS) if (/^rv(1|2|3|4|6|7|8|9|10|11)_/.test(e?.card?.id || '')) e.card._retired = true;
