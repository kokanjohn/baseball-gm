/**
 * data/cards-first-day.js
 * r211 §122.89 A new team's first day: the messages that come between taking over and the first pitch, on top
 * of the four seed messages, the first trade call and the takeover moment.
 *
 *   FIRST_DAY_CORE       one per slot, always (as many as there's time for), spread through the time there is.
 *                        Two versions a slot, so two new teams don't open the same way.
 *   FIRST_DAY_SECONDARY  more when there's more time (a team made the day before), so something comes
 *                        about every couple of hours.
 *   GM_HELLOS            other clubs' GMs reaching out through the first spring (one may come the first day).
 *                        `{gm}` and `{club}` are filled in by CardEngine (the club and its GM's last name);
 *                        `_rapport` is what each answer does to our standing with that front office.
 *
 * None of these repeat a seed or a spring-pool subject (field prep, clubhouse upkeep, the standards review, the
 * fan experience package, the spring travel, media day, a player's role, arm soreness, the camp's intensity).
 * Some staff introduce themselves (always with a real task); others skip the introductions. The GM sets who
 * plays and the batting-order approach; the manager writes the order from it (Strategy.battingOrder), and asks
 * only about a specific situation (r254 §122.133).
 * Card shape is the pool's (cards-pool.js); tokens resolve the same way.
 * r233 §122.112 `_beforeFirstGame`: about the first game, so due before its first pitch (not in two games). The
 * uniforms for the first game moved to the winter (cards-winter.js: wtn_uniforms).
 */

import { DECISIONS_POOL } from './cards-pool.js';
const CAPTAIN = DECISIONS_POOL.map(e => e?.card || e).find(d => d?.id === 'x3');   // r304 §122.196

export const FIRST_DAY_CORE = Object.freeze({

  // ── The trainer ──
  trainer: [
    {id:'fd_trainer_surgery',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:trainers",
   parts:{"open": [{"text": "I run the training room, and I'm glad you're here. First thing you should know: {active_hitter_name} had a knee cleaned up this winter.", "when": {"met": false}}, {"text": "Welcome; I run the training room. First thing: {active_hitter_name} had a knee cleaned up this winter.", "when": {"met": false}}, {"text": "Glad you're here. I run the training room, and you should know {active_hitter_name} had knee work this winter.", "when": {"met": false}}, {"text": "First thing you should know: {active_hitter_name} had a knee cleaned up this winter.", "when": {"met": true}}, {"text": "Something you should know: {active_hitter_name} had a knee cleaned up this winter.", "when": {"met": true}}, {"text": "{active_hitter_name} had knee work this winter, and you should know about it.", "when": {"met": true}}], "ask": ["Cleared, strong, and wants to play the first game. I'd hold {active_hitter_name} out of it and let the knee take one more day of work.{role_note}", "They're cleared and strong and want to play the first game; I'd hold them out and give the knee one more day.{role_note}", "Cleared and wanting to play the first game, but I'd give the knee one more day and hold them out.{role_note}"], "stakes": ["Playing now keeps the bat in the lineup, but if the knee isn't ready we lose more than a game.", "Playing keeps the bat in; if the knee isn't ready, we lose more than one game.", "They play and the bat's there, unless the knee isn't ready, and then it costs more than a game."], "close": ["Your call.", "What would you like?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:[{"text": "Introductions, and {active_hitter_name}'s knee", "when": {"met": false}}, {"text": "Hello, and a knee", "when": {"met": false}}, {"text": "{active_hitter_name}'s knee", "when": {"met": false}}, {"text": "{active_hitter_name}'s knee", "when": {"met": true}}],
   preview:[{"text": "I run the training room. First thing you should know about…", "when": {"met": false}}, {"text": "{active_hitter_name}'s knee…", "when": {"met": false}}, {"text": "{active_hitter_name}'s knee…", "when": {"met": true}}, {"text": "Something you should know about {active_hitter_name}'s knee…", "when": {"met": true}}],
   yesMsg:["One more day of work on the knee. {active_hitter_name} grumbled, then got on the bike.", "One more day for the knee; {active_hitter_name} grumbled and got on the bike."],
   noMsg:["{active_hitter_name} plays. I'll be watching that knee.", "They play; I'm watching the knee."],_beforeFirstGame:true,autoResolve:'no',autoResolveTax:{morale:-1},type:'normal',tag:'MEDICAL',sender:'Head Trainer',avatar:'🩹',
     _promise:{no:{kind:'worn_down',afterDays:4,player:'active_hitter'}},
     yesLabel:'Hold Them Out One Game',noLabel:'Let Them Play',
     yesEffect:{morale:1},noEffect:{morale:1},
     onYes:'rest_active_hitter',_restGames:1,_ttl:2},

    {id:'fd_trainer_heavy',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:trainers",
   parts:{"open": [{"text": "Welcome. I'll keep this short, because I need an answer: {active_hitter_name} reported to camp heavier than we'd like and is already favoring a hamstring.", "when": {"met": false}}, {"text": "Welcome aboard. Short and to the point: {active_hitter_name} came to camp heavier than we'd like, and is favoring a hamstring already.", "when": {"met": false}}, {"text": "Welcome. I need a quick answer: {active_hitter_name} reported heavy and is already protecting a hamstring.", "when": {"met": false}}, {"text": "I'll keep this short, because I need an answer: {active_hitter_name} reported to camp heavier than we'd like and is already favoring a hamstring.", "when": {"met": true}}, {"text": "Short and to the point: {active_hitter_name} came to camp heavier than we'd like, and is favoring a hamstring already.", "when": {"met": true}}, {"text": "I need a quick answer: {active_hitter_name} reported heavy and is already protecting a hamstring.", "when": {"met": true}}], "ask": ["I want a conditioning program that keeps {active_hitter_name} out of the first game.{role_note}", "I'd like a conditioning program, and it means {active_hitter_name} sits the first game.{role_note}", "A conditioning program would cost {active_hitter_name} the first game, and it's what I want.{role_note}"], "stakes": ["Otherwise, {active_hitter_name} plays and works it off as we go, and a hamstring like that can go on us.", "Or they play and work it off as we go, and that hamstring could give out.", "If they play it off instead, a hamstring like that can go."], "close": ["Your call.", "What would you like?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:[{"text": "Hello from the training room, and a question about {active_hitter_name}", "when": {"met": false}}, {"text": "A question about {active_hitter_name}", "when": {"met": false}}, {"text": "{active_hitter_name} came in heavy", "when": {"met": false}}, {"text": "A question about {active_hitter_name}", "when": {"met": true}}, {"text": "{active_hitter_name} came in heavy", "when": {"met": true}}],
   preview:[{"text": "Welcome. I'll keep this short, because I need an answer…", "when": {"met": false}}, {"text": "Welcome. A quick question about {active_hitter_name}…", "when": {"met": false}}, {"text": "A quick question about {active_hitter_name}…", "when": {"met": true}}],
   yesMsg:["The program starts now — {active_hitter_name} sits the first game and gets to work. Not thrilled, but the work is the work.", "Started. {active_hitter_name} sits the first game and goes to work, not happily."],
   noMsg:["Playing it off. I'll keep the hamstring wrapped and an eye on it.", "They'll play it off. I'll keep it wrapped and watched."],_beforeFirstGame:true,autoResolve:'no',autoResolveTax:{morale:-1},type:'normal',tag:'MEDICAL',sender:'Head Trainer',avatar:'🩹',
     _promise:{no:{kind:'worn_down',afterDays:5,player:'active_hitter'}},
     yesLabel:'Start the Program',noLabel:'Let Them Play It Off',
     yesEffect:{morale:-1,ovr:1},noEffect:{tired:2,morale:1},
     // r349 §122.250 the program is conditioning: its gain is speed, logged as conditioning (not the default skills)
     _trainFocus:['speed'],_trainKind:'conditioning',
     onYes:'rest_active_hitter',_restGames:1,_ttl:2},
  ],

  // ── The equipment manager ──
  equipment: [
    {id:'fd_equip_bats',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:equipment",
   parts:{"open": [{"text": "We're the ones who keep everything in the lockers. Before the first game: half the hitters are down to their last few bats.", "when": {"met": false}}, {"text": "Hello from equipment. Before the first game, you should know half the hitters are down to their last few bats.", "when": {"met": false}}, {"text": "We look after the lockers, and before the first game we have a problem: half the hitters are nearly out of bats.", "when": {"met": false}}, {"text": "Before the first game: half the hitters are down to their last few bats.", "when": {"met": true}}, {"text": "Before the first game, you should know half the hitters are down to their last few bats.", "when": {"met": true}}, {"text": "Before the first game we have a problem: half the hitters are nearly out of bats.", "when": {"met": true}}], "ask": ["The maker we use can rush an order for {misc_cost_xs}, and it lands tomorrow morning.", "Our maker can rush an order for {misc_cost_xs}, here tomorrow morning.", "A rush order from our maker is {misc_cost_xs} and arrives tomorrow morning."], "stakes": ["The standard order comes after the first week, and until then some of them swing whatever's in the rack.", "The standard order arrives after the first week; until then, some swing whatever's in the rack.", "Otherwise the regular order comes after a week, and some hitters use rack bats meanwhile."], "close": ["Rush it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:[{"text": "Hello, and a bat order before the first game", "when": {"met": false}}, {"text": "Bats before the first game", "when": {"met": false}}, {"text": "A rush order for bats?", "when": {"met": false}}, {"text": "Bats before the first game", "when": {"met": true}}, {"text": "A rush order for bats?", "when": {"met": true}}],
   preview:[{"text": "We keep everything in the lockers. Here's what's short…", "when": {"met": false}}, {"text": "Half the hitters are low on bats…", "when": {"met": false}}, {"text": "Half the hitters are low on bats…", "when": {"met": true}}],
   yesMsg:["Rushed. Fresh bats in every locker tomorrow morning.", "Rushed; fresh bats in every locker by morning."],
   noMsg:["The standard order. A few of them are already arguing over the rack.", "The standard order. They're already arguing over the rack."],_beforeFirstGame:true,autoResolve:'yes',type:'normal',tag:'OPERATIONS',sender:'Equipment Mgr.',avatar:'🧢',
     yesLabel:'Rush the Order',noLabel:'The Standard Order',
     yesEffect:{morale:3},noEffect:{morale:-2},
     _budgetCost:'misc_cost_xs',_ttl:2},
  ],

  // ── The ticket office ──
  tickets: [
    {id:'fd_tickets_opener',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ticket_office",
   parts:{"open": ["We're skipping the formalities: the first game is close and we have seats left.", "Formalities later: the first game is close, and there are seats left.", "Straight to it: the first game is coming and we still have seats."], "ask": ["Half-price seats would pack the park for your first day. Plenty of those would have sold at full price anyway, so we'd come out about {misc_cost_xs} behind at the gate.", "At half price, we'd fill the park for your first day. Since many of those seats would have sold at full price, it nets out to about {misc_cost_xs} less at the gate.", "Half-price tickets would pack the place for your first day. We'd give up about {misc_cost_xs} at the gate, on the seats that would have sold at full price."], "stakes": ["At full price we make more on every seat we sell, but some stay empty and the TV shot will show them.", "Full price earns more a seat, and TV will show the empty ones.", "At full price each ticket brings in more, and the camera finds the empty seats."], "close": ["Your call.", "Fill it, or sell it?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The first home game — fill it, or sell it?", "Seats left for the first game", "Half price for the first game?"],
   preview:["We're skipping the formalities: the first game is close and we have seats left…", "Seats left for the first game…"],
   yesMsg:["Half-price seats are selling fast. It'll be loud.", "Selling fast at half price. It'll be loud."],
   noMsg:["Full price. We'll sell what we sell.", "Full price; we'll sell what we can."],_beforeFirstGame:true,autoResolve:'no',type:'normal',tag:'MARKETING',sender:'Ticket Office',avatar:'🎟️',
     yesLabel:'Half-Price Seats',noLabel:'Full Price',
     yesEffect:{atmo:4,ownerTrust:-1},noEffect:{atmo:-2},
     _budgetCost:'misc_cost_xs',_ttl:2},

    {id:'fd_tickets_giveaway',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   // r426 §122.324 the caps are ours already: the cost of giving them away is the sales we'd give up, not trucks and
   // staff. Sell them (the store's money, `_revenueToken`) or hand them out (the fans); left unanswered, the store sells them.
   from:"dept:ticket_office",
   parts:{"open": [{"text": "Welcome. We need one decision from you before the gates open.", "when": {"met": false}}, {"text": "Welcome aboard. One decision before the gates open.", "when": {"met": false}}, {"text": "Welcome. Before the gates open, one decision.", "when": {"met": false}}, {"text": "We need one decision from you before the gates open.", "when": {"met": true}}, {"text": "One decision before the gates open.", "when": {"met": true}}, {"text": "Before the gates open, one decision.", "when": {"met": true}}], "ask": ["We have ten thousand caps in the warehouse, left from a promotion that fell through last summer. The team store could sell them through the spring, about {misc_cost_xs} all told.", "There are ten thousand caps in the warehouse from a promotion that fell through last summer. In the team store they'd bring in about {misc_cost_xs}.", "Ten thousand caps from last summer's failed promotion are in the warehouse. Sold in the team store, they're worth about {misc_cost_xs} to us."], "stakes": ["Or we hand them out at the first home game. People remember the first game they got something at.", "The other way is to give them away at the first home game; fans remember a giveaway at the first game.", "Or they go to the fans at the first home game, and a first-game giveaway sticks with people."], "close": ["Which way?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A giveaway for your first game?", "Caps for the first game?", "Ten thousand caps"],
   preview:[{"text": "Welcome. We need one decision from you before the gates open…", "when": {"met": false}}, {"text": "Ten thousand caps in the warehouse…", "when": {"met": false}}, {"text": "Ten thousand caps in the warehouse…", "when": {"met": true}}],
   yesMsg:["The caps go to the team store.", "They're on the store's shelves."],
   noMsg:["The caps are on the way to the gates. The line will be around the block.", "Caps for the first home game; the line will go around the block."],_beforeFirstGame:true,autoResolve:'yes',type:'normal',tag:'MARKETING',sender:'Ticket Office',avatar:'🎟️',_gmReason:'money',
     yesLabel:'Sell Them in the Store',noLabel:'Give Them Away at the Gate',
     yesEffect:{},noEffect:{atmo:4},
     _revenueToken:'misc_cost_xs',_ttl:2},
  ],

  // ── The scouting director ──
  scouting: [
    {id:'fd_scout_market',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:scoutingDirector",
   parts:{"open": [{"text": "I run our scouting, and I'm looking forward to working with you.", "when": {"met": false}}, {"text": "I head up our scouting, and I'm glad to be working with you.", "when": {"met": false}}, {"text": "Hello from scouting; I run the department, and I'm looking forward to this.", "when": {"met": false}}, {"text": "One from scouting before camp gets going.", "when": {"met": true}}, {"text": "From scouting, before the games start.", "when": {"met": true}}, {"text": "A first piece of business from scouting.", "when": {"met": true}}], "ask": ["Before anything else, I'd like to show you who's still unsigned and worth a look at the positions where we're thin. Say the word and I'll have it to you soon.", "First, I'd like to show you who's still unsigned and worth a look where we're thin. Say the word.", "I'd like to start with who's unsigned and worth a look at our thin spots, if you want it."], "stakes": ["If you'd rather settle in first, it'll keep.", "It can wait if you'd like to settle in.", "If you want to settle in first, that's fine."], "close": ["Your call.", "Let me know.", {"text": "Happy either way.", "when": {"tone": "warm"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:[{"text": "Introductions — and a first look at the market", "when": {"met": false}}, {"text": "A first look at the market", "when": {"met": false}}, {"text": "Who's still out there", "when": {"met": false}}, {"text": "A first look at the market", "when": {"met": true}}, {"text": "Who's still out there", "when": {"met": true}}],
   preview:[{"text": "I run our scouting. Before anything else, I'd like to show you what's out there…", "when": {"met": false}}, {"text": "A first look at the market…", "when": {"met": false}}, {"text": "A first look at the market…", "when": {"met": true}}, {"text": "Before anything else, who's still out there…", "when": {"met": true}}],
   yesMsg:["On it. You'll have it soon.", "On it; soon."],
   noMsg:["Understood. Ask me anytime.", "Understood. Anytime."],autoResolve:'no',type:'normal',tag:'SCOUTING',sender:'Scouting',avatar:'🔭',
     yesLabel:'Send It Over',noLabel:'It Can Wait',
     yesEffect:{},noEffect:{},
     onYes:'fd_fa_look',_ttl:2},

    {id:'fd_scout_holes',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:scouting",
   parts:{"open": [{"text": "We'll do introductions later. We've been through the roster, and there are spots where we're thin.", "when": {"met": false}}, {"text": "Introductions can wait. We've gone through the roster, and there are thin spots.", "when": {"met": false}}, {"text": "We'll say hello properly later; first, the roster has some thin spots.", "when": {"met": false}}, {"text": "We've been through the roster, and there are spots where we're thin.", "when": {"met": true}}, {"text": "We've gone through the roster, and there are thin spots.", "when": {"met": true}}, {"text": "The roster has some thin spots.", "when": {"met": true}}], "ask": ["There are still players out there who could help, and they won't be out there long. We can put the list together now, or we can see how camp shakes out first.", "Some players still available could help, and they won't last. We can build the list now, or wait to see camp.", "There are players out there who'd help, for now. List them now, or let camp settle first?"], "stakes": ["The good ones go early.", "The best ones won't wait.", "Waiting may cost us the best of them."], "close": ["Your call.", "Shall we?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Where we're thin, and who's out there", "The roster's thin spots", "Who could help us"],
   preview:[{"text": "We'll do introductions later. Where we're thin…", "when": {"met": false}}, {"text": "Where the roster is thin…", "when": {"met": false}}, {"text": "Where the roster is thin…", "when": {"met": true}}],
   yesMsg:["Putting it together now.", "Building the list now."],
   noMsg:["Camp first, then.", "We'll see camp first."],autoResolve:'no',type:'normal',tag:'SCOUTING',sender:'Scouting',avatar:'🔭',
     yesLabel:'Put the List Together',noLabel:'See How Camp Goes',
     yesEffect:{},noEffect:{},
     onYes:'fd_fa_look',_ttl:2},
  ],

  // ── The manager (a specific situation, never the lineup itself: that's ours) ──
  manager: [
    {id:'fd_mgr_order',_starterHitter:true,   // (r418 §122.316 the batting order: a starter's)
   
   // r308 §122.202 in versions. r318 §122.214–215 the order is the manager's: the GM's part is whether to back the
   // manager with the player (the staff), not the order itself.
   from:"staff:manager", _gmReason:'staff',
   parts:{"open": ["You should hear this before the first game. {active_hitter_name} came to my office wanting to hit higher in the order and wasn't happy with my answer.", "Before the first game, you should know: {active_hitter_name} came in wanting to hit higher and didn't like my answer.", "Something before the first game. {active_hitter_name} asked me to move up in the order, and wasn't happy when I said no."], "ask": ["You pick the nine; the order is mine, and it has {active_hitter_name} where they are. If you back me, I'll tell {active_hitter_name} it came from both of us.", "Who plays is yours and the order is mine, and mine has {active_hitter_name} where they are. Back me and I'll tell {active_hitter_name} it's from both of us.", "You pick who plays; I write the order, and {active_hitter_name} hits where they hit. With your backing, I'll say it came from both of us."], "stakes": ["If you'd rather, I'll sit down with {active_hitter_name} again and really listen, and they'll know you asked me to.", "Or I'll sit down with {active_hitter_name} again and really listen, and they'll know it was your idea.", "If you prefer, I'll hear {active_hitter_name} out properly, and they'll know you asked."], "close": ["Your call.", {"text": "I'd value your backing.", "when": {"tone": "warm"}}, {"text": "Either way, I'll handle it.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} and the batting order", "{active_hitter_name} wants to hit higher", "The batting order, before the first game"],
   preview:["You should hear this before the first game. {active_hitter_name} came to my office…", "{active_hitter_name} wants to move up…"],
   yesMsg:["Good. We'll tell {active_hitter_name} together. One voice.", "Good. One voice: we'll tell {active_hitter_name} together."],
   noMsg:["I'll sit down with {active_hitter_name} again. The order stays as it's written.", "I'll talk to {active_hitter_name} again; the order stays as written."],_beforeFirstGame:true,autoResolve:'no',autoResolveTax:{manConf:-1},type:'normal',tag:'CULTURE',sender:"{manager_name} (Manager)",avatar:'📋',
     yesLabel:'Back the Manager',noLabel:'Hear Them Out',
     yesEffect:{manConf:2,morale:-1},noEffect:{manConf:-2,morale:2},
     _ttl:2},

    // r304 §122.196 the captain is one message now: the season's (x3, cards-pool.js), the manager's ask its first-day angle
    {...CAPTAIN, _useAngle:'firstday'},
  ],
});

export const FIRST_DAY_SECONDARY = Object.freeze([
  {id:'fd_pc_pitch',
   // r308 §122.202 in versions. r318 §122.214–215 the line: the new pitch is the coach's call; the GM's part is the
   // pitch lab (money).
   from:"staff:pitchingCoach", _gmReason:'money',
   parts:{"open": [{"text": "I coach the pitchers, and I'm glad to finally meet you.", "when": {"met": false}}, {"text": "I'm the pitching coach; glad to meet you at last.", "when": {"met": false}}, {"text": "Good to meet you. I coach the pitchers.", "when": {"met": false}}, {"text": "One about the pitchers before the games start.", "when": {"met": true}}, {"text": "Something from the pitching side.", "when": {"met": true}}, {"text": "A pitching question for you.", "when": {"met": true}}], "ask": ["{active_sp_name} is adding a new pitch this spring, and I'm letting them throw it in games. If it takes, it's a real weapon.", "{active_sp_name} and I are building a new pitch this spring, in games. If it works, it's a real weapon.", "There's a new pitch {active_sp_name} is learning this spring; I want it in games. If it takes, it's a weapon."], "stakes": ["A pitch-design session at the lab would get it there weeks sooner: they measure the spin and shape it. It's {misc_cost_xs}.", "The lab across town can measure the spin and shape the pitch in an afternoon. That's {misc_cost_xs}, and weeks of trial and error saved.", "What would speed it up is a session at the pitch-design lab, {misc_cost_xs}."], "close": ["Without it, we'll learn it the old way.", "If not, we'll do it by feel.", {"text": "Either way, I'm excited about it.", "when": {"tone": "warm"}}, {"text": "Your call on the money.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:[{"text": "Introductions, and a new pitch", "when": {"met": false}}, {"text": "A new pitch for {active_sp_name}", "when": {"met": false}}, {"text": "{active_sp_name} is trying something", "when": {"met": false}}, {"text": "A new pitch for {active_sp_name}", "when": {"met": true}}, {"text": "{active_sp_name} is trying something", "when": {"met": true}}],
   preview:[{"text": "I coach the pitchers. One of them is trying something new…", "when": {"met": false}}, {"text": "A new pitch for {active_sp_name}…", "when": {"met": false}}, {"text": "A new pitch for {active_sp_name}…", "when": {"met": true}}],
   yesMsg:["The lab session is booked. {active_sp_name} is grinning.", "Booked; {active_sp_name} can't wait."],
   noMsg:["We'll learn it the old way, in the bullpen.", "The old way, then: bullpen work and feel."],autoResolve:'no',type:'normal',tag:'COACHING',sender:"{pitching_coach_name} (Pitching Coach)",avatar:'⚾',
   yesLabel:'Book the Pitch Lab',noLabel:'Learn It the Old Way',
   yesEffect:{ovr:1},noEffect:{},_budgetCost:'misc_cost_xs',
   _ttl:3},

  {id:'fd_hc_swing',
   // r308 §122.202 in versions. r318 §122.214–215 the line: the swing work is the coach's call; the GM's part is the
   // outside help (money).
   from:"staff:hittingCoach", _gmReason:'money',
   parts:{"open": ["Skipping the hellos: {active_hitter_name} and I are rebuilding the swing this spring.", "Hellos later. {active_hitter_name} wants a new swing, and we're building it this spring.", "Straight to it: {active_hitter_name} is tearing down the swing this spring, and I'm on board."], "ask": ["Spring is the time to do it, and the new swing could be better than the old one.", "If it's going to happen, spring is when, and the new one could be better.", "Spring's the right time, and the result could beat the old swing."], "stakes": ["A swing consultant who does exactly this could spend two weeks of camp with us, {misc_cost_xs}, so it's settled before the season instead of during it.", "I'd like to bring in a swing consultant for two weeks of camp: {misc_cost_xs}, and a lot less risk of {active_hitter_name} being lost at the plate in April.", "There's a consultant who rebuilds swings for a living. Two weeks of camp is {misc_cost_xs}, and it gets the new swing settled by Opening Day."], "close": ["Without it, we'll do it ourselves.", "If not, it's the two of us in the cage.", {"text": "I'm game either way.", "when": {"tone": "warm"}}, {"text": "Your call on the money.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["{active_hitter_name} is rebuilding the swing", "A new swing for {active_hitter_name}", "Help with {active_hitter_name}'s swing"],
   preview:["Skipping the hellos: one of the hitters is rebuilding the swing…", "{active_hitter_name} wants a new swing…"],
   yesMsg:["The consultant is in camp next week.", "Two weeks of camp with the consultant, starting next week."],
   noMsg:["It's the two of us in the cage, then.", "We'll build it ourselves."],autoResolve:'no',type:'normal',tag:'COACHING',sender:"{hitting_coach_name} (Hitting Coach)",avatar:'🏏',
   yesLabel:'Bring In the Consultant',noLabel:'Do It Ourselves',
   yesEffect:{ovr:1},noEffect:{},_budgetCost:'misc_cost_xs',
   _ttl:3},

  {id:'fd_radio', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The flagship station would like the new GM on the pregame show before the first game.", "Our flagship station wants you on the pregame show before the first game.", "The flagship radio station has asked for you on the pregame before the first game."], "ask": ["Ten minutes with the play-by-play voice, the fans' questions, the season ahead. It's the easiest way to meet the people who'll be listening every night.", "Ten minutes with the play-by-play voice and the fans' questions: the easiest way to meet the nightly listeners.", "It's ten minutes, the play-by-play voice, fan questions, and the season; the easiest way to meet the people who listen every night."], "stakes": ["You can also let the work speak first.", "Or you can let the work speak first.", "Letting the work speak first is fine too."], "close": ["Shall we book it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The radio station wants you on the pregame show", "On the radio before the first game?", "The pregame show"],
   preview:["The flagship station would like the new GM on before the first game…", "The pregame show wants you…"],
   yesMsg:["You're booked. They'll call the office before the pregame.", "Booked; they'll call before the pregame."],
   noMsg:["We'll tell them next time.", "Next time, we'll tell them."],autoResolve:'no',type:'good',tag:'MARKETING',sender:'PR Dept.',avatar:'📻',
   yesLabel:'Go On the Show',noLabel:'Let the Work Speak',
   yesEffect:{atmo:2,ownerTrust:1},noEffect:{},
   _ttl:2},

  {id:'fd_open_practice',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:fan_relations",
   parts:{"open": ["The season-ticket holders are asking to see camp.", "Our season-ticket holders want to see camp.", "The season-ticket holders have been asking to watch camp."], "ask": ["We could open a workout to them, with an autograph line after. It costs {misc_cost_xs} for the staff and the security.", "We could open a workout for them with autographs after, {misc_cost_xs} for staff and security.", "An open workout and an autograph line would be {misc_cost_xs} in staff and security."], "stakes": ["It puts the players on their feet for an extra hour. Those fans renew.", "The players are on their feet an extra hour, and those fans renew.", "It's an extra hour for the players, and those fans keep renewing."], "close": ["Shall we?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["An open workout for the season-ticket holders?", "Open camp for season-ticket holders?", "A workout for the fans"],
   preview:["The season-ticket holders are asking to see camp. We could open a workout…", "An open workout…"],
   yesMsg:["The gates open for the workout. The autograph line is already forming.", "Open; the autograph line is already forming."],
   noMsg:["Camp stays closed. We'll send them a letter.", "Closed; we'll write to them."],autoResolve:'no',type:'normal',tag:'MARKETING',sender:'Fan Relations',avatar:'🤝',
   yesLabel:'Open the Workout',noLabel:'Keep Camp Closed',
   yesEffect:{atmo:3,morale:-1},noEffect:{atmo:-1},
   _budgetCost:'misc_cost_xs',_ttl:3},

  {id:'fd_nutrition',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:trainers",
   parts:{"open": ["The clubhouse spread is fast food with a salad bar.", "Right now the clubhouse food is fast food and a salad bar.", "Our clubhouse spread is fast food with a salad bar on the side."], "ask": ["A real nutrition program, with a chef and plans built for each player, runs {misc_cost_sm} for the season.", "A proper program, a chef and a plan for each player, is {misc_cost_sm} for the season.", "{misc_cost_sm} for the season buys a chef and a plan for every player."], "stakes": ["The players feel it by midsummer, when the legs usually go. Without it, they eat what they eat.", "They'd feel it by midsummer, when legs usually go; without it, they eat what they eat.", "By midsummer, when the legs go, they'd feel the difference. Otherwise it's the usual."], "close": ["Hire the chef?", "Your call.", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A nutrition program for the season", "A chef for the clubhouse?", "The clubhouse food"],
   preview:["The clubhouse spread is fast food with a salad bar. A real program…", "A nutrition program…"],
   yesMsg:["The chef starts this week. The players are already asking about the menu.", "The chef starts this week; they're asking about the menu."],
   noMsg:["The spread stays.", "Same spread."],autoResolve:'no',type:'normal',tag:'CULTURE',sender:'Head Trainer',avatar:'🥗',
   yesLabel:'Hire the Chef',noLabel:'Keep the Spread',
   yesEffect:{morale:4},noEffect:{},
   _budgetCost:'misc_cost_sm',_ttl:3},
]);

// ── Other clubs' GMs, through the first spring ─────────────────────────────
// `_rapport`: our standing with that front office (it carries into every trade talk with them).
export const GM_HELLOS = Object.freeze([
  {id:'gm_hello_coffee', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}. We're in the same camp town, and I make a point of meeting every new GM.", "I'm with the {club}, in the same camp town as you, and I like to meet every new GM.", "Hello from the {club}. We share a camp town, and I always meet the new GMs."], "ask": ["Coffee at the complex, no agenda.", "How about coffee at the complex? No agenda.", "Coffee at the complex sometime, with no agenda?"], "stakes": ["We'll be on the phone with each other plenty.", "We'll be talking plenty anyway.", "We'll be on the phone often enough."], "close": ["Let me know.", "Hope to see you.", "Interested?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Coffee at the complex?", "Coffee, no agenda", "A hello from the {club}"],
   preview:["We're in the same camp town, and I make a point of it…", "Coffee at the complex?…"],
   yesMsg:["Coffee it is. A good hour, and a number to call.", "A good hour over coffee, and a number to call."],
   noMsg:["Maybe next spring, then.", "Next spring, perhaps."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'☕',
   yesLabel:'Meet for Coffee',noLabel:'Not This Spring',
   _rapport:{yes:6,no:-2},_ttl:4},

  {id:'gm_hello_dinner',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["Welcome to the league. I run the {club}.", "Welcome to the league, from the {club}.", "Hello and welcome. I'm with the {club}."], "ask": ["I'd like to buy you dinner this week and tell you how this league really works.", "Let me take you to dinner this week and tell you how things really work here.", "Dinner this week, on me? I'll tell you how the league really works."], "stakes": ["Fair warning: I'll ask about your bullpen.", "I'll warn you now: I'll ask about your bullpen.", "Be warned, the bullpen will come up."], "close": ["Interested?", "Let me know.", "Hope you can make it."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Dinner, on me", "Dinner this week?", "Welcome to the league"],
   preview:["Welcome to the league. The {club} would like to buy you dinner…", "Dinner, on me…"],
   // r338 §122.239 the result is the dinner: the league as it stands (GmMeetings.leagueRead)
   yesMsg:["{league_read}"],
   noMsg:["Another time, then.", "Next time, then."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'🍽️',
   yesLabel:'Accept the Invitation',noLabel:'Decline Politely',
   _rapport:{yes:7,no:-3},_ttl:4},

  {id:'gm_hello_golf',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and a few of us GMs play on the off days in camp.", "I'm with the {club}; some of us GMs play golf on camp off days.", "Hello from the {club}. A group of GMs plays on the off days in camp."], "ask": ["We'd like you to join us.", "Join us?", "We'd love to have you."], "stakes": ["Four hours on a golf course with the people you'll be trading with is the best scouting you'll do all spring.", "Four hours with the people you'll trade with is better scouting than anything else this spring.", "It's four hours with your trading partners: the best scouting of the spring."], "close": ["You in?", "Let me know.", "Hope so."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A round on the off day?", "Golf with the GMs", "An off-day round"],
   preview:["A few of us play on the off days in camp…", "Golf on the off day…"],
   yesMsg:["Tee time booked. Your manager will run the off day without you.", "Booked; your manager runs the off day."],
   noMsg:["The group plays every spring. The invitation stands.", "We play every spring; the invitation stands."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'⛳',
   yesLabel:'Join the Round',noLabel:'Pass',
   yesEffect:{manConf:-1},noEffect:{},
   _rapport:{yes:7,no:-2},_ttl:4},

  {id:'gm_hello_heads_up',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and I like to start on the right foot with a new GM.", "I'm with the {club}, and I like to get off on the right foot with a new GM.", "Hello from the {club}. I try to start well with every new GM."], "ask": ["So here's a heads-up: we'll be listening on our veterans this spring, and I'd rather you hear it from me.", "A heads-up, then: we'll take calls on our veterans this spring, and I wanted you to hear it from me first.", "Here's something useful: our veterans are available this spring, and you're hearing it from me."], "stakes": ["If you want the first call when something comes open, say so.", "Say the word and you'll get the first call.", "If you'd like the first call, just tell me."], "close": ["Good luck this spring.", "Welcome to the league.", "Talk soon."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Introducing myself — and a heads-up", "A heads-up from the {club}", "Hello from the {club}"],
   preview:["I like to start on the right foot with a new GM…", "A heads-up from the {club}…"],
   yesMsg:["You'll get the first call.", "The first call is yours."],
   _gmPromise:'veterans',   // r338 §122.239 the first call comes: an offer of one of their veterans (PromisedTalks)
   noMsg:["Glad to. Good luck this spring.", "Anytime. Good luck this spring."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Call Me First',noLabel:'Thanks for the Heads-Up',
   _rapport:{yes:5,no:1},_ttl:4},

  {id:'gm_hello_gripe',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["We haven't met, and I wish this were a friendlier first call. I run the {club}.", "I run the {club}, and I'm sorry our first call isn't friendlier.", "Not the first call I'd have liked. I'm with the {club}."], "ask": ["Someone in your PR office called our park the worst in the league in an interview. Our fans saw it.", "One of your PR people called our ballpark the worst in the league in an interview, and our fans saw it.", "Your PR office called our park the league's worst in an interview. Our fans noticed."], "stakes": ["An apology from you would end it. Standing by it makes your fans happy and me less so.", "An apology from you ends it. Standing by it pleases your fans, not me.", "Apologize and it's over; stand by it and your fans cheer and I don't."], "close": ["Your call.", "I'd appreciate a word.", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Your PR people and our ballpark", "About what your PR office said", "A complaint from the {club}"],
   preview:["We haven't met, and I wish this were a friendlier first call…", "Not the first call I'd have liked…"],
   yesMsg:["Thank you. Consider it done.", "Thanks. It's done."],
   noMsg:["Understood. Our fans will remember it too.", "Understood. Our fans won't forget."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Apologize',noLabel:'Stand By It',
   yesEffect:{atmo:-1},noEffect:{atmo:2},
   _rapport:{yes:6,no:-6},_ttl:4},

  {id:'gm_hello_notes',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and I have a proposal between friends we haven't made yet.", "I'm with the {club}, and I'd like to propose something, as friends we haven't become yet.", "Hello from the {club}, with a proposal between future friends."], "ask": ["We both have scouts at the same games this spring. We could share notes on the clubs neither of us plays much.", "Our scouts are at the same games this spring; we could share notes on the clubs we don't see much.", "We'll have scouts at the same games. Let's share notes on the clubs neither of us plays often."], "stakes": ["Our scouts get a fuller spring, and you and I start out trusting each other. Some GMs keep their notes to themselves.", "Both our scouts get more, and we start with some trust. Some GMs keep their notes, I know.", "Fuller notes for both, and a start on trust. Plenty of GMs keep theirs, though."], "close": ["Interested?", "Let me know.", "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A swap of spring notes?", "Sharing spring notes", "A proposal from the {club}"],
   preview:["A proposal between friends we haven't made yet…", "Share spring notes?…"],
   // r338 §122.239 the notes are real: our scouts' read on the league's players is sharper this season (GmMeetings.notesBonus)
   yesMsg:["Deal. Our notes go out tonight, and your scouts will read the league's players better for them this season.", "Deal. Ours are thorough: your scouts will have a sharper read on the rest of the league this season."],
   _gmPromise:'notes',
   noMsg:["Understood. Plenty of GMs keep theirs.", "Understood; many GMs keep theirs."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📋',
   yesLabel:'Share Notes',noLabel:'Keep Ours',
   _rapport:{yes:6,no:-1},_ttl:4},

  {id:'gm_hello_manager',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and {manager_name} and I go back a long way.", "I'm with the {club}; {manager_name} and I go way back.", "{manager_name} and I have a long history. I run the {club}."], "ask": ["I wanted to say hello before the season gets going. If you want to know how {manager_name} handles a clubhouse, I'm happy to tell you over lunch.", "Before the season starts, hello, and if you'd like to know how {manager_name} runs a clubhouse, I'll tell you over lunch.", "Hello before things get busy. Over lunch, I can tell you how {manager_name} handles a room."], "stakes": ["I'll be honest about it.", "I'll be straight with you.", "Honestly, good and bad."], "close": ["Interested?", "Let me know.", "Lunch sometime?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["I worked with your manager", "About {manager_name}", "Lunch, and your manager"],
   preview:["Your manager and I go back a long way…", "I know {manager_name} well…"],
   // r338 §122.239 the result is the lunch: what the GM told us about our manager (GmMeetings.managerRead)
   yesMsg:["{manager_read}"],
   noMsg:["Another time, then.", "Another time."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Lunch',noLabel:'Another Time',
   yesEffect:{manConf:1},noEffect:{},
   _rapport:{yes:5,no:-1},_ttl:4},
]);

// ── r212 §122.90 Every spring after the first ───────────────────────────────
// A club with a new GM: the new GM reaches out (unless we welcomed them first, from Compose → Other GMs).
export const NEW_GM_HELLOS = Object.freeze([
  {id:'gm_new_hello', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I just took over the {club}, and I'm calling every GM in the league before camp gets busy.", "I'm new with the {club}, calling every GM before camp gets busy.", "New job with the {club}, and I'm calling around before camp."], "ask": ["I don't know this league the way you do yet. I'd like to keep a line open with you, starting with a coffee this spring.", "You know this league better than I do. I'd like a line open between us, starting with coffee this spring.", "I'm still learning the league. Coffee this spring, and a line open after?"], "stakes": ["We'll be talking anyway.", "We'll be dealing with each other soon enough.", "It'll help us both."], "close": ["Interested?", "Let me know.", "Hope so."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["New in the job, and calling around", "A new GM at the {club}", "Hello from the {club}'s new GM"],
   preview:["I just took over the {club}, and I'm calling every GM in the league…", "A new GM, calling around…"],
   yesMsg:["Coffee it is. I'll bring the questions.", "Coffee, then; I'll bring questions."],
   noMsg:["Understood. The line's open when you want it.", "Understood; the line's open."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Meet for Coffee',noLabel:'Too Busy This Spring',
   _rapport:{yes:6,no:-3},_ttl:4},

  {id:'gm_new_ask',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I'm new with the {club}, and I'd rather ask than guess.", "New job with the {club}, and I'd rather ask than guess.", "I just started with the {club}. Asking beats guessing."], "ask": ["How do you handle the owner when the season goes sideways? I won't hold you to anything.", "When a season goes sideways, how do you handle the owner? Nothing's on the record.", "How do you manage an owner when the season turns? I won't quote you."], "stakes": ["A few minutes on the phone would go a long way with me.", "A few minutes on the phone would mean a lot.", "A short call would go a long way."], "close": ["Can you spare a few minutes?", "Let me know.", "Thanks either way."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A new GM asking for advice", "Advice for a new GM?", "A question from the {club}"],
   preview:["I'm new with the {club}, and I'd rather ask than guess…", "A new GM's question…"],
   yesMsg:["Thank you. That was more help than you know.", "Thanks. More help than you know."],
   noMsg:["Fair enough. Another time.", "Fair. Another time."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Take the Call',noLabel:'Keep It Short',
   _rapport:{yes:7,no:-2},_ttl:4},

  {id:'gm_new_dinner',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["The {club} have a new GM, and that's me.", "I'm the new GM of the {club}.", "New in the job with the {club}: that's me."], "ask": ["I'd like to buy you dinner this week, no agenda.", "Dinner this week, on me, with no agenda?", "Let me take you to dinner this week. No agenda."], "stakes": ["Fair warning: I'm going to ask what my predecessor got wrong.", "Be warned: I'll ask what my predecessor got wrong.", "I will ask what the last GM here got wrong, fair warning."], "close": ["Interested?", "Let me know.", "Hope you can make it."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Dinner with the new GM in town?", "Dinner with the {club}'s new GM", "A new GM, a dinner"],
   preview:["The {club} have a new GM, and that's me. Dinner this week?…", "Dinner with the new GM?…"],
   yesMsg:["Dinner it is. I'll take notes.", "Dinner; I'll bring a notebook."],
   noMsg:["Another time, then.", "Another time."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'🍽️',
   yesLabel:'Accept the Invitation',noLabel:'Decline Politely',
   _rapport:{yes:7,no:-3},_ttl:4},

  {id:'gm_new_cleanslate',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club} now.", "I'm the new GM of the {club}.", "The {club} are mine to run now."], "ask": ["Whatever you and the last regime here had going on, good or bad, I'd like us to start clean.", "Whatever happened between you and the last regime, good or bad, I'd like a clean start.", "Good or bad, whatever you had with the people before me, I'd like to start fresh."], "stakes": ["If you're willing, I'd like our first conversation to be a friendly one, not a negotiation.", "If you're up for it, let's make the first conversation friendly, not a negotiation.", "I'd like our first talk to be friendly, not a negotiation, if you're willing."], "close": ["What do you say?", "Let me know.", "Hope so."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A clean slate with the {club}", "Starting clean", "A fresh start with the {club}"],
   preview:["I know you and the last regime here had your history…", "A clean slate…"],
   yesMsg:["A clean slate. I'm glad.", "Clean slate. Glad to hear it."],
   noMsg:["Fair. We'll see how it goes.", "Fair enough. We'll see."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'A Clean Slate',noLabel:'We\'ll See',
   _rapport:{yes:8,no:-1},_ttl:4},

  {id:'gm_new_scouts',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I just took over the {club}, and I'm rebuilding the scouting staff.", "I'm new with the {club} and rebuilding the scouting staff.", "New job at the {club}, and a new scouting staff to build."], "ask": ["While they get settled, I'd swap notes with you on the clubs neither of us sees much.", "While they settle in, I'd like to swap notes on the clubs we don't see much.", "Until they settle, could we share notes on the clubs neither of us sees often?"], "stakes": ["It helps me now, and I won't forget who helped.", "It helps me now, and I'll remember.", "It'd help me now, and I don't forget favors."], "close": ["Interested?", "Let me know.", "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["New GM, new scouts, an offer", "A notes swap with the {club}?", "New scouts at the {club}"],
   preview:["I just took over the {club} and I'm rebuilding the scouting staff…", "A new GM with new scouts…"],
   // r338 §122.239 a swap: their notes come to us too (GmMeetings.notesBonus)
   yesMsg:["Thank you. I won't forget it, and our notes come your way too: a sharper read on the league's players this season.", "Thanks. Ours are yours as well; your scouts will see the league better this season."],
   _gmPromise:'notes',
   noMsg:["Understood. Plenty of GMs keep theirs.", "Understood; many keep theirs."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📋',
   yesLabel:'Share Notes',noLabel:'Keep Ours',
   _rapport:{yes:7,no:-1},_ttl:4},
]);

// A club we've never traded with: its GM reaches out to start something.
export const LATER_HELLOS = Object.freeze([
  {id:'gm_later_never', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and I noticed we've never made a deal with you.", "With the {club} here. We've never made a deal, you and us.", "I'm with the {club}, and somehow we've never done a deal."], "ask": ["That's on both of us. I'd like to fix it, starting with a coffee this spring.", "Both our faults. Coffee this spring, to start fixing it?", "I'd like to change that, starting with coffee this spring."], "stakes": ["An honest look at what each of us needs.", "We'd each say honestly what we need.", "Just an honest look at what we each need."], "close": ["Interested?", "Let me know.", "Hope so."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["We've never made a deal", "Coffee, and a first deal?", "Let's fix that"],
   preview:["I noticed the {club} have never made a deal with you…", "We've never made a deal…"],
   yesMsg:["Good. Bring your wish list and I'll bring mine.", "Good. Bring your list; I'll bring mine."],
   noMsg:["Understood. Maybe next spring.", "Next spring, maybe."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Meet for Coffee',noLabel:'Not This Spring',
   _rapport:{yes:6,no:-2},_ttl:4},

  {id:'gm_later_golf',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}, and we've traded with everyone but each other.", "I'm with the {club}. We've dealt with everyone except each other.", "The {club} here. Somehow we've never traded with you."], "ask": ["A few of us play on the off days in camp. Join us.", "A few of us golf on camp off days; come along.", "Some of us play golf on the off days in camp. Join us?"], "stakes": ["Let's see whether there's a deal to be made somewhere down the road.", "Maybe there's a deal in it down the road.", "We'll see if there's a deal in our future."], "close": ["You in?", "Let me know.", "Interested?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A round, and maybe a start", "Golf in camp?", "A round with the {club}"],
   preview:["We've traded with everyone but each other…", "Golf on a camp off day…"],
   yesMsg:["Tee time booked. Your manager will run the off day without you.", "Booked. Your manager will run the off day."],
   noMsg:["The invitation stands.", "The offer stands."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'⛳',
   yesLabel:'Join the Round',noLabel:'Pass',
   yesEffect:{manConf:-1},noEffect:{},
   _rapport:{yes:7,no:-2},_ttl:4},

  {id:'gm_later_needs',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}. We haven't done business, so let me start by being open.", "With the {club}. We've never traded, so I'll start by being open.", "I'm with the {club}, and since we've never done business, here's me being open."], "ask": ["We need pitching, and we're willing to move a bat for it.", "We need pitching and will move a bat to get it.", "Pitching is what we need, and a bat is what we'd give."], "stakes": ["I'd rather you hear that from me than through the grapevine. If you want to keep talking, say so.", "Better from me than the grapevine. Say so if you want to talk more.", "You'd hear it anyway; I'd rather it came from me. Let me know if you want to talk."], "close": ["Your move.", "Let me know.", "Interested?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Telling you what we need", "What the {club} need", "Pitching for a bat"],
   preview:["We haven't done business, so let me start by being open…", "What we need…"],
   yesMsg:["Good. We'll talk again soon.", "Good; soon."],
   _gmPromise:'pitching',   // r338 §122.239 the talk comes: a bat for one of our pitchers (PromisedTalks)
   noMsg:["Understood. The offer to talk stands.", "Understood; the line's open."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Keep Talking',noLabel:'Thanks, Not Now',
   _rapport:{yes:5,no:0},_ttl:4},

  {id:'gm_later_mend',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}. We've never found a deal, and I think I know why: I've come in too hard every time.", "With the {club}. We've never managed a deal, and I suspect it's because I push too hard.", "I'm with the {club}; no deals between us, and I think that's my doing. I come in too hard."], "ask": ["I'd like to start over this spring.", "I'd like a fresh start this spring.", "Let's start over this spring."], "stakes": ["A lunch, and no talk of players.", "Lunch, with no player talk.", "Just lunch. No players."], "close": ["What do you say?", "Let me know.", "Interested?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Starting over, if you're willing", "A fresh start?", "Lunch, no players"],
   preview:["We've never found a deal, and I think I know why…", "Starting over…"],
   yesMsg:["Lunch it is. I'll leave the player talk at the door.", "Lunch; no player talk."],
   noMsg:["Another time, then.", "Another time."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📞',
   yesLabel:'Lunch',noLabel:'Another Time',
   _rapport:{yes:7,no:-2},_ttl:4},

  {id:'gm_later_notes',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:other_gms",
   parts:{"open": ["I run the {club}. We've never traded, but our scouts sit at the same spring games.", "With the {club}. No trades between us, but our scouts are at the same spring games.", "I'm with the {club}; we've never traded, and our scouts share spring games."], "ask": ["Sharing notes on the clubs neither of us sees much would help both of us.", "Swapping notes on the clubs neither of us sees much would help us both.", "We could share notes on the clubs we rarely see."], "stakes": ["It's an easy way to start trusting each other.", "And it's an easy start on trust.", "It's a simple way to build some trust."], "close": ["Interested?", "Let me know.", "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A swap of spring notes", "Spring notes, shared?", "A notes swap with the {club}"],
   preview:["We've never traded, but our scouts sit at the same games…", "Share spring notes?…"],
   // r338 §122.239 the notes are real (GmMeetings.notesBonus)
   yesMsg:["Deal. Our notes go out tonight, and your scouts will read the league's players better for them this season.", "Deal. You'll see how thorough ours are: a sharper read on the rest of the league, all season."],
   _gmPromise:'notes',
   noMsg:["Understood. Plenty of GMs keep theirs.", "Understood; many keep theirs."],autoResolve:'no',type:'normal',tag:'TRADE',sender:'{gm} ({club} GM)',avatar:'📋',
   yesLabel:'Share Notes',noLabel:'Keep Ours',
   _rapport:{yes:6,no:-1},_ttl:4},
]);

/** r304 §122.196 retired first-day messages, kept so an old save's history still reads (none is sent). */
export const FIRST_DAY_RETIRED = Object.freeze([
    {id:'fd_mgr_captain',_retired:true,_retiredWhy:'merged into x3 (its firstday angle, §122.196)',autoResolve:'no',autoResolveTax:{manConf:-1},type:'normal',tag:'CULTURE',sender:"{manager_name} (Manager)",avatar:'📋',
     subject:"A captain, before the first game?",
     preview:"We haven't had a captain in years. Some of the players want one…",
     body:"We haven't had a captain in years, and some of the players want one. The room points at {active_hitter_name}. A captain gives the clubhouse one voice when things go sideways, and some of the veterans won't like being passed over. I'd rather wait and see who leads, but this is a front office decision.",
     yesLabel:'Name a Captain',noLabel:'Wait and See',
     yesEffect:{morale:3,manConf:-1},noEffect:{manConf:1},
     yesMsg:"{active_hitter_name} gets the C. We'll announce it before the first game.",
     noMsg:"We wait. The leaders will show themselves.",
     _ttl:3},
]);
