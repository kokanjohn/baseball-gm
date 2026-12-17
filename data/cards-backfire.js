/**
 * data/cards-backfire.js — r397 §122.295 when a yes goes wrong. The plan the user approved (Dec 15): an answer that
 * lifts the crowd can backfire; some messages hint at the risk, some don't, and a message always says what happened.
 *
 * Each entry is a follow-up (FOLLOWUP_POOL's shape, spread into it in cards-pool.js) to the message named in `type`,
 * sent by that message's `_followup` ({ on, chance, delayMin, delayMax, backfire: true }) when the roll goes wrong.
 * A notice (nothing to decide): its effect is the backfire, applied once it's read or when it lapses.
 * r401 §122.299 luck: a message whose entries carry odds (`p`) can go wrong (`_backfire`) or better than expected
 * (`_goodLuck`); what's left of the odds, nothing comes of it. How it went is remembered for the next time it comes.
 * The words name no one: the follow-up's tokens aren't the original's, so it never names a player or an outlet.
 */

const notice = (type, id, sender, tag, avatar, gmReason, fx, words, luck = null) => ({
  type, subtype: luck?.good ? 'A' : 'B', ...(luck ? { p: luck.p } : {}), card: {
    id, from: words.from, parts: { open: words.open, more: words.more }, body: '{@open} {@more}',
    subject: words.subject, preview: words.preview,
    yesLabel: 'Understood', noLabel: 'Understood', yesMsg: ['Noted.'], noMsg: ['Noted.'],
    autoResolve: 'yes', _toastOnly: true, ...(luck?.good ? { _goodLuck: true } : { _backfire: true }), _gmReason: gmReason,
    type: 'normal', tag, sender, avatar, yesEffect: fx, noEffect: fx,
  },
});

export const BACKFIRE_FOLLOWUPS = [

  // The media rounds after a big win (ag_media_win): a line taken the wrong way. A surprise.
  notice('ag_media_win', 'ag_media_win_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['One line from the morning-show rounds is getting more attention than the win.',
           'The media rounds after the win went fine, except for one answer.',
           'A throwaway answer on the radio rounds has turned into the story.'],
    more: ['Out of context it sounds like a shot at our own fans, and the call-in shows have run with it. We\'re putting out the full quote.',
           'It read as taking the crowd for granted. The talk shows have spent two days on it, and we\'re working on it.',
           'It came off as a dig at the people who buy the tickets. We\'ve clarified it, but some of the goodwill from the win is gone.'],
    subject: ['One answer from the media rounds', 'A quote that got away from us', 'The talk shows found a line'],
    preview: ['One line from the media rounds…', 'A throwaway answer has turned into the story…'],
  }),

  // A player's interview on the road (ag_road_media): a quote back home. A surprise.
  notice('ag_road_media', 'ag_road_media_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['The pregame interview on the road made it back home, and not for the right reason.',
           'Something from the road interview is playing badly here.',
           'The interview on the trip had one answer we wish we had back.'],
    more: ['Asked about the crowds here, the answer sounded like the road parks are louder. Our fans heard it.',
           'A joke about our home park didn\'t land the way it was meant, and it\'s all over the local sports pages.',
           'The answer about playing at home came out flat, and the fan pages have taken it personally. We\'re smoothing it over.'],
    subject: ['The road interview, back home', 'A quote from the trip', 'One answer from the road'],
    preview: ['The road interview made it back home…', 'One answer from the trip is playing badly here…'],
  }),

  // A player in the spring radio booth (ag_spring_radio): too honest about the roster. A surprise.
  notice('ag_spring_radio', 'ag_spring_radio_bf', 'PR Dept.', 'MARKETING', '📻', 'press', { atmo: -1, morale: -1 }, {
    from: 'dept:media_relations',
    open: ['The inning in the radio booth went long on honesty.',
           'The spring radio spot had one moment we didn\'t plan for.',
           'Our player in the booth got talking, and kept talking.'],
    more: ['Asked about the roster battles, the answer named who looks like they\'re on the bubble. The clubhouse heard it before the game was over.',
           'A comment about who\'s winning a job made it around camp by the next morning, and not everyone laughed.',
           'Some easy talk about a teammate\'s slow spring got picked up by the beat writers. It\'s a small thing, but camp noticed.'],
    subject: ['The radio booth', 'A little too honest on the radio', 'The spring radio spot'],
    preview: ['The inning in the radio booth went long on honesty…', 'One moment on the radio we didn\'t plan for…'],
  }),

  // The beat writers with a star in camp (ag_spring_star): the story came out as bragging. A surprise.
  notice('ag_spring_star', 'ag_spring_star_bf', 'PR Dept.', 'MARKETING', '📰', 'press', { atmo: -1, morale: -1 }, {
    from: 'dept:media_relations',
    open: ['The spring feature ran, and the headline isn\'t the one we wanted.',
           'The beat writers\' piece from camp is out, with a sharper angle than the interview had.',
           'The camp story came out, and one quote is carrying it.'],
    more: ['A line about being ready to carry the club reads like bragging in print. A few teammates have mentioned it.',
           'Something said about the team\'s chances sounds like a guarantee on the page, and the columnists are having fun with it.',
           'The piece makes it sound like the rest of the roster is along for the ride. That isn\'t what was said, but it\'s what ran.'],
    subject: ['The spring feature ran', 'A sharper headline than expected', 'The camp story'],
    preview: ['The spring feature ran…', 'One quote from camp is carrying the story…'],
  }),

  // The long-form feature (tier_media_feature): the scene we'd have kept private. Hinted at ("places you might prefer to control").
  notice('tier_media_feature', 'tier_media_feature_bf', 'PR Dept.', 'MARKETING', '📰', 'press', { atmo: -3, morale: -2 }, {
    from: 'dept:media_relations',
    open: ['The feature is out, and most of it is everything we hoped for.',
           'The long-form piece published, and it\'s mostly good.',
           'The feature ran. The coverage is big, and mostly kind.'],
    more: ['Mostly. The crew caught a heated moment in the clubhouse, and that\'s the part everyone is sharing. The players aren\'t happy it\'s out there.',
           'The section everyone is quoting is a tense closed-door conversation we\'d never have shown. It\'s become the takeaway, in the clubhouse too.',
           'But the clip going around is a blowup behind closed doors, and it makes the club look like it\'s coming apart. It isn\'t, and the players resent the portrayal.'],
    subject: ['The feature is out', 'The long-form piece ran', 'The feature, and one scene'],
    preview: ['The feature is out, and most of it is good…', 'The long-form piece published…'],
  }),

  // The studio show (wt_studio): words about a trade partner. Hinted at ("choose your words").
  notice('wt_studio', 'wt_studio_bf', 'PR Dept.', 'MARKETING', '🎙️', 'press', { atmo: -2 }, {
    from: 'dept:media_relations',
    open: ['The studio hour is getting replayed for one answer.',
           'Most of the studio show went well. One answer didn\'t.',
           'The network keeps running one clip from the studio set.'],
    more: ['An offhand comment about another club\'s roster is being read as a lowball before any talks start, and our fans think it made us look petty.',
           'A remark about a rival\'s front office went further than intended. The fans aren\'t thrilled to see the club in that kind of fight.',
           'A joke at another club\'s expense is all over the winter coverage, and it isn\'t landing well with our own fans either.'],
    subject: ['One answer from the studio', 'The studio clip', 'A remark from the studio set'],
    preview: ['The studio hour is getting replayed for one answer…', 'One clip from the studio set…'],
  }),

  // The season-ticket town hall (od_sth_town_hall): a hard night that got out. Hinted at ("some of the questions will be hard").
  notice('od_sth_town_hall', 'od_sth_town_hall_bf', 'Ticket Office', 'MARKETING', '🎟️', 'fans', { atmo: -2 }, {
    from: 'dept:ticket_office',
    open: ['The town hall with the season-ticket group went sideways after the first half hour.',
           'The advisory group\'s evening turned tense once prices came up.',
           'The town hall started well. It didn\'t end that way.'],
    more: ['Someone recorded the shouting about prices, and the clip has made the rounds. The longtime holders are talking about it.',
           'A few of the longest-tenured holders walked out, and they\'ve told everyone why. We\'re calling them one by one.',
           'The back-and-forth over the bullpen got heated, and the version going around makes it sound worse than it was.'],
    subject: ['The town hall, afterward', 'A tense evening with the holders', 'The advisory group'],
    preview: ['The town hall went sideways…', 'The evening turned tense once prices came up…'],
  }),

  // The volunteer anthem singer (pg30_anthem, a "no"): rough. Hinted at ("could be memorable, could be rough").
  notice('pg30_anthem', 'pg30_anthem_bf', 'Stadium Ops.', 'OPERATIONS', '🎤', 'fans', { atmo: -3 }, {
    from: 'dept:ops',
    open: ['The volunteer anthem did not go well.',
           'The anthem from our stand-in was rough.',
           'We found someone in the building for the anthem. It was a lot.'],
    more: ['Started too high, lost the words in the middle, and the clip is already everywhere. The crowd was kind about it; the internet isn\'t.',
           'Nerves took over halfway, and the crowd went quiet in the wrong way. The video is getting passed around.',
           'They gave it everything, and it showed in the wrong places. People are sharing it, and not kindly.'],
    subject: ['The anthem', 'About the volunteer anthem', 'The stand-in anthem'],
    preview: ['The volunteer anthem did not go well…', 'The anthem from our stand-in was rough…'],
  }),

  // The lifetime ban for the fan on the field (lv_fan_on_field): read as heavy-handed. A surprise.
  notice('lv_fan_on_field', 'lv_fan_on_field_bf', 'Stadium Ops.', 'OPERATIONS', '🏃', 'press', { atmo: -2 }, {
    from: 'dept:ops',
    open: ['The lifetime ban is getting more attention than the game it interrupted.',
           'The fan we banned for life turned out to be a teenager on a dare.',
           'Word of the lifetime ban got out, and the reaction isn\'t what we expected.'],
    more: ['The family went to the local news, and a lot of people think a lifetime ban was heavy-handed. We stand by the safety call, but it\'s a bad look.',
           'A lot of fans are calling it an overreaction for a harmless stunt, and it\'s all over the call-in shows.',
           'The story now is the club coming down hard on a kid. It\'ll pass, but the crowd hasn\'t loved it.'],
    subject: ['The lifetime ban', 'The fan on the field, afterward', 'Reaction to the ban'],
    preview: ['The lifetime ban is getting attention…', 'The fan we banned turned out to be a teenager…'],
  }),
  // ── r401 §122.299 community and fans: luck both ways (bad p .2, good p .15) ──────────────────────────────────

  notice('fr1', 'fr1_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { funds: -20, atmo: -1 }, {
    from: 'party:boosters',
    open: ['The business sponsor for the fundraiser night pulled out two days before.', 'Our sponsor for the game night backed out at the last minute.', 'The sponsor who was covering the fundraiser night\'s costs withdrew.'],
    more: ['We held it anyway, and the club covered the costs so the raffle could go on. The turnout was thin.', 'The night went ahead on the club\'s dime, and it felt smaller than we promised.', 'The club picked up the bill to save the night. People noticed the empty tables.'],
    subject: ['The fundraiser lost its sponsor', 'A sponsor backed out of the game night'],
    preview: ['The sponsor for the fundraiser night pulled out…', 'Our sponsor backed out at the last minute…'],
  }, { p: 0.2 }),
  notice('fr1', 'fr1_good', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: 1 }, {
    from: 'party:boosters',
    open: ['The fundraiser night was a hit.', 'The game night raised far more than we planned.', 'The fundraiser blew past its goal.'],
    more: ['The silent auction went late, and people are still talking about it.', 'The raffle sold out, and the boosters want to make it a yearly thing.', 'It was the best night the boosters have had in years, and the fans felt it.'],
    subject: ['The fundraiser was a hit', 'A big night for the boosters'],
    preview: ['The fundraiser night was a hit…', 'The game night raised far more than planned…'],
  }, { p: 0.15, good: true }),

  notice('fr2', 'fr2_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: -1 }, {
    from: 'party:alumni',
    open: ['The alumni pledge drive came up well short.', 'The pledge drive didn\'t get close to its goal.', 'The alumni drive closed, and the total is disappointing.'],
    more: ['The organizers are embarrassed, and a few longtime fans wondered aloud whether the club pushed it at all.', 'Some of the old players took it personally, and the fan pages noticed.', 'It\'s an awkward look for something with the club\'s name on it.'],
    subject: ['The pledge drive fell short', 'A disappointing pledge drive'],
    preview: ['The alumni pledge drive came up short…', 'The pledge drive didn\'t get close…'],
  }, { p: 0.2 }),
  notice('fr2', 'fr2_good', 'Booster Club', 'REVENUE', '💵', 'fans', { funds: 25 }, {
    from: 'party:alumni',
    open: ['The alumni pledge drive passed its goal.', 'The pledge drive did better than anyone expected.', 'The alumni drive closed well over its target.'],
    more: ['The extra is coming to the club, and the old players want to do it again next year.', 'The overflow goes to the club, with a thank-you from the alumni.', 'They sent the extra our way. The video helped.'],
    subject: ['The pledge drive passed its goal', 'The alumni came through'],
    preview: ['The alumni pledge drive passed its goal…', 'The pledge drive did better than expected…'],
  }, { p: 0.15, good: true }),

  notice('fr3', 'fr3_bad', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: -2 }, {
    from: 'party:boosters',
    open: ['A camper was hurt at the youth camp. It\'s minor: a sprained wrist.', 'There was an injury at the youth camp, nothing serious.', 'One of the kids at camp went home with a sprained ankle.'],
    more: ['The parents went to the local paper about the supervision, and the story ran with our name on it.', 'A parent complained publicly about how many coaches were on the field, and it got picked up.', 'The family is fine, but their complaint about the staffing made the news.'],
    subject: ['An injury at the youth camp', 'A complaint from the youth camp'],
    preview: ['A camper was hurt at the youth camp…', 'There was an injury at the camp…'],
  }, { p: 0.2 }),
  notice('fr3', 'fr3_good', 'Booster Club', 'REVENUE', '💵', 'fans', { atmo: 2 }, {
    from: 'party:boosters',
    open: ['A parent\'s post about the youth camp has gone around town.', 'The youth camp is the talk of the youth leagues.', 'One family\'s story from camp is everywhere this week.'],
    more: ['Their kid met a player who stayed late to help with a swing, and half the city has seen the photo.', 'The camp is already full for next year, and the families are bringing it up at the ballpark.', 'The goodwill is real, and people are mentioning it at the gate.'],
    subject: ['The youth camp got noticed', 'A great week at the youth camp'],
    preview: ['A parent\'s post about the camp has gone around…', 'The youth camp is the talk of the leagues…'],
  }, { p: 0.15, good: true }),

  notice('ag_charity_visit', 'ag_charity_visit_bad', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: -2 }, {
    from: 'dept:community',
    open: ['One photo from the charity visit is getting the wrong kind of attention.', 'The visit went fine, except for one picture.', 'A photo from the visit is making the rounds.'],
    more: ['One of our players looks bored to tears in it, and the comments haven\'t been kind.', 'Someone caught a player on a phone in the middle of it, and people are calling it a photo op.', 'It looks like we sent people who didn\'t want to be there. The hosts were gracious about it; the internet wasn\'t.'],
    subject: ['A photo from the charity visit', 'The visit, and one picture'],
    preview: ['One photo from the visit is getting attention…', 'The visit went fine, except for one picture…'],
  }, { p: 0.2 }),
  notice('ag_charity_visit', 'ag_charity_visit_good', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: 2 }, {
    from: 'dept:community',
    open: ['A moment from the charity visit has gone everywhere.', 'The video from the visit is all over town.', 'Something from the visit caught on.'],
    more: ['A player sat on the floor with the kids for an hour, and the clip has been shared all week.', 'One of our players handed a kid a game-worn cap, and the clip got to everyone.', 'The hosts posted it, and the fans can\'t stop sharing it.'],
    subject: ['The charity visit caught on', 'A moment from the visit'],
    preview: ['A moment from the visit has gone everywhere…', 'The video from the visit is all over town…'],
  }, { p: 0.15, good: true }),

  notice('od4', 'od4_bad', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: -1 }, {
    from: 'dept:community',
    open: ['Our group got to the community event late.', 'The players arrived late to the event.', 'We showed up late to the event, and the hosts noticed.'],
    more: ['The bus left from the wrong lot, and by the time they got there the crowd had thinned. The hosts were polite about it.', 'They missed the opening, and the organizers mentioned it to the local paper.', 'Half the families had gone home. It looked like we didn\'t care.'],
    subject: ['Late to the community event', 'The event, and our late arrival'],
    preview: ['Our group got to the event late…', 'The players arrived late…'],
  }, { p: 0.2 }),
  notice('od4', 'od4_good', 'Community Relations', 'MARKETING', '🤝', 'fans', { atmo: 1 }, {
    from: 'dept:community',
    open: ['The local news ran a warm piece on the players\' afternoon.', 'The players\' visit made the evening news.', 'The community event got a nice story on the news.'],
    more: ['It showed the players giving up their day off, and it played well.', 'They stayed after the cameras left, and the reporter said so.', 'A good story on a slow news day, and the fans saw it.'],
    subject: ['The players\' afternoon made the news', 'A good story from the event'],
    preview: ['The local news ran a warm piece…', 'The players\' visit made the evening news…'],
  }, { p: 0.15, good: true }),

  notice('wt_caravan', 'wt_caravan_bad', 'Community Relations', 'MARKETING', '🚌', 'fans', { funds: -15 }, {
    from: 'dept:community',
    open: ['A snowstorm stranded the caravan bus for two days.', 'The winter caravan got caught in a storm.', 'Weather cut the caravan short.'],
    more: ['We paid for the extra hotel nights and lost three stops. The towns we missed were disappointed.', 'The extra nights on the road cost us, and a few stops had to be canceled.', 'Two towns waited for a bus that never came, and the extra nights cost us.'],
    subject: ['The caravan got snowed in', 'A storm on the caravan route'],
    preview: ['A snowstorm stranded the caravan…', 'The winter caravan got caught in a storm…'],
  }, { p: 0.2 }),
  notice('wt_caravan', 'wt_caravan_good', 'Community Relations', 'MARKETING', '🚌', 'fans', { funds: 30, atmo: 1 }, {
    from: 'dept:community',
    open: ['The winter caravan drew big crowds at every stop.', 'The caravan turned out bigger than we planned.', 'Every stop on the caravan was packed.'],
    more: ['The ticket office saw a bump in season-ticket sales from the towns we visited.', 'Season-ticket orders came in from places we\'ve never sold before.', 'It sold tickets, too: a run of new season plans from the caravan towns.'],
    subject: ['The caravan drew crowds', 'A strong winter caravan'],
    preview: ['The winter caravan drew big crowds…', 'Every stop on the caravan was packed…'],
  }, { p: 0.15, good: true }),

  notice('city_street_closure', 'city_street_closure_bad', 'Community Relations', 'MARKETING', '🏘️', 'fans', { atmo: -2 }, {
    from: 'dept:community',
    open: ['The block party outside the ballpark got out of hand late.', 'The street party went too long and too loud.', 'There was trouble at the block party after the game.'],
    more: ['The neighbors called the police over the noise, and a scuffle near the gate made the news.', 'A shoving match broke out by the gates, and the district is getting calls.', 'The noise went past midnight, and the neighborhood association isn\'t happy with us.'],
    subject: ['Trouble at the block party', 'The block party went too far'],
    preview: ['The block party got out of hand…', 'The street party went too long and too loud…'],
  }, { p: 0.2 }),
  notice('city_street_closure', 'city_street_closure_good', 'Community Relations', 'MARKETING', '🏘️', 'fans', { atmo: 2 }, {
    from: 'dept:community',
    open: ['The block party was the district\'s favorite night of the summer.', 'The street party was a huge success.', 'People are calling the block party the best night of the year.'],
    more: ['Families stayed for hours, and the district wants to make it a tradition.', 'The shops along the street had their best night in years, and they said so.', 'It filled the street with our colors, and the crowd carried it into the weekend.'],
    subject: ['The block party was a hit', 'A great night on the street'],
    preview: ['The block party was the district\'s favorite night…', 'The street party was a huge success…'],
  }, { p: 0.15, good: true }),

  notice('city_chamber_lunch', 'city_chamber_lunch_bad', 'Community Relations', 'MARKETING', '💼', 'press', { ownerTrust: -1 }, {
    from: 'dept:community',
    open: ['One of the talks at the Chamber lunch fell flat.', 'The Chamber luncheon didn\'t go the way we hoped.', 'The room at the Chamber lunch went cold for one of our speakers.'],
    more: ['A joke about the business community landed badly, and a few members mentioned it to the owner.', 'It ran long and wandered, and the owner heard about it from friends who were there.', 'The members were polite, but the owner got a few calls afterward.'],
    subject: ['The Chamber lunch', 'A flat talk at the Chamber'],
    preview: ['One of the talks fell flat…', 'The luncheon didn\'t go as hoped…'],
  }, { p: 0.2 }),
  notice('city_chamber_lunch', 'city_chamber_lunch_good', 'Community Relations', 'MARKETING', '💼', 'money', { funds: 25 }, {
    from: 'dept:community',
    open: ['A business owner at the Chamber lunch wants to sponsor something.', 'The Chamber talk turned into a sponsorship.', 'Someone in the room at the Chamber called us the next morning.'],
    more: ['They signed on for a small in-park sign. The players\' talk sold it.', 'A local firm took a sponsorship after hearing the players.', 'A new sponsor, small but real, straight from the luncheon.'],
    subject: ['A sponsor from the Chamber lunch', 'The Chamber talk paid off'],
    preview: ['A business owner at the lunch wants to sponsor…', 'The Chamber talk turned into a sponsorship…'],
  }, { p: 0.15, good: true }),

  notice('city_budget_hearing', 'city_budget_hearing_bad', 'Community Relations', 'MARKETING', '🏛️', 'press', { ownerTrust: -1 }, {
    from: 'dept:community',
    open: ['The council used the hearing to go after the ballpark lease.', 'The budget hearing turned into questions about our lease.', 'Our testimony became a hearing about the club.'],
    more: ['Two members grilled us about the city\'s costs at the ballpark, and the clip ran on the news. The owner saw it.', 'The questions were pointed and public, and the owner wasn\'t happy to see it on the evening news.', 'We came to talk about the city and spent the hour on the lease. It reached the owner.'],
    subject: ['A rough budget hearing', 'The council and the lease'],
    preview: ['The council went after the ballpark lease…', 'The hearing turned into questions about us…'],
  }, { p: 0.2 }),
  notice('city_budget_hearing', 'city_budget_hearing_good', 'Community Relations', 'MARKETING', '🏛️', 'relations', { ownerTrust: 1 }, {
    from: 'dept:community',
    open: ['The council\'s vote went our way.', 'The budget came out of the hearings the way we hoped.', 'Our testimony helped.'],
    more: ['The funding for the ballpark district held, and the owner was pleased.', 'The district improvements we asked for are in the budget. The owner noticed.', 'The council kept the money for the area around the ballpark, and the owner called to say well done.'],
    subject: ['The council vote went our way', 'Good news from the budget hearings'],
    preview: ['The council\'s vote went our way…', 'The budget came out the way we hoped…'],
  }, { p: 0.15, good: true }),

  notice('ag_spring_fence', 'ag_spring_fence_bad', 'Fan Relations', 'MARKETING', '✍️', 'fans', { atmo: -1 }, {
    from: 'dept:fan_relations',
    open: ['The autograph time at the fence got crowded by dealers.', 'Autograph collectors pushed the kids out at the fence.', 'The fence was a scrum of dealers with binders.'],
    more: ['A few parents complained that their kids never got close, and one posted about it.', 'The kids were stuck at the back, and the parents let us know.', 'It wasn\'t what we set it up for, and the families said so.'],
    subject: ['Dealers at the fence', 'The autograph line went wrong'],
    preview: ['The autograph time got crowded by dealers…', 'Collectors pushed the kids out…'],
  }, { p: 0.2 }),
  notice('ag_spring_fence', 'ag_spring_fence_good', 'Fan Relations', 'MARKETING', '✍️', 'fans', { atmo: 1 }, {
    from: 'dept:fan_relations',
    open: ['A kid\'s moment at the fence got shared everywhere.', 'One photo from the autograph line is all over town.', 'The fence produced the best picture of the spring.'],
    more: ['A player signed a cast and talked to the kid for five minutes. The family posted it.', 'A player gave a kid their batting gloves, and the parents\' video went around.', 'It\'s the kind of picture that sells the season, and the fans loved it.'],
    subject: ['A moment at the fence', 'The picture of the spring'],
    preview: ['A kid\'s moment at the fence got shared…', 'One photo from the autograph line…'],
  }, { p: 0.15, good: true }),

  notice('city_holiday_drive', 'city_holiday_drive_good', 'Community Relations', 'MARKETING', '🎁', 'fans', { atmo: 1 }, {
    from: 'dept:community',
    open: ['The holiday toy drive set a record.', 'The toy drive at the ballpark was the biggest the city has had.', 'The holiday drive filled the concourse.'],
    more: ['The mayor\'s office said it was the best year they\'ve had, and people remember where it happened.', 'The city thanked the club in public, and fans keep mentioning it.', 'The trucks needed two trips. It was a good winter for the club\'s name.'],
    subject: ['A record toy drive', 'The holiday drive set a record'],
    preview: ['The holiday toy drive set a record…', 'The toy drive was the biggest yet…'],
  }, { p: 0.2, good: true }),
];
