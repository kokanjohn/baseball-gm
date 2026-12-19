/**
 * data/cards-moments.js
 * §80 First moments — the cards that mark a club's milestones:
 *   takeover       the day the GM takes over the club (a new team)
 *   camp_open      the first day of spring camp (every season after the first)
 *   spring_opener  before the first spring game of a season
 *   opening_day    before the first regular-season game
 *
 * Each moment has many versions. `_when` narrows a version to a situation
 * (all keys optional):
 *   archetypes: [ids]           the owner's archetype
 *   season:     'first' | 'returning'
 *   last:       'winning' | 'losing'   last season's record (returning only)
 *   funds:      'flush' | 'tight'      Club Funds against the payroll target
 * CardEngine.deliverMomentCard picks among the versions that fit, preferring
 * ones this device has never shown (across every team and season), so a new
 * team or a new season never opens on the same message twice in a row.
 * Card shape is the pool's (cards-pool.js); tokens resolve the same way.
 */

export const MOMENT_CARDS = Object.freeze({

  // ── The day the GM takes over ───────────────────────────────────────────
  takeover: [
    {id:'mo_take_presser',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The {team_city} press corps wants its first look at you.", "{team_city}'s press corps is ready for its first look at you.", "Your introductory press conference is set; the {team_city} press wants a look."], "ask": ["We have a podium, a backdrop and the questions they'll ask: the roster, the payroll and what fans should expect this year.", "Podium, backdrop, and the questions you'll get: the roster, the payroll, what fans should expect.", "We've set the podium and the backdrop. They'll ask about the roster, the payroll and this year."], "stakes": ["Promise a winner out loud and the fan base will love it today, but they will hold you to it: at the end of the season, a winning record pays off with the fans, and a losing one costs you with them and with ownership. Keep it measured and the stands stay quieter, and nobody has a promise to remember.", "Promise a winner and the fans love it today, and hold you to it: a winning record pays off at season's end, a losing one costs you with them and ownership. Keep it measured and it's quieter, with no promise to remember.", "A promise to win thrills the fans now; at season's end, a winning record pays off and a losing one costs you with fans and ownership. Measured words keep it quiet and promise nothing."], "close": ["How do you want to play it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Your introductory press conference is set", "Your first press conference", "Meeting the press"],
   preview:["The press corps wants its first look at you…", "Your introductory press conference…"],
   yesMsg:["Headline tomorrow: \"New GM: We're Here to Win Now.\" Our phones lit up.", "Tomorrow's headline: \"New GM: We're Here to Win Now.\" The phones lit up."],
   noMsg:["A steady first impression. One columnist called it \"refreshingly honest.\" We'll take that.", "Steady. A columnist called it \"refreshingly honest.\" We'll take it."], _promise:{yes:{kind:'presser_winner',when:'season_end'}},type:'good',tag:'CULTURE',sender:'PR Dept.',avatar:'🎤',
     yesLabel:'Promise a Winner',noLabel:'Keep It Measured',
     yesEffect:{atmo:4,ownerTrust:-2},noEffect:{atmo:1,ownerTrust:2},
     },

    {id:'mo_take_owner_dinner',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"owner",
   parts:{"open": [{"text": "Welcome aboard. I didn't bring you here to rebuild — I brought you here to win.", "when": {"met": false}}, {"text": "Welcome. I didn't hire you to rebuild; I hired you to win.", "when": {"met": false}}, {"text": "Welcome aboard. This isn't a rebuild. I brought you here to win.", "when": {"met": false}}, {"text": "I didn't bring you here to rebuild — I brought you here to win.", "when": {"met": true}}, {"text": "I didn't hire you to rebuild; I hired you to win.", "when": {"met": true}}, {"text": "This isn't a rebuild. I brought you here to win.", "when": {"met": true}}], "ask": ["I'll ask you over dinner tonight, so think about it now: what should I expect this year? My target for this season is {win_target} wins, and I'll hold you to it at the season-end review.", "Over dinner tonight I'll ask what to expect this year, so think about it. My target is {win_target} wins, and I'll hold you to it at the season-end review.", "At dinner tonight I'll want to know what to expect. My target is {win_target} wins, and the season-end review will hold you to it."], "stakes": ["Tell me we're here to win and you'll have me in your corner from the first night (and the players will hear about it), but I'll want {win_target_up}. Ask for patience and the target stays at {win_target} — I just won't love hearing it on your first night.", "Say we're here to win and I'm in your corner from tonight, and the players will hear, but I'll want {win_target_up}. Ask for patience and it stays {win_target}, though I won't love it.", "If we're here to win, I'm with you from the first night and the players will know it, and the target is {win_target_up}. Patience keeps it at {win_target}, and disappoints me a little."], "close": ["See you tonight.", "Think it over.", "Dinner's at seven."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Dinner tonight — what are we promising?", "Dinner, and a promise", "What are we promising?"],
   preview:[{"text": "Welcome aboard. I didn't bring you here to rebuild…", "when": {"met": false}}, {"text": "Welcome. I brought you here to win…", "when": {"met": false}}, {"text": "I didn't bring you here to rebuild…", "when": {"met": true}}],
   yesMsg:["That's what I wanted to hear. {win_target_up} wins — I'll be watching.", "Good. {win_target_up} wins; I'll be watching."],
   noMsg:["Patience. Fine. {win_target} wins, and I'll be counting.", "Patience, then. {win_target} wins, and I'm counting."],type:'normal',tag:'OWNERSHIP',sender:'{owner_name}',avatar:'🍽️',_when:{archetypes:['empire','contender']},
     yesLabel:'We\'re Here to Win',noLabel:'Ask for Patience',
     yesEffect:{ownerTrust:4,morale:1,winTarget:3},noEffect:{ownerTrust:-2},
     },

    {id:'mo_take_owner_note',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:front_office",
   parts:{"open": ["This was waiting on your new desk when you got in, in {owner_name}'s handwriting: \"We hired you for the long run. Build it the right way — I'd rather be patient than lucky.\"", "A handwritten note from {owner_name} was on your desk this morning: \"We hired you for the long run. Build it the right way — I'd rather be patient than lucky.\"", "{owner_name} left a note on your desk, by hand: \"We hired you for the long run. Build it the right way — I'd rather be patient than lucky.\""], "ask": ["Ownership is offering to hold a town hall with the season-ticket holders to set expectations together.", "Ownership would like to hold a town hall with the season-ticket holders, setting expectations together.", "There's an offer from ownership: a joint town hall with the season-ticket holders."], "stakes": ["Doing it alongside them pleases ownership and wins over the season-ticket holders. Letting the work introduce you is fine with ownership, just quieter in the stands.", "Doing it together pleases ownership and wins the season-ticket holders. Letting the work speak is fine with them, and quieter.", "A joint town hall wins over ownership and the season-ticket holders; letting your work introduce you is fine, just quieter."], "close": ["Your call.", "How would you like to start?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["A handwritten note from ownership", "A note on your desk", "From {owner_name}, by hand"],
   preview:["This was waiting on your new desk when you got in…", "A note from ownership…"],
   yesMsg:["Packed room. Tough questions, honest answers. Ownership was pleased.", "A packed room and honest answers. Ownership was pleased."],
   noMsg:["A quiet start. Ownership respects it — for now.", "A quiet start, which ownership respects for now."],type:'normal',tag:'OWNERSHIP',sender:"Front Office",relay:"{owner_name}",avatar:'✉️',_when:{archetypes:['ember','lab','institution']},
     yesLabel:'Hold the Town Hall Together',noLabel:'Let the Work Introduce Me',
     yesEffect:{ownerTrust:3,atmo:2},noEffect:{ownerTrust:1},
     },

    {id:'mo_take_gambler', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"owner",
   parts:{"open": ["First day, let's make some noise.", "It's your first day. Let's make some noise.", "Day one: time to make noise."], "ask": ["A billboard on the interstate: your face, the words 'New Era'. It costs {misc_cost_xs}.", "I want a billboard on the interstate, your face and 'New Era', for {misc_cost_xs}.", "Picture it: the interstate, your face, 'New Era'. {misc_cost_xs}."], "stakes": ["The fans would notice it, and I'd love it. Or are you a quiet type? I can't tell yet — keeping quiet saves the money, but I'll be a little disappointed.", "Fans would see it and I'd love it. Unless you're the quiet type; that saves money and disappoints me a little.", "The fans would notice and I'd be thrilled. If you're the quiet kind, you save the money and let me down a bit."], "close": ["What do you say?", "Well?", "Your move."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Let's make some noise", "A billboard on the interstate?", "Day one, and some noise"],
   preview:["First day — let's make some noise…", "A billboard?…"],
   yesMsg:["It goes up in two days. Somebody will draw a mustache on it the day after. I love it.", "Up in a couple of days, mustache by the next. I love it."],
   noMsg:["Quiet. Interesting.", "Quiet, then. Interesting."],type:'normal',tag:'OWNERSHIP',sender:'{owner_name}',avatar:'🎲',_when:{archetypes:['gambler']},
     yesLabel:'Put Up the Billboard',noLabel:'Stay Quiet',
     yesEffect:{atmo:4,ownerTrust:2},noEffect:{ownerTrust:-1},
     _budgetCost:'misc_cost_xs'},

    {id:'mo_take_manager', _style:{yes:'outgoing', no:'quiet'}, _gmReason:'staff',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["New GM usually means a new manager eventually. I'd rather know now.", "A new GM usually means a new manager sooner or later, and I'd rather know where I stand.", "New GMs bring their own managers eventually. I'd like to know now."], "ask": ["Do I have your support going into camp, or am I auditioning?", "Am I your manager going into camp, or am I auditioning?", "Going into camp: do I have your support, or is this an audition?"], "stakes": ["Say it publicly and it settles me and the clubhouse. If you'd rather let the season decide, I understand — it keeps your options open, and ownership will like that. I'll feel it, though.", "A public word settles me and the clubhouse. Letting the season decide keeps your options open, and ownership will like it; I'll feel it.", "Support me publicly and the room settles. Leave it to the season and you keep options, which ownership likes, and I'll know."], "close": ["Where do I stand?", "I'd like to know.", "Your call."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Before camp — where do I stand?", "Where do I stand?", "Am I your manager?"],
   preview:["New GM usually means a new manager eventually. I'd rather know now…", "Where do I stand?…"],
   yesMsg:["Thank you. The clubhouse heard before I got back downstairs.", "Thanks. The clubhouse knew before I was back downstairs."],
   noMsg:["Fair enough. It'll be a tight camp — and everyone in it will know why.", "Fair. A tight camp, and everyone will know why."],type:'normal',tag:'COACHING',sender:'{manager_name} (Manager)',avatar:'📋',
     yesLabel:'Public Support',noLabel:'"The Season Decides"',
     yesEffect:{manConf:6,morale:2},noEffect:{manConf:-3,ownerTrust:1},
     },

    {id:'mo_take_clubhouse', _style:{yes:'outgoing', no:'quiet'}, _gmReason:'relations', _beforeFirstGame:true,
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:benchCoach",
   parts:{"open": ["The players want a clubhouse meeting before the first game.", "Before the first game, the players would like a clubhouse meeting.", "The players are asking for a meeting with you before the first game."], "ask": ["The veterans want to know if you're going to blow it up. Some of the kids just want a look at the new GM.", "The veterans want to know whether you'll blow it up; some of the kids just want to see who's in charge now.", "Veterans want to know if it's all being torn down. The kids want to know who you are."], "stakes": ["Speaking to the whole room gives them the bigger lift. Meeting them one at a time over the week is a smaller lift, but it leaves the room to our manager, {manager_name}, who'd appreciate that.", "The whole room lifts them more. One at a time over the week is smaller, and leaves the room to {manager_name}, who'd like that.", "Address them all for the bigger lift, or meet them one by one this week, which leaves the room to {manager_name}, gratefully."], "close": ["Your call.", {"text": "I'd love to see you in there.", "when": {"tone": "warm"}}, {"text": "Either way works.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The players are waiting to meet you", "A clubhouse meeting?", "The players want to meet you"],
   preview:["The players want a clubhouse meeting before the first game…", "The players want to meet you…"],
   yesMsg:["Short, direct, no promises you can't keep. A couple of the veterans nodded. That's a good sign.", "Short and direct. A couple of veterans nodded: a good sign."],
   noMsg:["Slower, but personal. A few of them mentioned it to the beat writers.", "Slower and personal; a few told the beat writers."],type:'normal',tag:'CULTURE',sender:'{bench_coach_name} (Bench Coach)',avatar:'🧢',
     yesLabel:'Address the Whole Room',noLabel:'One at a Time',
     yesEffect:{morale:3},noEffect:{morale:1,manConf:1},
     // r423 §122.321 what comes of it: the bench coach on how the talk landed; two notes from the one-to-ones, each
     // something to act on; left unanswered, the manager holds it (ClubhouseMeeting.js). The manager remembers being left the room.
     _promise:{ yes:{kind:'room_address', afterDays:[1.6, 2.4]},
                no:[{kind:'one_on_one', afterDays:[2, 3], params:{n:1}}, {kind:'one_on_one', afterDays:[5, 6.5], params:{n:2}}],
                skip:{kind:'manager_meeting', afterDays:[0.9, 1.3]} },
     _relNo:{mgr_nm:2},
     },

    {id:'mo_take_tight',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:finance",
   parts:{"open": [{"text": "Welcome. Before you spend a dollar — we're thinner than the brochure says.", "when": {"met": false}}, {"text": "Welcome. Before any spending: we're thinner than the brochure suggests.", "when": {"met": false}}, {"text": "Welcome aboard. First, the money is tighter than the brochure says.", "when": {"met": false}}, {"text": "Before you spend a dollar — we're thinner than the brochure says.", "when": {"met": true}}, {"text": "Before any spending: we're thinner than the brochure suggests.", "when": {"met": true}}, {"text": "First, the money is tighter than the brochure says.", "when": {"met": true}}], "ask": ["Payroll runs every two weeks, and the gate won't carry us until the weather turns. I'd like a spending freeze on non-baseball items through camp.", "Payroll is every two weeks, and the gate won't carry us until it warms up. I want a freeze on non-baseball spending through camp.", "With payroll every two weeks and the gate weak until the weather turns, I'd freeze non-baseball spending through camp."], "stakes": ["A freeze earns ownership's trust, though the fans will notice thinner extras on game days. Full speed keeps the ballpark lively.", "A freeze wins ownership's trust and thins the game-day extras; full speed keeps the park lively.", "Freezing earns trust upstairs and costs the fans some extras. Full speed keeps things lively."], "close": ["Your call.", "How would you like to handle it?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The books are thin", "Thinner than the brochure", "A spending freeze?"],
   preview:[{"text": "Welcome. Before you spend a dollar — we're thinner than the brochure says…", "when": {"met": false}}, {"text": "The books are thin…", "when": {"met": false}}, {"text": "The books are thin…", "when": {"met": true}}],
   yesMsg:["Freeze is in place. I'm breathing easier. Somebody cancelled the fruit trays.", "Frozen. I'm breathing easier; the fruit trays are gone."],
   noMsg:["Full speed it is. Your call — I'm updating the spreadsheet.", "Full speed. I'm updating the spreadsheet."],type:'normal',tag:'FINANCE',sender:'{cfo_name} (CFO)',avatar:'💼',_when:{funds:'tight'},
     yesLabel:'Freeze Non-Baseball Spending',noLabel:'Full Speed',
     yesEffect:{ownerTrust:2,atmo:-1},noEffect:{atmo:1},
     },

    {id:'mo_take_fans', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{"open": ["Word got out. A few hundred fans are outside the {team_nickname} team store hoping to catch you.", "A few hundred fans are outside the {team_nickname} team store, hoping to see you. Word got out.", "The word's out: there's a crowd of a few hundred at the {team_nickname} team store, waiting for you."], "ask": ["We can set up a table out front so you can shake hands and take their questions for an hour, which would win over some fans on day one.", "An hour out front, meeting people and answering their questions, would win some fans on day one.", "An hour at a table out front, hearing what they want from the club, would make some fans for life on day one."], "stakes": ["Or we tell the crowd you're in meetings all day, and the people who waited go home a little let down.", "Or we say you're in meetings, and the ones who waited go home disappointed.", "If you're in meetings all day, the people waiting leave a bit let down."], "close": ["Shall we set up the table?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Fans are lined up outside the team store", "A crowd at the team store", "Fans waiting to meet you"],
   preview:["Word got out — a crowd is gathering at the team store…", "Fans at the team store…"],
   yesMsg:["An hour turned into two. A kid asked if you'd trade for a favorite player from another club. You said you'd look into it.", "An hour became two. One kid asked you to trade for a favorite player; you promised to look into it."],
   noMsg:["The crowd thinned out early. Somebody posted a photo of the closed blinds.", "The crowd drifted off. Someone posted the closed blinds."],type:'good',tag:'CULTURE',sender:'Community Relations',avatar:'📣',
     yesLabel:'Go Out and Meet Them',noLabel:'Stay in Meetings',
     yesEffect:{atmo:2},noEffect:{atmo:-1},
     },
  ],

  // ── First day of camp (seasons after the first) ─────────────────────────
  camp_open: [
    {id:'mo_camp_win_hangover', _retired:true, _retiredWhy:'r318 §122.214–215 the line: how hard camp opens is the manager\'s (pregame work); no GM angle',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["Coming off {last_record}, everybody walked in smiling. That's what scares me.", "After {last_record}, they all walked in smiling, and that worries me.", "Everyone came in smiling after {last_record}. That scares me a little."], "ask": ["I want to open camp with a hard week — set the tone that last year is over. The players won't enjoy it.", "I'd like a hard first week to make it clear last year is over. They won't enjoy it.", "A hard week to start camp would tell them last year's done; they won't like it."], "stakes": ["Or we ride the good feeling and ease them in, which keeps the room happy — but I'll be watching the first three weeks: a good start proves you right, and if it's a bad one, I'll say so.", "Or we ride the feeling and ease in, which keeps them happy, and I'll watch the first three weeks: a good start proves you right; a bad one, and I'll say so.", "Easing in keeps the good mood. I'll be watching the first three weeks, and if they go badly, I'll say so."], "close": ["Your call.", {"text": "I'd value your backing.", "when": {"tone": "warm"}}, {"text": "I'll run it either way.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Camp opens — avoiding a hangover", "Last year is over", "Camp, after a good year"],
   preview:["Coming off {last_record}, everybody walked in smiling. That scares me…", "Everyone came in smiling…"],
   yesMsg:["Seven a.m. fielding drills on day one. Nobody's smiling now, and that was the point.", "7 a.m. drills on day one. No smiles now, which was the point."],
   noMsg:["A loose first week. Laughs in the clubhouse. I'm watching closely.", "A loose week, with laughs. I'm watching."], _promise:{no:{kind:'hangover',afterDays:21}},type:'normal',tag:'COACHING',sender:'{manager_name} (Manager)',avatar:'📋',_when:{last:'winning'},
     yesLabel:'Hard Week — Last Year Is Over',noLabel:'Ride the Good Feeling',
     yesEffect:{manConf:3,morale:-1},noEffect:{morale:3},
     },

    {id:'mo_camp_lose_reset', _style:{yes:'outgoing', no:'quiet'}, _gmReason:'relations',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["After {last_record}, the room still feels heavy.", "The room still feels last season's {last_record}.", "{last_record} is still hanging over the room."], "ask": ["I want you in there on day one — the GM saying out loud that this year is different. Hearing it from you would lift them more than hearing it from me.", "I'd like you in there on day one, saying out loud this year is different; it means more from you than from me.", "Come in on day one and tell them this year is different. From you, it lifts them more."], "stakes": ["Or I handle it myself and you stay upstairs; I'd take that as trust.", "Or I handle it and you stay upstairs, which I'd take as trust.", "If you'd rather, I handle it, and I'll take that as trust."], "close": ["Your call.", {"text": "I'd love to have you there.", "when": {"tone": "warm"}}, {"text": "Either way, I'll handle it.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?", {"text": "You've always spoken to the room yourself. Same again?", "when": {"gmStyle": "outgoing"}}, {"text": "You usually leave the room to me. Same again?", "when": {"gmStyle": "quiet"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Camp opens — the room still feels last season", "A heavy room", "This year is different"],
   preview:["After {last_record}, the room still feels heavy…", "The room still feels last season…"],
   yesMsg:["You named last season for what it was and said it was over. The room exhaled.", "You called last season what it was, and said it was over. The room exhaled."],
   noMsg:["I took it. They noticed who was in the room and who wasn't.", "I did it. They noticed who was there and who wasn't."],type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',_when:{last:'losing'},
     yesLabel:'I\'ll Address Them',noLabel:'You Handle It',
     yesEffect:{morale:3,manConf:-1},noEffect:{manConf:3},
     },

    {id:'mo_camp_report_early',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:clubhouse",
   parts:{"open": ["More than a dozen players reported before the official date — the clubhouse is already full.", "Over a dozen players are here before report day; the clubhouse is already full.", "The clubhouse is full: more than a dozen players reported early."], "ask": ["I can open the facility and bring in the full kitchen staff now ({misc_cost_xs}), a good signal to the players who showed up early.", "Opening everything with the full kitchen staff now is {misc_cost_xs}, and it tells the early players we noticed.", "For {misc_cost_xs}, I'd open the whole facility and the kitchen now, which the early arrivals would appreciate."], "stakes": ["Or we keep reduced hours until report day and save the money, though the players will notice.", "Or reduced hours until report day, saving the money; they'll notice.", "Reduced hours until report day saves money, and the players will see it."], "close": ["Your call.", "What would you like?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Half the roster reported early", "Players reporting early", "A full clubhouse, early"],
   preview:["More than a dozen players showed up before report day…", "Players reporting early…"],
   yesMsg:["Kitchen open, cages open. The players noticed we met them halfway.", "Everything's open. They noticed we met them halfway."],
   noMsg:["Reduced hours. A couple of veterans grumbled about cold sandwiches.", "Reduced hours, and grumbling about cold sandwiches."],type:'good',tag:'CULTURE',sender:'Clubhouse Manager',avatar:'🧳',
     yesLabel:'Open Everything Now',noLabel:'Reduced Hours Until Report Day',
     yesEffect:{morale:3},noEffect:{morale:-1},
     _budgetCost:'misc_cost_xs'},

    {id:'mo_camp_owner_visit', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"owner",
   parts:{"open": ["I'd like to speak to the full squad on the first morning of camp — the season's expectations, straight from me.", "On the first morning of camp, I want to address the whole squad about this season's expectations.", "I want to talk to the players on camp's first morning: the expectations, from me."], "ask": ["I know managers hate it, and ours, {manager_name}, may feel undercut.", "Managers hate it, I know, and {manager_name} may feel undercut.", "{manager_name} may feel undercut; managers hate this."], "stakes": ["If you'd rather I watch from the stands, say so. {manager_name} will appreciate it. I'll be less happy.", "If you want me in the stands instead, tell me; {manager_name} will be grateful, and I'll be less happy.", "Say the word and I'll watch from the stands, to {manager_name}'s relief and my disappointment."], "close": ["Your call.", "Let me know.", "What do you say?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["I'd like to address camp", "A word to the squad", "The first morning of camp"],
   preview:["I'd like to say a few words to the team on the first morning…", "I want to address camp…"],
   yesMsg:["Ten minutes, no notes. I think they heard me. {manager_name}'s jaw was tight.", "Ten minutes, no notes; they heard me. {manager_name} looked tense."],
   noMsg:["I watched from behind the backstop.", "I watched from behind the backstop."],type:'normal',tag:'OWNERSHIP',sender:'{owner_name}',avatar:'🏟️',
     yesLabel:'Speak to Camp',noLabel:'Ask Them to Watch',
     yesEffect:{ownerTrust:3,manConf:-2},noEffect:{ownerTrust:-2,manConf:2},
     },

    {id:'mo_camp_tight_funds',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:finance",
   parts:{"open": ["The books came out of the winter thin.", "We came out of the winter with thin books.", "The winter left the books thin."], "ask": ["I'd like to trim camp — fewer non-roster invites, a shorter travel list, standard buses instead of the premium coaches. It saves {misc_cost_sm}.", "I want to trim camp: fewer non-roster invites, a shorter travel list, standard buses for the day trips. That saves {misc_cost_sm}.", "A trimmed camp, with fewer invites, a shorter travel list and standard buses instead of premium coaches, saves {misc_cost_sm}."], "stakes": ["Ownership will be pleased, but the players will feel a cheaper spring. A full camp keeps them happy.", "Ownership will like it; the players will feel the cheaper spring. A full camp keeps them happy.", "It pleases ownership and shortchanges the players; a full camp keeps them content."], "close": ["Your call.", "How would you like to handle it?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Camp budget — a trimmed spring", "A cheaper camp?", "Trimming camp"],
   preview:["The books came out of the winter thin. I'd like to trim camp…", "A trimmed spring…"],
   yesMsg:["Trimmed. The spreadsheet looks better. The bus rides got longer.", "Trimmed. Better spreadsheet, longer bus rides."],
   noMsg:["Full camp. Noted.", "A full camp. Noted."],type:'normal',tag:'FINANCE',sender:'{cfo_name} (CFO)',avatar:'💼',_when:{funds:'tight'},
     yesLabel:'Trim Camp',noLabel:'Full Camp',
     yesEffect:{morale:-2,ownerTrust:2},noEffect:{morale:1},
     _budgetCost:{no:'misc_cost_sm'}},

    {id:'mo_camp_flush',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:ops",
   parts:{"open": ["With the books healthy, we can finish the new hitting tunnels and the recovery room at the spring complex.", "The books are healthy, so we can finish the hitting tunnels and the recovery room at the spring complex.", "With money in the bank, the spring complex's new hitting tunnels and recovery room can be finished."], "ask": ["It's {misc_cost_sm}. The crews need about a week, so the players would have them for most of camp, and the fans will hear about it.", "{misc_cost_sm}, and about a week of work; the players get them for most of camp, and fans will hear.", "For {misc_cost_sm} and a week, the players have them for most of camp, and word gets out."], "stakes": ["Pushing it to next winter keeps the money in the bank.", "Or it waits for next winter and the money stays put.", "Next winter is the other option, with the money banked."], "close": ["Finish it now?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The spring complex upgrade is ready to go", "New hitting tunnels?", "The spring complex"],
   preview:["With the books healthy, we can finish the new hitting tunnels this week…", "An upgrade for the spring complex…"],
   yesMsg:["The crews start tomorrow. Done in about a week.", "Crews start tomorrow; a week."],
   noMsg:["Pushed to next winter. The old tunnels will do.", "Next winter, then; the old tunnels will do."], _promise:{no:{kind:'deferred_work',when:'winter',params:{sender:'Stadium Ops.',avatar:'🏗️',tag:'FACILITIES',intro:'Last spring we pushed the new hitting tunnels and recovery room to the winter. Here it is, and the contractor\'s price went up.',yesLabel:'Build It Now',noLabel:'Push It Again',yesText:'Building it now gives the players the new facilities when they report.',noText:'Pushing it again keeps the money, and the players will be back in the old tunnels, which they will mention.',yesEffect:{morale:2},noEffect:{morale:-2},markup:1.1}}},type:'good',tag:'OPERATIONS',sender:'Stadium Ops.',avatar:'🛠️',_when:{funds:'flush'},
     yesLabel:'Finish It Now',noLabel:'Next Winter',
     yesEffect:{morale:3,atmo:1},noEffect:{},
     _budgetCost:'misc_cost_sm'},
  ],

  // ── Before the first spring game ────────────────────────────────────────
  spring_opener: [
    {id:'mo_spo_ceremonial',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The first spring game is today, and we need someone for the ceremonial first pitch.", "It's the first spring game today, and the ceremonial first pitch needs a thrower.", "Today's the spring opener, and we need a ceremonial first pitch."], "ask": ["{legend_name}, {legend_who}, is in town and would love to do it. Half the roster grew up watching {legend_name}, so the clubhouse would get a lift.", "{legend_name}, {legend_who}, is in town and would love it; half the roster grew up watching them.", "{legend_name} ({legend_who}) is in town and keen. Half the players grew up watching, so the clubhouse would love it."], "stakes": ["Or the honor goes to a local youth league coach the community has been campaigning for, which would mean more to the fans in the stands.", "Or a local youth league coach the community has campaigned for, which the fans would love more.", "The community has been campaigning for a local youth coach, and the stands would love that more."], "close": ["Who throws it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Spring opener — who throws the first pitch?", "The ceremonial first pitch", "A first pitch for the spring opener"],
   preview:["We need someone for the ceremonial first pitch today…", "Who throws the first pitch?…"],
   yesMsg:["A strike, mostly. The old-timers in the stands stood up.", "Mostly a strike; the old-timers stood up."],
   noMsg:["Bounced it. Nobody cared. The kids from the youth team went wild.", "Bounced it, and the youth team went wild anyway."],type:'good',tag:'CULTURE',sender:'PR Dept.',avatar:'⚾',
     yesLabel:'{legend_name}',noLabel:'The Youth Coach',
     yesEffect:{atmo:2,morale:1},noEffect:{atmo:3},
     },

    {id:'mo_spo_starter_pitch_count', _retired:true, _retiredWhy:'r318 §122.214–215 the line: a pitch count is the manager\'s and the coaches\' (in-game workload)',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:pitchingCoach",
   parts:{"open": ["{active_sp_name}'s first outing of the spring.", "{active_sp_name} makes the first start of the spring today.", "First spring outing for {active_sp_name}."], "ask": ["My call is a 30-pitch cap — arms aren't ready. {active_sp_name} is asking for 45, to get a real feel.", "I want a 30-pitch cap; arms aren't ready. {active_sp_name} wants 45 to get a real feel.", "I'd cap it at 30 pitches, because arms aren't ready; {active_sp_name} is asking for 45."], "stakes": ["Holding the cap backs the staff and keeps the arm safe; {manager_name} will like that. Allowing 45 pleases the players, but an arm that isn't ready could be a little off for the next few outings.", "The cap backs the staff and protects the arm, and {manager_name} will like it. Letting them go 45 pleases the players and risks a few off outings after.", "Thirty keeps the arm safe and backs the staff, as {manager_name} would want. Forty-five pleases the players; an arm that isn't ready could be off for a few starts."], "close": ["Your call.", {"text": "I'd appreciate the backing.", "when": {"tone": "warm"}}, {"text": "Your call; I'll manage it.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "What do you think?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["First spring start — how long does the starter go?", "A pitch count for {active_sp_name}", "{active_sp_name}'s first spring start"],
   preview:["{active_sp_name}'s first outing of the spring. I want a 30-pitch cap…", "A pitch count for the first start…"],
   yesMsg:["Two clean innings, an annoyed starter and a healthy arm.", "Two clean innings, a grumpy starter, a healthy arm."],
   noMsg:["All 45 pitches. \"Felt great.\" I'm watching a little closer.", "All 45. \"Felt great.\" I'm watching closely."],type:'normal',tag:'COACHING',sender:'{pitching_coach_name} (Pitching Coach)',avatar:'🎯',
     yesLabel:'Cap It at 30',noLabel:'Allow 45',
     yesEffect:{manConf:1},noEffect:{morale:2,ovr:-1},
     },

    {id:'mo_spo_lineup_kids', _gmReason:'roster',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["Regulars usually get two at-bats in the opener and head to the back fields.", "In the spring opener, the regulars usually get two at-bats and go to the back fields.", "Normally the regulars take two at-bats in the opener and head off."], "ask": ["But I've got a few kids who've never played in front of a crowd. Start the kids and let the regulars come in late?", "I have a few kids who've never played before a crowd. Start them, and bring the regulars in late?", "A few of the kids have never played in front of a crowd. Should they start, with the regulars late?"], "stakes": ["It would mean a lot to them and to the clubhouse — though the fans bought tickets to see the regulars.", "It'd mean a lot to them and the clubhouse, though the fans paid to see the regulars.", "The kids and the clubhouse would love it; the fans came for the regulars."], "close": ["Your call.", "What do you think?", {"text": "I'd love to give them the moment.", "when": {"tone": "warm"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Spring opener lineup — the regulars or the kids?", "The kids, or the regulars?", "The opener's lineup"],
   preview:["Regulars usually get two at-bats in the opener. But I've got a few kids…", "Start the kids?…"],
   yesMsg:["One of them doubled in a first big-league at-bat and couldn't stop grinning.", "One doubled in a first big-league at-bat and grinned all day."],
   noMsg:["The regulars got their two at-bats. The crowd got the names it came for.", "The regulars got their at-bats, and the crowd its names."],type:'normal',tag:'TRAINING',sender:'{manager_name} (Manager)',avatar:'📋',
     yesLabel:'Start the Kids',noLabel:'Regulars First',
     onYes:'lineup_kids',   // r364 §122.265 the kids start the opener; the regulars come in around the 6th; the lineup goes back after
     yesEffect:{morale:1,atmo:-1},noEffect:{atmo:1},
     },

    // r256 §122.135 the groundskeeper's, and only when it rained at our park (at least 0.3" in the 12 hours before)
    {id:'mo_spo_weather',   // r352 §122.253 the dip its answer leaves: the skill, why, who tells
    _dip:{ skill:'speed', what:'a sore ankle from the bad hops', lead:'Playing through a sore ankle' },
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:grounds",
   parts:{"open": ["The rain left the infield soft.", "After the rain, the infield is soft for today's opener.", "Today's opener has a soft infield, thanks to the rain."], "ask": ["I can bring in drying agent and a second crew ({misc_cost_xs}) to have it right by first pitch, and the players will appreciate a safe field.", "Drying agent and a second crew ({misc_cost_xs}) would have it right by first pitch; the players would appreciate it.", "For {misc_cost_xs}, drying agent and a second crew get it right by first pitch, and safe."], "stakes": ["Or the game goes on as the field is — it's spring — and someone could tweak something on a bad hop and be off for a few games.", "Or we play it as is, since it's spring, and someone could tweak something on a bad hop.", "Playing it as it is risks a bad hop and a tweak that costs someone a few games."], "close": ["Your call.", "What would you like?", {"text": "Either way, we'll do our best.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Spring opener — the infield is soft after the rain", "A soft infield", "The infield, after the rain"],
   preview:["The rain left the infield soft for today's opener…", "A soft infield…"],
   yesMsg:["Fast and true by first pitch. Nobody noticed, which is the point.", "Fast and true by first pitch; nobody noticed, which is the point."],
   noMsg:["A couple of bad hops. {group_players} came off rubbing an ankle.", "Two bad hops, and {group_players} came off rubbing an ankle."],type:'normal',tag:'OPERATIONS',sender:'Head Groundskeeper',avatar:'🌱',
     _group:{n:1,at:['1B','2B','3B','SS']},   // r270 §122.149 the infielder a bad hop catches
     _needsRain:{hours:12,inches:0.3,home:true},
     _fieldNote:{days:1,yes:"The second crew is working drying agent into the infield after the rain.",no:"We're playing the opener on the soft infield, like you said.",open:"The rain left the infield soft, and I'm waiting on your word about a second crew."},
     yesLabel:'Bring in the Crew',noLabel:'Play It As Is',
     yesEffect:{morale:1},noEffect:{ovr:-1},
     _budgetCost:'misc_cost_xs'},

    {id:'mo_spo_returning_fans',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{"open": ["We'd like to open the gates an hour early for season-ticket holders at our spring home games, starting with the next one.", "We want to open the gates an hour early for season-ticket holders at spring home games, from the next one on.", "Starting with the next spring home game, we'd like season-ticket holders in an hour early."], "ask": ["Batting practice up close, a thank-you for coming back after {last_record}. It's too late to tell them for today. It costs {misc_cost_xs} in extra staff.", "It's batting practice up close, and a thank-you for coming back after {last_record}; too late for today. Extra staff runs {misc_cost_xs}.", "Up close for batting practice, as thanks for coming back after {last_record}. Today's too late to announce. The staff costs {misc_cost_xs}."], "stakes": ["It would earn real goodwill with our most loyal fans. Normal gates cost nothing and change nothing.", "Our most loyal fans would love it. Normal gates cost nothing and change nothing.", "It's real goodwill with the people who stay. Normal gates: nothing spent, nothing changed."], "close": ["Shall we?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Spring opener — season-ticket holders get in early", "Early gates for season-ticket holders", "A thank-you for our season-ticket holders"],
   preview:["We'd like to open the gates an hour early for season-ticket holders this spring…", "Early gates for season-ticket holders…"],
   yesMsg:["The email goes out tonight. A few players have already said they'll sign along the rail.", "The email goes tonight, and some players will sign along the rail."],
   noMsg:["Normal gates.", "Normal gates, then."],type:'good',tag:'CULTURE',sender:'Community Relations',avatar:'🎟️',_when:{season:'returning'},
     yesLabel:'Open Early',noLabel:'Normal Gates',
     yesEffect:{atmo:3},noEffect:{},
     _budgetCost:'misc_cost_xs'},

    {id:'mo_spo_first_look', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:press",
   parts:{"open": ["We'd like five minutes with you before the first spring game of the new era.", "Five minutes before the first spring game of the new era?", "Could we have five minutes before the new era's first spring game?"], "ask": ["What have you seen so far? Give us a quotable line and the fans will eat it up.", "What have you seen? A quotable line and the fans will love it.", "Tell us what you've seen. Something quotable, and the fans will eat it up."], "stakes": ["I'd guess ownership would rather you not make headlines this early, though. \"It's early\" is safe. Forgettable, but safe.", "Ownership probably wouldn't love an early headline. \"It's early\" is safe, and forgettable.", "I suspect ownership would rather you stayed quiet; \"it's early\" is forgettable and safe."], "close": ["Got a minute?", "What do you say?", "Five minutes?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Five minutes before the first game?", "A first look, before the game", "Five minutes, before the first spring game"],
   preview:["We'd like five minutes before the first spring game…", "Five minutes before the first game?…"],
   yesMsg:["Your quote is in tomorrow's headline. I hear ownership read it twice.", "You made the headline. Ownership read it twice, I hear."],
   noMsg:["\"It's early.\" We wrote that down, too.", "\"It's early.\" Noted."],type:'normal',tag:'CULTURE',sender:'Beat Writer',avatar:'📰',_when:{season:'first'},
     yesLabel:'Give Them a Quote',noLabel:'"It\'s Early"',
     yesEffect:{atmo:2,ownerTrust:-1},noEffect:{},
     },
  ],

  // ── Before the first regular-season game ────────────────────────────────
  opening_day: [
    {id:'mo_od_first_pitch',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["Opening Day, and we have two options for the ceremonial first pitch.", "There are two choices for Opening Day's ceremonial first pitch.", "For Opening Day's first pitch, we have two options."], "ask": ["{legend_name}, {legend_who}, hasn't been back to the ballpark in years. The crowd would love it, and so would the clubhouse.", "{legend_name} ({legend_who}) hasn't been here in years; the crowd and the clubhouse would love it.", "It's been years since {legend_name}, {legend_who}, came back to the ballpark. The crowd and the players would love it."], "stakes": ["Or a nurse from the local children's hospital, chosen by the community: the bigger moment for the fans, though it means less to the players.", "Or a nurse from the children's hospital, chosen by the community: bigger for the fans, smaller for the players.", "The community chose a nurse from the children's hospital, which would mean more to the fans, less to the players."], "close": ["Who throws it?", "Your call.", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Opening Day — the ceremonial first pitch", "The Opening Day first pitch", "Who throws out the first pitch?"],
   preview:["We have two options for the Opening Day first pitch…", "The ceremonial first pitch…"],
   yesMsg:["A standing ovation before the walk to the mound was halfway done.", "A standing ovation before the walk was half done."],
   noMsg:["A strike, right down the middle. The stadium went louder than it did for the anthem.", "A strike, down the middle, and louder than the anthem."],type:'good',tag:'CULTURE',sender:'PR Dept.',avatar:'⚾',
     yesLabel:'{legend_name}',noLabel:'The Nurse',
     yesEffect:{atmo:3,morale:1},noEffect:{atmo:4},
     },

    {id:'mo_od_lineup_speech', _gmReason:'relations',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["First game that counts.", "Opening Day. The first one that counts.", "It's the first game that counts."], "ask": ["I'd like you to say something to them before they take the field — a minute, no more. Or I can do it.", "Would you say a few words before they take the field? A minute. Or I'll do it.", "A minute from you before they go out? Or I can handle it."], "stakes": ["A few words from you would fire them up. Leaving it to me shows you trust my room.", "Hearing from you would fire them up; leaving it to me shows you trust the room.", "Your words would get them going. Mine would show you trust my room."], "close": ["Your call.", {"text": "I'd love to hear from you, if you'd like.", "when": {"tone": "warm"}}, {"text": "Either way works.", "when": {"tone": "warm"}}, {"text": "Your call.", "when": {"tone": "cool"}}, {"text": "Let me know.", "when": {"tone": "cool"}}, "Up to you."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Opening Day — will you say something?", "A few words before the game?", "Opening Day words"],
   preview:["First game that counts. I'd like you to say something to them…", "Will you say a few words?…"],
   yesMsg:["Short and real. A couple of them tapped the logo on the way out.", "Short and real; a couple of them tapped the logo going out."],
   noMsg:["I handled it. Thanks for the trust.", "I took care of it. Thanks for trusting me."],type:'normal',tag:'COACHING',sender:'{manager_name} (Manager)',avatar:'📋',
     yesLabel:'I\'ll Say a Few Words',noLabel:'That\'s Your Room',
     yesEffect:{morale:2},noEffect:{manConf:2},
     },

    {id:'mo_od_owner_box',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"owner",
   parts:{"open": ["I'd like you in my box for Opening Day — sponsors, local officials, handshakes.", "Join me in my box for Opening Day: sponsors, officials, handshakes.", "Opening Day in my box, with the sponsors and the local officials, is what I'd like."], "ask": ["I know most GMs watch from their own suite, where they can actually see the game.", "Most GMs watch from their own suite, I know, where they can see the game.", "I know GMs like their own suite, where the game is visible."], "stakes": ["Come upstairs and you'll make me happy. Stay put and you'll see the game; I'll notice, a little.", "Come up and I'm happy. Stay down and you see the game, and I notice a little.", "Upstairs makes me happy; your suite gets you the game, and a little disappointment from me."], "close": ["What do you say?", "See you there?", "Let me know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Join me in the owner's box", "Opening Day upstairs?", "The owner's box"],
   preview:["I'd like you upstairs with me and the sponsors for Opening Day…", "Join me in the box…"],
   yesMsg:["Nine innings of small talk, and I introduced you to everyone as \"my GM.\" Thank you.", "Nine innings of small talk; I called you \"my GM\" to everyone. Thanks."],
   noMsg:["Missed you up here.", "We missed you upstairs."],type:'normal',tag:'OWNERSHIP',sender:'{owner_name}',avatar:'🥂',
     yesLabel:'Go Upstairs',noLabel:'Watch From My Suite',
     yesEffect:{ownerTrust:3},noEffect:{ownerTrust:-1},
     },

    {id:'mo_od_after_winning',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:media_relations",
   parts:{"open": ["The banner for last season's {last_record} came back from the printer this winter, and the video is cut.", "Last season's {last_record} banner came back from the printer this winter, and we've cut the video.", "The {last_record} banner came back from the printer over the winter, and the video's ready."], "ask": ["We'd like to raise it and play the video before first pitch. The crowd would love it, and the players don't mind.", "We want to raise it and play the video before first pitch; the crowd would love it, and the players are fine with it.", "Raise it and play the video before the game? The fans would love it, and the players don't mind."], "stakes": ["Keeping the focus on today is what {manager_name} wants, and the manager will appreciate the backing.", "{manager_name} would rather keep the focus on today and would appreciate your backing.", "{manager_name} wants the focus on today, and would be glad of the support."], "close": ["Your call.", "Celebrate, or focus?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Opening Day — raise last season's banner?", "Last season's banner", "A banner for Opening Day?"],
   preview:["The banner from last season's {last_record} is made. Do we raise it?…", "Last season's banner is ready…"],
   yesMsg:["The video got the place on its feet. A few players watched from the dugout rail.", "The place stood for the video; some players watched from the rail."],
   noMsg:["No video. The manager liked that.", "No video; the manager appreciated it."],type:'good',tag:'CULTURE',sender:'PR Dept.',avatar:'🏆',_when:{last:'winning'},
     yesLabel:'Celebrate It',noLabel:'Focus on Today',
     yesEffect:{atmo:3,morale:1},noEffect:{manConf:2},
     },

    {id:'mo_od_first_season', _style:{yes:'outgoing', no:'quiet'},
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"party:press",
   parts:{"open": ["First game that counts in the new era, and we're asking everyone in a front-office polo for a prediction.", "The first game that counts in the new era: we're asking the front office for predictions.", "It's the first real game of the new era, and we want a prediction from the front office."], "ask": ["Give us a win total and the fans will be talking.", "A win total would get the fans talking.", "Give us a number of wins and people will talk."], "stakes": ["Though it puts a public target on ownership's season. Declining keeps ownership comfortable.", "It also hangs a public target on ownership's season; no number keeps ownership comfortable.", "Ownership won't love a public target, though, and declining keeps them comfortable."], "close": ["What do you say?", "Got a number?", "Care to guess?"]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["Opening Day — a prediction?", "A prediction for the season?", "Your number?"],
   preview:["We're asking everyone in a front-office polo for a prediction…", "A prediction for Opening Day…"],
   yesMsg:["Your number is on the back page. Someone will quote it back to you in September.", "Your number made the back page. It'll be quoted back to you in September."],
   noMsg:["No number. \"Ask me in October.\" Fair enough.", "No number: \"Ask me in October.\" Fair."],type:'normal',tag:'CULTURE',sender:'Beat Writer',avatar:'📰',_when:{season:'first'},
     yesLabel:'Give Them a Number',noLabel:'Decline',
     yesEffect:{atmo:3,ownerTrust:-2},noEffect:{ownerTrust:1},
     },
  ],
});
