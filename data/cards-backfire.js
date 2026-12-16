/**
 * data/cards-backfire.js — r397 §122.295 when a yes goes wrong. The plan the user approved (Dec 15): an answer that
 * lifts the crowd can backfire; some messages hint at the risk, some don't, and a message always says what happened.
 *
 * Each entry is a follow-up (FOLLOWUP_POOL's shape, spread into it in cards-pool.js) to the message named in `type`,
 * sent by that message's `_followup` ({ on, chance, delayMin, delayMax, backfire: true }) when the roll goes wrong.
 * A notice (nothing to decide): its effect is the backfire, applied once it's read or when it lapses.
 * The words name no one: the follow-up's tokens aren't the original's, so it never names a player or an outlet.
 */

const notice = (type, id, sender, tag, avatar, gmReason, fx, words) => ({
  type, subtype: 'B', card: {
    id, from: words.from, parts: { open: words.open, more: words.more }, body: '{@open} {@more}',
    subject: words.subject, preview: words.preview,
    yesLabel: 'Understood', noLabel: 'Understood', yesMsg: ['Noted.'], noMsg: ['Noted.'],
    autoResolve: 'yes', _toastOnly: true, _backfire: true, _gmReason: gmReason,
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
];
