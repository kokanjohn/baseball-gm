/**
 * data/cards-emergency.js
 * r213 §122.91 After-hours emergencies: 2–4 a season, in the middle of the night, only when the situation would
 * really wake a GM. Each wants an answer before morning. Slept through, the staff handle it as best they can
 * (`autoResolve`: what they do), and sometimes that goes badly (`_staffBad`: the odds, what it costs, the words);
 * otherwise `_staffGood` says how it went. A real GM finds out about some things after the fact.
 *
 *   _situation  one of each a season, never the same version twice until the bank runs out
 *   _needs      'home' / 'away': only when our next game is at home / on the road
 *
 * Tokens resolve the way the pool's do. Card shape is the pool's (cards-pool.js).
 */

export const EMERGENCIES = Object.freeze([
  // ── A starter's partner in labor ──
  {id:'em_labor_a',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["Sorry for the hour. {active_sp_who} just called me: the baby is coming, weeks early, and {active_sp_who} wants to be on the first flight home.", "Sorry it's so late. {active_sp_who} just called: the baby is coming weeks early, and they want the first flight home.", "Late call, sorry. {active_sp_who}'s baby is coming, weeks early, and they want to fly home first thing."], "ask": ["That's a start we have to cover on no notice. I can tell {active_sp_who} to go and take the time.{role_note}", "We'd have to cover a start on no notice. I can tell them to go and take the time.{role_note}", "That leaves a start to cover with no notice. I can send them home to take the time.{role_note}"], "stakes": ["Or ask {active_sp_who} to make one more start and fly out right after.", "Or ask them to make one more start first and fly right after.", "Or ask for one more start, then the flight."], "close": ["Your call.", "What should I tell them?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_sp_who}'s partner is in labor", "A baby for {active_sp_who}, early", "{active_sp_who} wants to fly home"],
   preview:["Sorry for the hour. {active_sp_who} just called me…", "{active_sp_who}'s baby is coming…"],
   yesMsg:["{active_sp_who} is on the first flight. We'll figure out the start.", "On the first flight. We'll cover the start."],
   noMsg:["{active_sp_who} will make the start. It wasn't a happy phone call.", "They'll make the start. Not a happy call."],_situation:'labor',tag:'PERSONAL',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_sp_who}",avatar:'🍼',
   onYes:'personal_leave',onNo:'personal_leave',_leaveGamesYes:4,_leaveGamesNo:1,autoResolve:'yes',
   yesLabel:'Go — Take the Time',noLabel:'One More Start First',
   yesEffect:{morale:3},noEffect:{tired:1,morale:-4,manConf:-1},
   _staffGood:"No answer, so I sent {active_sp_who} home. The bullpen covered the start, and the clubhouse noticed we did right by a teammate.",
   _staffBad:{p:0.4,effect:{morale:-2,manConf:-1},msg:"No answer, so I sent {active_sp_who} home and patched the start together with relievers. It got away from us early. Some of the arms are still sore about how it was handled."}},

  {id:'em_labor_b',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["{active_hitter_name}'s partner went into labor about an hour ago, and {active_hitter_name} is already packing.", "About an hour ago {active_hitter_name}'s partner went into labor; {active_hitter_name} is packing.", "{active_hitter_name} is packing: their partner went into labor an hour ago."], "ask": ["I want to say take as long as you need.{role_note}", "I'd like to tell them to take as long as they need.{role_note}", "My instinct is to say take whatever time you need.{role_note}"], "stakes": ["The lineup takes a hit either way: the longer leave keeps {active_hitter_name} out most of the week, the short one has {active_hitter_name} back for the weekend series.", "Either way the lineup feels it: a longer leave is most of the week, a short one has them back for the weekend.", "We lose the bat either way, most of the week if it's long, until the weekend if it's short."], "close": ["Your call.", "What should I tell them?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} is headed to the hospital", "A baby on the way for {active_hitter_name}", "{active_hitter_name} is packing"],
   preview:["{active_hitter_name}'s partner went into labor about an hour ago…", "{active_hitter_name}'s partner is in labor…"],
   yesMsg:["{active_hitter_name} cried on the phone. Go, be a parent.", "They cried on the phone. Go be a parent."],
   noMsg:["{active_hitter_name} will be back for the weekend. Grateful for the time.", "Back for the weekend, and grateful."],_situation:'labor',tag:'PERSONAL',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_hitter_name}",avatar:'🍼',
   onYes:'personal_leave',onNo:'personal_leave',_leaveGamesYes:4,_leaveGamesNo:1,autoResolve:'yes',
   yesLabel:'Take As Long As Needed',noLabel:'Back for the Weekend',
   yesEffect:{morale:3},noEffect:{morale:1},
   _staffGood:"No answer, so I told {active_hitter_name} to go and take what's needed. Healthy baby, and a teammate who won't forget it.",
   _staffBad:{p:0.35,effect:{morale:-2},msg:"No answer, so I gave {active_hitter_name} the standard few days. Word got around that the front office didn't call back. That stung in the clubhouse."}},

  // ── Storm damage before a home game ──
  // r256 §122.135 a storm only on a night it stormed at our park (at least half an inch in the six hours before)
  {id:'em_storm_tarp',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:grounds",
   parts:{"open": ["The wind took the tarp off the infield about an hour ago and tore it in two places. The infield took on water.", "About an hour ago the wind ripped the tarp off the infield in two places, and the infield is wet.", "The storm tore the tarp off the infield an hour ago, and water got in."], "ask": ["An overnight crew with pumps and a rush tarp costs {misc_cost_sm}, and the field will be ready by first pitch.", "For {misc_cost_sm}, an overnight crew with pumps and a rush tarp has it ready by first pitch.", "An overnight crew, pumps and a new tarp: {misc_cost_sm}, and ready by first pitch."], "stakes": ["Without it, my morning crew does what it can, and the infield will play slow and soft.", "Otherwise the morning crew does its best, and the infield plays slow and soft.", "The morning crew alone can't fully fix it; the infield would play slow."], "close": ["Your call.", "What would you like?", {"text": "Either way, we'll do our best.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The storm tore the tarp", "The tarp is torn", "Water on the infield"],
   preview:["The wind took the tarp off the infield about an hour ago…", "The storm tore the tarp…"],
   yesMsg:["The crew is on the way. We'll have it ready.", "The crew is coming; it'll be ready."],
   noMsg:["The morning crew starts at dawn. We'll do our best.", "Dawn crew only; we'll do our best."],_situation:'storm',_needs:'home',_needsRain:{hours:6,inches:0.5},
   _fieldNote:{days:1,yes:"The overnight crew pumped out the infield after the storm took the tarp.",no:"The storm took the tarp, and the morning crew is working the infield back.",open:"The storm tore the tarp and the infield took on water; I need your call on the overnight crew."},tag:'OPERATIONS',type:'urgent',sender:'Head Groundskeeper',avatar:'⛈️',
   autoResolve:'no',_budgetCost:'misc_cost_sm',
   yesLabel:'Call In the Overnight Crew',noLabel:'Wait for the Morning Crew',
   yesEffect:{atmo:1},noEffect:{atmo:-2},
   _staffGood:"No answer, so I waited for the morning crew. We got lucky: the sun came out and the infield dried by first pitch.",
   _staffBad:{p:0.45,effect:{atmo:-3,ownerTrust:-1},msg:"No answer, so I waited for the morning crew. The infield played like mud. Two grounders took bad hops, and the owner's box noticed."}},

  {id:'em_storm_lights',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ops",
   parts:{"open": ["Lightning hit the left-field light tower, and half the bank is out.", "Half the left-field light bank is out: lightning hit the tower.", "The left-field light tower took a lightning strike, and half of it is dark."], "ask": ["An electrician on overtime tonight costs {misc_cost_sm} and has it fixed before the game.", "For {misc_cost_sm}, an overtime electrician fixes it tonight.", "{misc_cost_sm} gets an electrician tonight, and it's fixed before the game."], "stakes": ["The regular service call comes in the afternoon, and if it runs long, left field plays dim.", "Otherwise the regular call is in the afternoon, and if it runs long, left field is dim.", "The regular service comes tomorrow afternoon; a long job means a dim left field."], "close": ["Your call.", "Which way?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Lightning hit a light tower", "Half the left-field lights are out", "A lightning strike"],
   preview:["Lightning hit the left-field light tower. Half the bank is out…", "Half the lights are out…"],
   yesMsg:["The electrician is on the way.", "An electrician is coming tonight."],
   noMsg:["Service call in the afternoon.", "The afternoon service call, then."],_situation:'storm',_needs:'home',_needsRain:{hours:6,inches:0.5},tag:'OPERATIONS',type:'urgent',sender:'Stadium Ops.',avatar:'⛈️',
   autoResolve:'no',_budgetCost:'misc_cost_sm',
   yesLabel:'Overtime Electrician',noLabel:'Regular Service Call',
   yesEffect:{},noEffect:{},
   _staffGood:"No answer, so we took the afternoon service call. They finished with an hour to spare.",
   _staffBad:{p:0.4,effect:{atmo:-3,morale:-1},msg:"No answer, so we took the afternoon service call. It ran into the game. Left field played dim for three innings, and the outfielders were not happy."}},

  // ── A player sick in the night ──
  {id:'em_sick_bug',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:trainers",
   parts:{"open": ["{active_hitter_name} called me, sick as a dog. Fever, and it looks like a stomach bug.", "{active_hitter_name} just called: fever and what looks like a stomach bug.", "Late call from {active_hitter_name}, who's sick: a fever, and probably a stomach bug."], "ask": ["I want {active_hitter_name} out of the next game and away from the clubhouse until it passes, before it goes through the whole room.{role_note}", "I'd keep {active_hitter_name} out of the next game and away from the clubhouse until it passes.{role_note}", "Keep {active_hitter_name} out of the next game and out of the clubhouse, I'd say, so it doesn't spread.{role_note}"], "stakes": ["{active_hitter_name} wants to play through it.", "They want to play anyway.", "{active_hitter_name} insists on playing."], "close": ["Your call.", "What would you like?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} is sick", "A stomach bug for {active_hitter_name}", "{active_hitter_name} called in sick"],
   preview:["{active_hitter_name} called me, sick as a dog…", "{active_hitter_name} is sick…"],
   yesMsg:["{active_hitter_name} stays away from the park. I'm wiping down everything.", "They stay away, and I'm cleaning everything."],
   noMsg:["{active_hitter_name} plays. I'll keep the hand sanitizer close.", "They'll play. The sanitizer stays close."],_situation:'sick',tag:'HEALTH',type:'urgent',sender:'Head Trainer',avatar:'🤒',
   onYes:'rest_active_hitter',_restGames:1,autoResolve:'yes',
   yesLabel:'Keep Them Away',noLabel:'Let Them Play',
   yesEffect:{morale:1},noEffect:{tired:2,morale:-2},
   _staffGood:"No answer, so I kept {active_hitter_name} away. The bug stopped with one player.",
   _staffBad:{p:0.35,effect:{morale:-3},msg:"No answer, so I kept {active_hitter_name} away, but too late: two more players woke up with it. We played short-handed and it showed."}},

  {id:'em_sick_er',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:physician",
   parts:{"open": ["I'm at the hospital with {active_hitter_name}. Nothing serious: severe dehydration, two bags of fluid and a long night.", "{active_hitter_name} and I are at the hospital. It's not serious: severe dehydration, two bags of fluid, a long night.", "At the hospital with {active_hitter_name}, who's fine: dehydration, two bags of fluid, and a long night."], "ask": ["I'd sit {active_hitter_name} for the next game.{role_note}", "I'd keep them out of the next game.{role_note}", "My advice is to sit them tomorrow.{role_note}"], "stakes": ["{active_hitter_name} insists on playing.", "They insist on playing.", "{active_hitter_name} wants to play."], "close": ["Your call.", "Let me know.", "What would you like to do?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} is in the emergency room", "At the hospital with {active_hitter_name}", "{active_hitter_name}, dehydrated"],
   preview:["I'm at the hospital with {active_hitter_name}. Nothing serious…", "At the hospital with {active_hitter_name}…"],
   yesMsg:["Sitting. {active_hitter_name} will be fine.", "They'll sit, and they'll be fine."],
   noMsg:["{active_hitter_name} plays. I'll watch closely.", "They play; I'm watching."],_situation:'sick',tag:'HEALTH',type:'urgent',sender:'Team Physician',avatar:'🏥',
   onYes:'rest_active_hitter',_restGames:1,autoResolve:'yes',
   yesLabel:'Sit Them',noLabel:'Let Them Play',
   yesEffect:{},noEffect:{tired:1,morale:1},
   _promise:{no:{kind:'worn_down',afterDays:3,player:'active_hitter'}},
   _staffGood:"No answer, so I sat {active_hitter_name}. Back at full strength the next day.",
   _staffBad:{p:0.3,effect:{morale:-2},msg:"No answer, so I sat {active_hitter_name}. {active_hitter_name} took it badly and showed up to the park anyway, angry. We'll smooth it over."}},

  // ── A minor car accident ──
  {id:'em_accident',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["First: {active_hitter_name} is okay. A fender-bender on the way home, airbags, a sore neck and a shaken player. Nobody else was hurt.", "{active_hitter_name} is okay, first of all. A fender-bender driving home: airbags, a sore neck, shaken up. No one else hurt.", "Before anything: {active_hitter_name} is fine. A fender-bender on the drive home, the airbags went, sore neck. Nobody else hurt."], "ask": ["I'd give {active_hitter_name} the next game off to see a doctor and clear their head.{role_note}", "I want to give them the next game off, to see a doctor and settle down.{role_note}", "I'd sit them tomorrow so they can see a doctor and clear their head.{role_note}"], "stakes": ["{active_hitter_name} says they're fine to play.", "They say they're fine to play.", "{active_hitter_name} insists they can play."], "close": ["Your call.", "What do you want to do?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} was in a car accident", "A fender-bender for {active_hitter_name}", "{active_hitter_name} is okay"],
   preview:["First: {active_hitter_name} is okay. A fender-bender on the way home…", "{active_hitter_name} is okay…"],
   yesMsg:["A day off, and a doctor in the morning.", "A day off and a doctor tomorrow."],
   noMsg:["{active_hitter_name} plays. I'll keep an eye on that neck.", "They play; I'm watching the neck."],_situation:'accident',tag:'PERSONAL',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_hitter_name}",avatar:'🚗',
   onYes:'rest_active_hitter',_restGames:1,autoResolve:'yes',
   yesLabel:'Give Them the Day',noLabel:'Let Them Play',
   yesEffect:{morale:1},noEffect:{tired:1},
   _promise:{no:{kind:'worn_down',afterDays:2,player:'active_hitter'}},
   _staffGood:"No answer, so I gave {active_hitter_name} the day. The doctor cleared the neck, and {active_hitter_name} is back.",
   _staffBad:{p:0.35,effect:{atmo:-2},msg:"No answer, so I gave {active_hitter_name} the day. A local reporter got the police report before we said anything, and the story ran without our side of it."}},

  {id:'em_accident_b', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["A reporter just called asking about {active_sp_who}'s car accident on the way home.", "We've had a reporter's call about {active_sp_who}'s car accident on the way home.", "A reporter is asking about {active_sp_who}'s fender-bender on the drive home."], "ask": ["Minor, nobody hurt, {active_sp_who} is fine. We can put out a short statement now and own the story.", "It was minor, no one was hurt, and {active_sp_who} is fine. A short statement now lets us own it.", "Nobody was hurt, and {active_sp_who} is fine. A brief statement would get ahead of it."], "stakes": ["Or say nothing and hope it stays small.", "Or we say nothing and hope it stays small.", "Silence might keep it small, or might not."], "close": ["Your call.", "How do we respond?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_sp_who} in a minor accident", "A reporter's call about {active_sp_who}", "{active_sp_who}'s accident"],
   preview:["A reporter just called asking about {active_sp_who}'s accident…", "A reporter's asking about {active_sp_who}…"],
   yesMsg:["The statement is out. The story will be a footnote.", "Statement out; it'll be a footnote."],
   noMsg:["No statement. We'll see what runs.", "Nothing said. We'll see what runs."],_situation:'accident',tag:'PERSONAL',type:'urgent',sender:'Media Relations',avatar:'🚗',
   autoResolve:'no',
   yesLabel:'Put Out a Statement',noLabel:'Say Nothing',
   yesEffect:{atmo:1},noEffect:{},
   _staffGood:"No answer, so we said nothing. The story never ran.",
   _staffBad:{p:0.5,effect:{atmo:-3},msg:"No answer, so we said nothing. The story ran in the morning with a photo of the car and no comment from us. It looked worse than it was."}},

  // ── A road trip's flight cancelled ──
  {id:'em_flight',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:travel",
   parts:{"open": ["The airline just cancelled our flight, mechanical.", "Our flight's been cancelled: a mechanical problem.", "The airline cancelled our flight for mechanical reasons."], "ask": ["A charter costs {misc_cost_sm} and gets everyone in by morning with a full night's sleep.", "For {misc_cost_sm}, a charter has everyone in by morning and rested.", "A charter is {misc_cost_sm}: everyone there by morning, with a night's sleep."], "stakes": ["Otherwise it's the first commercial flight out, split across two planes, and the players land a few hours before the game.", "Otherwise, two commercial flights in the morning, and the players land a few hours before the game.", "Or the first commercial flights, on two planes, landing hours before the game."], "close": ["Your call — quickly.", "Which way?", "We need an answer tonight."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Our flight is cancelled", "A cancelled flight", "The flight's off"],
   preview:["The airline just cancelled our flight. Mechanical…", "Our flight is cancelled…"],
   yesMsg:["Charter booked. Wheels up in an hour.", "Charter booked; we leave in an hour."],
   noMsg:["Two commercial flights in the morning. It'll be a long day.", "Two morning flights; a long day ahead."],_situation:'flight',_needs:'away',_needsLeg:'flight',   /* r357 §122.258 a long leg */tag:'OPERATIONS',type:'urgent',sender:'Travel Coordinator',avatar:'✈️',
   autoResolve:'no',_budgetCost:'misc_cost_sm',
   yesLabel:'Book the Charter',noLabel:'First Commercial Flights',
   yesEffect:{morale:1},noEffect:{teamTired:1,morale:-2},
   _staffGood:"No answer, so I booked the morning commercial flights. Everyone made it with time to spare.",
   _staffBad:{p:0.45,effect:{morale:-3},msg:"No answer, so I booked the morning commercial flights. The second plane sat on the runway for two hours. Half the team got to the park at batting practice, and it showed."}},

  {id:'em_flight_bus',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:travel",
   parts:{"open": ["Weather grounded everything out of here. We're at the gate with nowhere to go.", "Nothing's flying: the weather grounded everything, and we're stuck at the gate.", "Every flight out is grounded for weather. We're at the gate."], "ask": ["I can book a hotel by the airport for {misc_cost_xs}, and we fly in the morning.", "An airport hotel is {misc_cost_xs}, and we'd fly in the morning.", "For {misc_cost_xs}, an airport hotel tonight and a morning flight."], "stakes": ["Or we board two buses now and drive through the night.", "Or two buses now, driving through the night.", "The other way is two buses, all night."], "close": ["Your call — quickly.", "Which way?", "We need an answer now."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Stuck at the airport", "Grounded", "Weather grounded us"],
   preview:["Weather grounded us. We're at the gate with nowhere to go…", "We're stuck at the airport…"],
   yesMsg:["Rooms booked. Everyone sleeps.", "Rooms booked; everyone sleeps."],
   noMsg:["Buses are loading. Pillows are not included.", "The buses are loading. No pillows."],_situation:'flight',_needs:'away',_needsLeg:'flight',tag:'OPERATIONS',type:'urgent',sender:'Travel Coordinator',avatar:'🚌',
   autoResolve:'no',_budgetCost:'misc_cost_xs',
   yesLabel:'Hotel Tonight',noLabel:'Buses Now',
   yesEffect:{morale:1},noEffect:{teamTired:1,morale:-2},
   _staffGood:"No answer, so we waited it out at the gate. The weather broke, and we got out after midnight.",
   _staffBad:{p:0.5,effect:{morale:-3},msg:"No answer, so we waited it out at the gate. We never got out. The team slept on the floor and flew in the morning."}},

  // r357 §122.258 the club goes by bus (it flies only the long legs): the bus's own trouble on the way to a road game
  {id:'em_bus_down',
   from:"dept:travel",
   parts:{"open": ["Our bus broke down on the highway, about an hour out of {road_city}.", "The bus died on the highway an hour short of {road_city}: a transmission problem.", "We're on the shoulder an hour from {road_city}. The bus broke down."], "ask": ["A replacement coach can reach us in about an hour for {misc_cost_xs}, and everyone's in bed by one.", "For {misc_cost_xs}, another coach comes out tonight and we're at the hotel before one.", "I can have a second coach here within the hour for {misc_cost_xs}; beds by one."], "stakes": ["Otherwise we wait for the repair truck, and it could be four in the morning before we get in.", "Or we wait on the repair, and we may not reach the hotel before four.", "The other way is the repair truck, and a very late night."], "close": ["Your call — quickly.", "Which way?", "We need an answer now."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The bus broke down", "Stuck on the highway", "A breakdown on the way to {road_city}"],
   preview:["Our bus broke down on the highway…", "We're on the shoulder an hour from {road_city}…"],
   yesMsg:["The new coach is on its way.", "Another coach is coming; beds by one."],
   noMsg:["We'll wait for the repair. It'll be late.", "Waiting on the repair truck."],_situation:'flight',_needs:'away',_needsLeg:'bus',tag:'OPERATIONS',type:'urgent',sender:'Travel Coordinator',avatar:'🚌',
   autoResolve:'no',_budgetCost:'misc_cost_xs',
   yesLabel:'Send Another Coach',noLabel:'Wait for the Repair',
   yesEffect:{morale:1},noEffect:{teamTired:1,morale:-2},
   _staffGood:"No answer, so we waited for the repair. It was quick, and we were in by two.",
   _staffBad:{p:0.45,effect:{morale:-3},msg:"No answer, so we waited for the repair. The part had to come from two towns over; we got in after five, and it showed on the field."}},

  {id:'em_bus_snow',
   from:"dept:travel",
   parts:{"open": ["Snow closed the highway ahead of us. We're stopped at a truck stop with nowhere to go.", "The state closed the highway for snow, and we're sitting at a truck stop.", "We're stuck: snow shut the highway, and the bus is parked at a truck stop."], "ask": ["There's a motel off the exit: {misc_cost_xs} for the rooms, and we drive in the morning when the plows are through.", "The motel off this exit has rooms for {misc_cost_xs}; we'd go in the morning, after the plows.", "For {misc_cost_xs}, a motel tonight and the road in the morning."], "stakes": ["Or we wait for the road to open and drive through the night.", "Or we wait it out and drive all night.", "The other way is waiting, then driving through the night."], "close": ["Your call — quickly.", "Which way?", "We need an answer now."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Snow closed the highway", "Stuck at a truck stop", "The road's closed"],
   preview:["Snow closed the highway ahead of us…", "We're stuck at a truck stop…"],
   yesMsg:["Rooms booked. Everyone sleeps.", "Rooms booked; we go in the morning."],
   noMsg:["We wait for the road. Pillows are not included.", "Waiting for the road. No pillows."],_situation:'flight',_needs:'away',_needsLeg:'bus',_needsSnow:true,tag:'OPERATIONS',type:'urgent',sender:'Travel Coordinator',avatar:'🚌',
   autoResolve:'no',_budgetCost:'misc_cost_xs',
   yesLabel:'A Motel Tonight',noLabel:'Wait for the Road',
   yesEffect:{morale:1},noEffect:{teamTired:1,morale:-2},
   _staffGood:"No answer, so we waited. The road opened before midnight, and we were in by three.",
   _staffBad:{p:0.5,effect:{morale:-3},msg:"No answer, so we waited. The road stayed closed until morning; the team slept on the bus and got in at noon."}},

  // ── A family emergency ──
  {id:'em_family',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["{active_hitter_name} just got a call from home: a parent had a heart attack and is in surgery.", "Bad news from home for {active_hitter_name}: a parent had a heart attack and is in surgery.", "{active_hitter_name}'s parent had a heart attack and is in surgery; they just got the call."], "ask": ["{active_hitter_name} wants to go. I'd send them for as long as it takes.{role_note}", "They want to go, and I'd send them for as long as it takes.{role_note}", "They need to go. I'd say as long as it takes.{role_note}"], "stakes": ["The other way, {active_hitter_name} flies out and back in a day.", "Or they fly out and back in a day.", "The alternative is out and back in one day."], "close": ["Your call.", "What should I tell them?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name}'s parent is in the hospital", "A call from home for {active_hitter_name}", "{active_hitter_name} needs to go home"],
   preview:["{active_hitter_name} just got a call from home…", "Bad news from home…"],
   yesMsg:["{active_hitter_name} is on the way. The whole room is behind them.", "On the way, with the whole room behind them."],
   noMsg:["Out and back. {active_hitter_name} understood. Barely.", "Out and back. They understood, barely."],_situation:'family',tag:'PERSONAL',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_hitter_name}",avatar:'🏥',
   onYes:'personal_leave',onNo:'personal_leave',_leaveGamesYes:3,_leaveGamesNo:1,autoResolve:'yes',
   yesLabel:'As Long As It Takes',noLabel:'Out and Back',
   yesEffect:{morale:3},noEffect:{morale:-2},
   _staffGood:"No answer, so I sent {active_hitter_name} home for as long as it takes. The surgery went well.",
   _staffBad:{p:0.3,effect:{morale:-2},msg:"No answer, so I sent {active_hitter_name} home. The family heard nothing from the front office for two days, and {active_hitter_name} mentioned it."}},

  // ── Trouble at a bar ──
  {id:'em_bar',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["There was a shouting match outside a bar tonight, and {active_hitter_name} was in the middle of it.", "{active_hitter_name} was in the middle of a shouting match outside a bar tonight.", "A shouting match outside a bar tonight, with {active_hitter_name} in the middle."], "ask": ["No punches, no charges, but there are phone videos. I can sit {active_hitter_name} a game and say so publicly.{role_note}{new_note}", "Nobody threw a punch and there are no charges, but phones were out. I could sit them a game and say so.{role_note}{new_note}", "No punches or charges; there is video, though. I can sit them a game, publicly.{role_note}{new_note}"], "stakes": ["Or we handle it inside the clubhouse and say nothing.", "Or we keep it in the clubhouse and say nothing.", "Or handle it ourselves, quietly."], "close": ["Your call.", "What do you want to do?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} and a scene at a bar", "A scene outside a bar", "{active_hitter_name}, tonight"],
   preview:["There was a shouting match outside a bar tonight. {active_hitter_name} was in it…", "A scene outside a bar…"],
   yesMsg:["{active_hitter_name} sits a game. The statement says why.", "They sit a game, and the statement says why."],
   noMsg:["We'll handle it in the clubhouse.", "It stays in the clubhouse."],_situation:'bar',tag:'DISCIPLINE',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_hitter_name}",avatar:'🚨',
   onYes:'rest_active_hitter',_restGames:1,autoResolve:'no',
   yesLabel:'Sit Them a Game',noLabel:'Handle It Inside',
   yesEffect:{atmo:1,morale:-1},noEffect:{},
   _staffGood:"No answer, so we handled it inside. The videos never got traction.",
   _staffBad:{p:0.5,effect:{atmo:-3,ownerTrust:-1},msg:"No answer, so we handled it inside. The video was on every station by morning, and it looked like we didn't care."}},

  // ── A water main at the ballpark ──
  {id:'em_flood',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ops",
   parts:{"open": ["A pipe burst under the home clubhouse, and there's an inch of water on the floor.", "There's an inch of water in the home clubhouse: a burst pipe underneath.", "The home clubhouse is flooded, an inch deep, from a burst pipe."], "ask": ["Overnight cleanup costs {misc_cost_sm}, and the room is dry by morning.", "An overnight cleanup is {misc_cost_sm}, dry by morning.", "{misc_cost_sm} for an overnight crew, and it's dry by morning."], "stakes": ["Otherwise, the players dress in the visitors' overflow room for a day or two.", "Otherwise the players use the visitors' overflow room for a day or two.", "Or the players change in the overflow room for a couple of days."], "close": ["Your call.", "Which way?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Water in the home clubhouse", "A flooded clubhouse", "A burst pipe"],
   preview:["A pipe burst under the home clubhouse. There's an inch of water…", "Water in the clubhouse…"],
   yesMsg:["Crews are on it. Dry by morning.", "On it; dry by morning."],
   noMsg:["The overflow room it is.", "The overflow room, then."],_situation:'flood',_needs:'home',tag:'OPERATIONS',type:'urgent',sender:'Stadium Ops.',avatar:'💧',
   autoResolve:'no',_budgetCost:'misc_cost_sm',
   yesLabel:'Overnight Cleanup',noLabel:'Overflow Room',
   yesEffect:{},noEffect:{morale:-2},
   _staffGood:"No answer, so the players dressed in the overflow room. They made a joke of it.",
   _staffBad:{p:0.45,effect:{morale:-3},msg:"No answer, so the players dressed in the overflow room. Two days became five. The veterans are making their feelings known."}},

  // ── A family emergency, another ──
  {id:'em_family_b',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["{active_sp_who} called me a few minutes ago: a sibling was in a bad accident back home.", "A few minutes ago {active_sp_who} reached me: a sibling's been in a bad accident back home.", "I just heard from {active_sp_who}. A sibling was in a bad accident at home."], "ask": ["{active_sp_who} needs to go. A few days covers it, and we skip a start.{role_note}", "They need to go. A few days, and we skip a start.{role_note}", "{active_sp_who} has to go. A few days means skipping a start.{role_note}"], "stakes": ["A quick trip has {active_sp_who} back on turn.", "A quick trip keeps them on turn.", "Or a quick trip, and they're back for their start."], "close": ["Your call.", "What should I tell them?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_sp_who} needs to go home", "A family emergency for {active_sp_who}", "{active_sp_who} has to go home"],
   preview:["{active_sp_who} called me a few minutes ago…", "{active_sp_who} needs to go home…"],
   yesMsg:["{active_sp_who} is on the way. The rotation will cover.", "{active_sp_who} is on the way; the rotation covers."],
   noMsg:["A quick trip. {active_sp_who} will be back on turn.", "A quick trip, back on turn."],_situation:'family',tag:'PERSONAL',type:'urgent',sender:"{manager_name} (Manager)",relay:"{active_sp_who}",avatar:'🏥',
   onYes:'personal_leave',onNo:'personal_leave',_leaveGamesYes:3,_leaveGamesNo:1,autoResolve:'yes',
   yesLabel:'A Few Days',noLabel:'A Quick Trip',
   yesEffect:{morale:3},noEffect:{morale:-1},
   _staffGood:"No answer, so I sent {active_sp_who} home for a few days. The rotation covered.",
   _staffBad:{p:0.3,effect:{morale:-2},msg:"No answer, so I sent {active_sp_who} home. The spot start went badly, and the bullpen is short this week."}},
]);
