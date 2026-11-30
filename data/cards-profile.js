/**
 * data/cards-profile.js
 * r219 §122.98 What the club has come to expect of the GM, said by the people who'd notice (GMProfile). Each comes
 * only when the profile leans far enough (`_profile`: { dimension: { min } | { max } }); they join the decisions pool.
 */
export const PROFILE_POOL = [

  {id:'pf_spend',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:finance",
   parts:{"open": ["Since the season began, the club has said yes to {spent_count} of the smaller asks — {spent_total} in all.", "We've said yes to {spent_count} of the small asks this season, {spent_total} in all.", "{spent_count} small asks approved since Opening Day, {spent_total} in total."], "ask": ["None of them is much on its own; together they're real money. We'd suggest holding back for a month: the staff will bring fewer of them, and only the ones that matter.", "Each is small; together they're real money. We'd hold back a month, so the staff brings fewer, and only the ones that matter.", "No single one is much, but they add up. A month of holding back would mean fewer asks, the important ones."], "stakes": ["Or keep going. Most of them have been worth it.", "Or keep going; most have been worth it.", "Keeping on is fine too; most were worth it."], "close": ["Your call.", "How would you like to handle it?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The small asks are adding up", "Small asks, big total", "The little things add up"],
   preview:["Since the season began, the club has said yes to {spent_count} of the smaller asks…", "The small asks add up…"],
   yesMsg:["Noted. We've told the department heads.", "Noted; the department heads know."],
   noMsg:["Understood. We'll keep tracking it.", "Understood; we'll keep tracking."],autoResolve:'no',_weight:1.2,type:'normal',tag:'FINANCE',sender:'Finance Dept.',avatar:'💼',
   _profile:{spender:{min:0.45}},_minGames:30,_oncePerSeason:true,onYes:'spend_freeze',
   yesLabel:'Hold Back for a Month',noLabel:'Keep Going',
   yesEffect:{},noEffect:{},
   },

  {id:'pf_community',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"dept:community",
   parts:{"open": ["We've turned down {community_no} of the city's requests this season, and it's been noticed.", "{community_no} of the city's requests have been turned down this season, and people noticed.", "We've said no to the city {community_no} times this season, and it shows."], "ask": ["A council member asked about it on the radio this week. A gift to the city's youth fund ({misc_cost_sm}) would say more than any statement.", "A council member raised it on the radio this week. A gift to the youth fund, {misc_cost_sm}, would say more than a statement.", "It came up on the radio this week, from a council member. {misc_cost_sm} to the city's youth fund would speak louder than words."], "stakes": ["Or we hold the line; the club is a business, and most people understand that.", "Or we hold firm; we're a business, and most people get it.", "Holding the line is fine too; most people know the club is a business."], "close": ["Your call.", "Shall we?", "Let us know."]},
   body:"{@open} {@ask} {@stakes} {@close}",
   subject:["The city has noticed", "The city's requests", "A gift to the youth fund?"],
   preview:["We've turned down {community_no} of the city's requests this season…", "The city has noticed…"],
   yesMsg:["The gift goes out this week. We'll make sure the right people hear about it.", "It goes this week, and the right people will hear."],
   noMsg:["Holding the line. We'll weather it.", "Holding firm; we'll weather it."], party:'city', partyBig:'no', partyMoment:{ yes:'the gift to the youth fund', no:'the youth fund gift you held back' },  /* r298 §122.185 memory */autoResolve:'no',_weight:1.2,type:'urgent',tag:'MARKETING',sender:'Community Relations',avatar:'🤝',
   _profile:{communityFocused:{max:-0.45}},_minGames:30,_oncePerSeason:true,
   yesLabel:'Make the Gift',noLabel:'Hold the Line',
   yesEffect:{atmo:4},noEffect:{atmo:-2},
   _budgetCost:'misc_cost_sm'},

  {id:'pf_loyal',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["Something I've noticed: when an agent calls about one of ours, the first thing they mention is how you treat your own players.", "When agents call about our players, the first thing they bring up is how you treat your own. I've noticed.", "Agents keep mentioning it when they call about our players: how you treat your own."], "more": ["It makes my job easier, and it'll make the next round of contract talks easier too.", "That makes my job easier, and the next contract talks will be easier for it.", "It helps me, and it'll help in the next contract talks."]},
   body:"{@open} {@more}",
   subject:["Something the agents say", "What the agents say", "How you treat your own"],
   preview:["When an agent calls about one of ours, the first thing they mention…", "Something the agents say…"],autoResolve:'yes',_weight:1.0,type:'good',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   _profile:{loyal:{min:0.5}},_minGames:40,_oncePerSeason:true,_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{morale:1},noEffect:{morale:1}},

  {id:'pf_transactional',
   // r308 §122.202 in versions (the facts, the choices and the effects as they were)
   from:"staff:manager",
   parts:{"open": ["The clubhouse has noticed how many faces have come and gone.", "The players have noticed how many faces have come and gone.", "There have been a lot of faces in and out, and the clubhouse has noticed."], "more": ["Nobody says it to me directly, but the players are guarding themselves a little — and their agents will be harder to deal with when contracts come up.", "No one says it to my face, but they're guarding themselves, and their agents will be tougher when contracts come up.", "They don't say it outright, but the players are holding back a little, and it'll make the agents harder in contract talks."]},
   body:"{@open} {@more}",
   subject:["Faces coming and going", "A lot of comings and goings", "The players are guarded"],
   preview:["The clubhouse has noticed how many faces have come and gone…", "Faces coming and going…"],autoResolve:'yes',_weight:1.0,type:'normal',tag:'CULTURE',sender:'{manager_name} (Manager)',avatar:'📋',
   _profile:{loyal:{max:-0.5}},_minGames:40,_oncePerSeason:true,_toastOnly:true,
   yesLabel:'Understood',noLabel:'Understood',yesEffect:{morale:-1},noEffect:{morale:-1}},
];
