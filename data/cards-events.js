/**
 * data/cards-events.js
 * r300 §122.189 The calendar and events (the design: §122.188).
 *
 * EVENTS: what can happen at the ballpark. Each save keeps four yearly events (the county fair in the lot always one
 * of them), draws four new ones each season, and two once-only ones that never come again (Calendar.js lays them out).
 *   title    its name as a title, on the Schedule and the books ('Classic Car Show'); `name` is how a sentence says it
 *   kind     'yearly' | 'new' | 'once'
 *   size     'big' (a story of 6–8 messages) | 'small' (2–3)
 *   place    'field' (never on a home game's day) | 'lot' | 'plaza' | 'concourse' (may meet a home game: the parking)
 *   days     how many days it runs;  hour: when it starts
 *   month    when in the year (0 = January): yearly on the same week each year; `weekend` to start on a Friday or Saturday
 *   party    the organizer in memory (data/parties.js), or null
 *   dept     who relays it: 'Partnerships' (business) or 'Community Relations'
 *   feeK     what the club earns for hosting ($K)
 *   wx       the chance of rain (%) at which the organizer calls a day off
 *   hook     a sentence about it (the first contact);  worry: what the staff worry about
 *   from     the single message it replaces (r300: rv1–rv11 retired)
 *
 * STEPS: the story's messages in parts (MessageParts), each built from the event's facts ({event}, {organizer},
 * {when}, {place_words}, {fee}, {hook}…). Which steps an event has, and when, is Calendar.stepPlan's.
 */

export const EVENTS = [
  // ── Yearly (the save keeps four; the fair always) ─────────────────────────
  { id: 'county_fair', title: 'County Fair', kind: 'yearly', size: 'big', place: 'lot', days: 3, hour: 10, month: 6, week: 2, weekend: true, party: 'fair_board', dept: 'Community Relations', feeK: [90, 140], wx: 80,
    name: 'the County Fair', hook: 'Rides, livestock barns and a midway fill the lot for three days, the same as every July.', worry: 'Half the parking lot disappears for three days.' },
  { id: 'marathon', title: 'City Marathon', kind: 'yearly', size: 'small', place: 'plaza', days: 1, hour: 7, month: 3, week: 4, sunday: true, party: 'race_org', dept: 'Community Relations', feeK: [15, 25], wx: 90,
    name: 'the city marathon', hook: 'The finish line sits on the plaza outside the gates, with the runners crossing in view of the ballpark.', worry: 'The streets around the ballpark close until early afternoon.' },
  { id: 'hs_championship', title: 'State High School Championship', kind: 'yearly', size: 'small', place: 'field', days: 1, hour: 13, month: 5, week: 1, party: 'schools', dept: 'Community Relations', feeK: [10, 20], wx: 60, from: 'rv7',
    name: 'the state high school championship', hook: 'The two best high school teams in the state want to play the final on a big-league field.', worry: 'Two teams of teenagers on the grass, and their cleats.' },
  { id: 'charity_run', title: 'Charity Run', kind: 'yearly', size: 'small', place: 'plaza', days: 1, hour: 8, month: 4, week: 2, weekend: true, party: 'charity', dept: 'Community Relations', feeK: [0, 5], wx: 90, from: 'rv9',
    name: 'the charity run', hook: 'The run finishes with a lap of the warning track and a crossing at home plate.', worry: 'Thousands of runners and their families on the concourse at once.' },
  { id: 'food_festival', title: 'Food & Music Festival', kind: 'yearly', size: 'big', place: 'lot', days: 2, hour: 11, month: 8, week: 2, weekend: true, party: 'food_fest', dept: 'Partnerships', feeK: [60, 100], wx: 80,
    name: 'the food and music festival', hook: 'Food trucks, two small stages and a beer garden take over the lot for a weekend.', worry: 'The lot is gone for two days, and the cleanup runs long.' },
  { id: 'college_classic', title: 'College Rivalry Game', kind: 'yearly', size: 'small', place: 'field', days: 1, hour: 18, month: 3, week: 2, party: 'university', dept: 'Community Relations', feeK: [20, 35], wx: 60, from: 'rv3',
    name: 'the college rivalry game', hook: 'The two local universities want their rivalry game under the lights at a big-league park.', worry: 'A night game on our grass right before we come home.' },

  // ── New each season ───────────────────────────────────────────────────────
  { id: 'concert', title: 'Stadium Concert', kind: 'new', size: 'big', place: 'field', days: 1, hour: 19, weekend: true, party: 'promoter', dept: 'Partnerships', feeK: [150, 250], wx: 70, from: 'rv1',
    name: 'a stadium concert', hook: 'A stage goes up in center field and the floor fills with fans for one night.', worry: 'Lighting towers in the outfield and a teardown right before we come home.' },
  { id: 'youth_tournament', title: 'Youth Tournament', kind: 'new', size: 'small', place: 'field', days: 2, hour: 9, weekend: true, party: 'youth_league', dept: 'Community Relations', feeK: [15, 30], wx: 60, from: 'rv2',
    name: 'a youth tournament', hook: 'Sixteen youth teams want to play their championship rounds on our field.', worry: 'Two days of games on the infield dirt.' },
  { id: 'corporate_day', title: 'Corporate Field Day', kind: 'new', size: 'small', place: 'field', days: 1, hour: 11, party: 'presenting_sponsor', dept: 'Partnerships', feeK: [30, 50], wx: 70, from: 'rv4',
    name: 'a corporate field day', hook: 'The presenting sponsor wants its employees on the field for batting practice and a softball game.', worry: 'Three hundred office workers on the grass.' },
  { id: 'music_festival', title: 'Music Festival', kind: 'new', size: 'big', place: 'field', days: 2, hour: 14, weekend: true, party: 'promoter', dept: 'Partnerships', feeK: [200, 300], wx: 75, from: 'rv6',
    name: 'a music festival', hook: 'Two stages in the outfield and a weekend of bands, the biggest thing in town that weekend.', worry: 'Two days of crowds on the grass, and the neighbors and the noise.' },
  { id: 'film_shoot', title: 'Film Shoot', kind: 'new', size: 'small', place: 'field', days: 2, hour: 7, party: null, dept: 'Partnerships', feeK: [50, 80], wx: 60, from: 'rv8',
    name: 'a film shoot', hook: 'A film crew wants the ballpark for the big game scene, empty seats dressed as a full house.', worry: 'Cranes and camera track on the field for two days.' },
  { id: 'fireworks', title: 'Fireworks Night', kind: 'new', size: 'small', place: 'field', days: 1, hour: 21, party: 'city', dept: 'Community Relations', feeK: [5, 15], wx: 60, from: 'rv10',
    name: 'a fireworks night', hook: 'The city wants to launch its fireworks show from the outfield.', worry: 'The launch crew on the grass, and the debris after.' },
  { id: 'wedding', title: 'Wedding at Home Plate', kind: 'new', size: 'small', place: 'field', days: 1, hour: 16, weekend: true, party: null, dept: 'Partnerships', feeK: [20, 35], wx: 60, from: 'rv11',
    name: 'a wedding at home plate', hook: 'A couple of lifelong fans want to marry at home plate, with the reception on the concourse.', worry: 'A tent on the warning track and a dance floor by the dugout.' },
  { id: 'car_show', title: 'Classic Car Show', kind: 'new', size: 'small', place: 'lot', days: 1, hour: 9, sunday: true, party: null, dept: 'Partnerships', feeK: [10, 20], wx: 85,
    name: 'a classic car show', hook: 'Two hundred classic cars park in rows across the lot for a Sunday.', worry: 'The lot is full of cars that aren\'t going anywhere.' },
  { id: 'beer_fest', title: 'Craft Beer Festival', kind: 'new', size: 'big', place: 'lot', days: 1, hour: 12, weekend: true, party: 'brewery', dept: 'Partnerships', feeK: [40, 70], wx: 80,
    name: 'a craft beer festival', hook: 'Forty local breweries pour in tents across the lot and up onto the plaza.', worry: 'A lot full of tents, and a crowd that has been drinking all afternoon.' },

  // ── Once only ─────────────────────────────────────────────────────────────
  { id: 'world_tour', title: 'World Tour Concert', kind: 'once', size: 'big', place: 'field', days: 2, hour: 19, weekend: true, party: 'promoter', dept: 'Partnerships', feeK: [400, 600], wx: 75,
    name: 'the world tour', hook: 'One of the biggest bands on the planet wants two nights here on its farewell world tour.', worry: 'Two nights of fifty thousand fans on the field.' },
  { id: 'soccer_friendly', title: 'International Soccer Friendly', kind: 'once', size: 'big', place: 'field', days: 1, hour: 19, party: 'promoter', dept: 'Partnerships', feeK: [250, 350], wx: 85,
    name: 'an international soccer friendly', hook: 'Two famous European clubs want to play a summer friendly here, with a full-size pitch laid over the field.', worry: 'Sod laid over the infield, and a field to rebuild in a hurry.' },
  { id: 'film_premiere', title: 'Film Premiere', kind: 'once', size: 'small', place: 'field', days: 1, hour: 20, party: null, dept: 'Partnerships', feeK: [60, 100], wx: 60,
    name: 'a film premiere on the field', hook: 'A studio wants to premiere its baseball film on a giant screen in center field.', worry: 'A screen the size of a building in the outfield.' },
  { id: 'youth_finals', title: 'National Youth Baseball Finals', kind: 'once', size: 'big', place: 'field', days: 3, hour: 10, party: 'youth_league', dept: 'Community Relations', feeK: [80, 120], wx: 65,
    name: 'the national youth baseball finals', hook: 'The national youth finals want our ballpark for three days, broadcast across the country.', worry: 'Three straight days of games on the field.' },
  { id: 'balloon_festival', title: 'Hot-Air Balloon Festival', kind: 'once', size: 'big', place: 'lot', days: 2, hour: 6, weekend: true, party: null, dept: 'Partnerships', feeK: [70, 110], wx: 70,
    name: 'a hot-air balloon festival', hook: 'Forty balloons launch from the lot at dawn and glow over the ballpark at night.', worry: 'The lot is a launch field for two days.' },
  { id: 'drone_show', title: 'Record-Setting Drone Show', kind: 'once', size: 'small', place: 'field', days: 1, hour: 21, party: null, dept: 'Partnerships', feeK: [40, 70], wx: 60,
    name: 'a record-setting drone show', hook: 'A tech company wants to set a world record with five thousand drones over the ballpark.', worry: 'A launch grid across the outfield.' },
  { id: 'college_football', title: 'College Football Game', kind: 'once', size: 'big', place: 'field', days: 1, hour: 15, month: 8, party: 'university', dept: 'Partnerships', feeK: [200, 300], wx: 90,
    name: 'a college football game', hook: 'A college wants to play a football game on a gridiron laid across the outfield.', worry: 'Goalposts in the outfield and a field torn up by cleats.' },
  { id: 'jazz_night', title: 'Jazz Night', kind: 'once', size: 'small', place: 'concourse', days: 1, hour: 18, party: null, dept: 'Community Relations', feeK: [20, 40], wx: 70,
    name: 'a jazz night on the concourse', hook: 'A summer jazz series wants an evening of bands along the concourse.', worry: 'Stages and chairs on the concourse.' },
  { id: 'tv_finale', title: 'TV Series Finale Shoot', kind: 'once', size: 'small', place: 'field', days: 2, hour: 8, party: null, dept: 'Partnerships', feeK: [90, 140], wx: 60,
    name: 'a TV series finale shoot', hook: 'A hit TV series wants to film its finale at the ballpark.', worry: 'Two days of crew, lights and cables on the field.' },
];

/** The words for a place. */
export const PLACE_WORDS = Object.freeze({ field: 'on the field', lot: 'in the parking lot', plaza: 'on the plaza', concourse: 'on the concourse' });

// ─────────────────────────────────────────────────────────────────────────────
// THE STEPS (in parts)
// ─────────────────────────────────────────────────────────────────────────────

// (tagged MARKETING: optional by tier; a big event's decisions and news are marked important where they're sent, EventCards)
const step = (id, sender, avatar, extra) => ({ id, _eventStep: id.replace(/^ev_/, ''), sender, avatar, tag: 'MARKETING', type: 'normal', body: '{@open} {@ask} {@stakes} {@close}', ...extra });

export const EVENT_STEPS = [

  // First contact: weeks or months ahead.
  step('ev_ask', '{dept}', '📅', {
    from: 'events:ask', autoResolve: 'no', _ttl: 6,
    parts: {
      open: [
        '{organizer_cap} wants the ballpark for {event}, {when}.',
        'A request for {when}: {organizer} hopes to hold {event} at the ballpark.',
        'We heard from {organizer} about {event}, {when}.',
        { text: '{organizer_cap} is back about {event}, {when}, and hopes we\'ll host again.', when: { timesAtLeast: 1 } },
      ],
      ask: [
        '{hook} It would be {place_words}, {days_words}.',
        '{hook} The plan is {place_words} for {days_words}.',
        '{hook} They\'d need us {place_words}, {days_words} in all.',
      ],
      stakes: [
        'The club would earn {fee}. {worry}',
        'Hosting brings in {fee}. The catch: {worry_lc}',
        'It\'s {fee} for the club, and good for the ballpark\'s name. {worry}',
      ],
      close: ['Shall we say yes?', 'Do we host it?', 'Your call.'],
    },
    subject: ['{event_cap} at the ballpark?', 'Hosting {event}', '{event_cap}, {when}?'],
    preview: ['{organizer_cap} wants the ballpark for {event}…', 'A request for {when}…'],
    yesLabel: ['Host it', 'Say yes', 'Book it'], noLabel: ['Turn it down', 'Not this time', 'Pass'],
    yesMsg: ['We\'re hosting {event}, {when}.', 'Booked: {event}, {when}.'], noMsg: ['We turned {event} down.', 'Not this time.'] }),

  // Terms (big): a flat fee, or a share of the gate.
  step('ev_terms', '{dept}', '📝', {
    from: 'events:terms', autoResolve: 'yes', _ttl: 4,
    parts: {
      open: ['The contract for {event} is on the table.', 'One decision on the {event} deal.', '{organizer_cap} sent over terms for {event}.'],
      ask: [
        'We can take a flat {fee}, or a share of the gate that could run well above it.',
        'They\'ll pay a flat {fee}, or give us a cut of every ticket instead.',
        'It\'s a flat {fee}, or a percentage of the gate: more if it sells, less if it doesn\'t.',
      ],
      stakes: [
        'The share pays off with a big crowd and good weather. The flat fee is certain.',
        'A rainy day or a soft crowd would cut the share. The fee doesn\'t move.',
        'The share is the bet; the fee is the safe play.',
      ],
      close: ['Which do we take?', 'Your call.', 'Fee or share?'],
    },
    subject: ['Fee or share for {event}?', 'Terms for {event}', 'How we get paid for {event}'],
    preview: ['A flat fee or a share of the gate…', 'The contract for {event}…'],
    yesLabel: ['The flat fee', 'Take the sure thing', 'Flat fee'], noLabel: ['A share of the gate', 'Take the bet', 'The share'],
    yesMsg: ['The flat fee it is.', 'Signed for the flat fee.'], noMsg: ['We took a share of the gate.', 'Signed for a share.'] }),

  // Parking: the lot or the streets on a home game's day.
  step('ev_parking', 'Stadium Operations', '🅿️', {
    from: 'events:ops', autoResolve: 'no', _ttl: 4, _budgetCost: 'cost',
    parts: {
      open: [
        '{event_cap} falls on the same day as {clash_game}.',
        'A parking problem: {event} and {clash_game} share a day.',
        'We\'re short on parking for {clash_game} because of {event}.',
      ],
      ask: [
        'Remote lots and a shuttle would run {cost} and keep the crowd whole.',
        'For {cost} we\'d rent the downtown garages and run shuttles every ten minutes.',
        'We can spend {cost} on shuttles from the garages, or let the crowd find its own way.',
      ],
      stakes: [
        'Without it, a lot of fans stay home that day.',
        'Fans who can\'t park don\'t come. The gate will show it.',
        'Skipping it saves the money and costs us the walk-up crowd.',
      ],
      close: ['Do we run the shuttles?', 'Your call.', 'Shall we book them?'],
    },
    subject: ['Parking for {clash_game}', '{event_cap} and the parking', 'Shuttles for {clash_game}?'],
    preview: ['{event_cap} takes the lot…', 'A parking problem…'],
    yesLabel: ['Run the shuttles', 'Book the garages', 'Spend it'], noLabel: ['Let fans manage', 'Skip it', 'Save the money'],
    yesMsg: ['The shuttles are booked.', 'The garages are ours for the day.'], noMsg: ['No shuttles; fans will manage.', 'We saved the money.'] }),

  // Security (big).
  step('ev_security', 'Stadium Operations', '🛡️', {
    from: 'events:ops', autoResolve: 'no', _ttl: 4, _budgetCost: 'cost',
    parts: {
      open: ['Security planning for {event}.', 'We\'ve walked the site plan for {event}.', 'A safety question about {event}.'],
      ask: [
        'The organizer\'s plan is thin. Extra staff at the gates and in the crowd would cost the club {cost}.',
        'We\'d like {cost} for more security staff and a medical tent.',
        'Doubling the security staff runs {cost}. The organizer\'s plan covers the minimum.',
      ],
      stakes: [
        'With a crowd this size, something always happens. The question is how fast we handle it.',
        'If anything goes wrong, it\'s our ballpark in the headlines, not theirs.',
        'The minimum is probably fine. Probably.',
      ],
      close: ['Do we add the staff?', 'Your call.', 'Shall we?'],
    },
    subject: ['Security for {event}', 'Keeping {event} safe', 'More staff for {event}?'],
    preview: ['Security planning for {event}…', 'A safety question…'],
    yesLabel: ['Add the staff', 'Spend it', 'Be safe'], noLabel: ['Their plan is enough', 'Skip it', 'Save the money'],
    yesMsg: ['Extra security is booked.', 'More staff and a medical tent.'], noMsg: ['We\'ll go with their plan.', 'No extra staff.'] }),

  // The field's protection (on the field).
  step('ev_field', 'Head Groundskeeper', '🌱', {
    from: 'events:field', autoResolve: 'no', _ttl: 4, _budgetCost: 'cost',
    _fieldNote: { days: 10, yes: 'We covered the field for the event at the ballpark.', no: 'The event left the grass worn; we\'re patching it.', open: 'I\'m waiting on your word about covering the field for the event.' },
    parts: {
      open: ['About {event} on my field.', '{event_cap} is coming, and the grass is my worry.', 'A field question about {event}.'],
      ask: [
        'Covers over the grass and mats on the dirt would run {cost}.',
        'For {cost} I can lay protective flooring and fence off the infield.',
        'I\'d want {cost} for turf covers and a crew to pull them the morning after.',
      ],
      stakes: [
        'Without them, I\'ll be patching the grass for a week.',
        'Skipping it saves the money now and costs more in repairs.',
        'We come home soon after. I\'d like the field ready.',
      ],
      close: ['Can I have the covers?', 'Your call.', 'Do we protect it?'],
    },
    subject: ['The field and {event}', 'Covers for {event}?', 'Protecting the grass'],
    preview: ['About {event} on my field…', 'The grass is my worry…'],
    yesLabel: ['Cover the field', 'Spend it', 'Protect it'], noLabel: ['Leave it open', 'Patch it after', 'Skip it'],
    yesMsg: ['The covers go down the day before.', 'The field will be protected.'], noMsg: ['No covers; we\'ll patch it after.', 'We\'ll repair it after.'] }),

  // A sponsor's tie-in (big).
  step('ev_tiein', 'Partnerships', '🤝', {
    from: 'events:tiein', autoResolve: 'no', _ttl: 4,
    parts: {
      open: ['{sponsor_cap} heard about {event}.', 'A sponsor wants in on {event}.', 'An add-on for {event}: {sponsor} called.'],
      ask: [
        'They\'d pay {tiein} for their name on the entrance and a booth on site.',
        'They\'re offering {tiein} to be the event\'s presenting partner.',
        'For {tiein}, they want signs at the gates and a tent by the main stage.',
      ],
      stakes: [
        'The organizer is fine with it. It\'s found money, and the sponsor would remember.',
        'It clutters the site a little. It also pays.',
        'The only cost is a little space.',
      ],
      close: ['Do we take it?', 'Your call.', 'Shall we?'],
    },
    subject: ['{sponsor_cap} and {event}', 'A sponsor for {event}', 'An add-on deal'],
    preview: ['{sponsor_cap} heard about {event}…', 'A sponsor wants in…'],
    yesLabel: ['Take the deal', 'Yes', 'Add them'], noLabel: ['Keep it clean', 'Pass', 'Not this time'],
    yesMsg: ['{sponsor_cap} is on board.', 'The tie-in is signed.'], noMsg: ['No tie-in this time.', 'We passed.'],
    _revenueToken: 'tiein' }),

  // The eve: a setup problem (big).
  step('ev_eve', 'Stadium Operations', '🛠️', {
    from: 'events:ops', autoResolve: 'no', _ttl: 1, _budgetCost: 'cost',
    parts: {
      open: ['Setup for {event} is behind.', 'A snag the day before {event}.', 'We\'re running late on {event}\'s setup.'],
      ask: [
        'The {snag}. An overnight crew would cost {cost} and get it done.',
        'The {snag}. For {cost} we can bring in a night crew.',
        'The {snag}. Overtime for our crew runs {cost}.',
      ],
      stakes: [
        'Without it, the gates open late.',
        'If we leave it to the organizer, the first hour will be rough.',
        'A late start sends people home early.',
      ],
      close: ['Do we pay the overtime?', 'Your call.', 'Shall we?'],
    },
    subject: ['{event_cap}: setup is behind', 'A snag before {event}', 'Overtime for {event}?'],
    preview: ['Setup for {event} is behind…', 'A snag the day before…'],
    yesLabel: ['Pay the overtime', 'Fix it tonight', 'Spend it'], noLabel: ['Let the organizer handle it', 'Skip it', 'Not our problem'],
    yesMsg: ['The night crew is on it.', 'It\'ll be ready by morning.'], noMsg: ['The organizer will handle it.', 'We left it to them.'] }),

  // The weather: a day called off; a new date that meets a home game; a day lost; a cancellation.
  step('ev_wx_move', 'Stadium Operations', '🌧️', {
    from: 'events:wx', autoResolve: 'no', _ttl: 1, _wxEvent: true,
    parts: {
      open: ['The weather has called off {event}.', '{event_cap} is rained out.', 'Bad news on {event}: the forecast won.'],
      ask: [
        '{organizer_cap} wants to move it to {clash_day}, the same day as {clash_game}. The next open day is {open_day}.',
        'They\'re asking for {clash_day}, but we\'re home that day for {clash_game}. Otherwise it\'s {open_day}.',
        '{organizer_cap}\'s first choice is {clash_day}, game day with {clash_game}. The alternative is {open_day}.',
      ],
      stakes: [
        'Sharing the day means a tight lot and a busy staff. Waiting means a smaller crowd for them.',
        'Doubling up is hard on parking. {organizer_cap} would appreciate it, though.',
        'The game-day crowd and the event crowd would be fighting for the same spaces.',
      ],
      close: ['Which day?', 'Your call.', 'Do we double up?'],
    },
    subject: ['{event_cap}: a new date', 'Rained out: {event}', 'Moving {event}'],
    preview: ['The weather has called off {event}…', '{event_cap} is rained out…'],
    yesLabel: ['Share the game day', 'Give them {clash_day}', 'Double up'], noLabel: ['Take {open_day}', 'Wait for the open day', 'The later date'],
    yesMsg: ['{event_cap} moves to {clash_day}.', 'We\'ll share the day.'], noMsg: ['{event_cap} moves to {open_day}.', 'The later date it is.'] }),
];

/** The weather's notices and the outcome (no decision): built from the facts too. */
const notice = (id, sender, avatar, extra) => ({ id, _eventStep: id.replace(/^ev_/, ''), sender, avatar, tag: 'MARKETING', type: 'normal', body: '{@open} {@more}',
  autoResolve: 'yes', yesLabel: 'Understood', noLabel: 'Understood', _toastOnly: true, yesEffect: {}, noEffect: {}, _ttl: 1, ...extra });

export const EVENT_NOTICES = [
  notice('ev_wx_off', 'Stadium Operations', '🌧️', {
    from: 'events:wx',
    parts: {
      open: ['The weather called off {event} today.', '{event_cap} is rained out.', '{event_cap} is off today: the forecast was too wet.'],
      more: ['It moves to {open_day}.', '{organizer_cap} has rebooked it for {open_day}.', 'The new date is {open_day}.'],
    },
    subject: ['{event_cap}: rained out', 'A new date for {event}', 'Weather: {event} moves'], preview: ['The weather called off {event}…', '{event_cap} is rained out…'] }),
  notice('ev_wx_lost', 'Stadium Operations', '🌧️', {
    from: 'events:wx',
    parts: {
      open: ['Rain wiped out a day of {event}.', 'The weather took a day from {event}.', 'One day of {event} is lost to the rain.'],
      more: ['The rest of it goes on as planned.', 'The other days are still on.', '{organizer_cap} is hoping for better tomorrow.'],
    },
    subject: ['{event_cap}: a day lost', 'Rain at {event}', 'Weather: a day of {event}'], preview: ['Rain wiped out a day of {event}…', 'The weather took a day…'] }),
  notice('ev_wx_cancel', 'Stadium Operations', '🌧️', {
    from: 'events:wx',
    parts: {
      open: ['{event_cap} is off for good.', 'The weather won: {event} is cancelled.', 'There won\'t be {event} this year.'],
      more: ['With no open date left, {organizer} called it off.', 'Rained out twice, and no date left to try again.', '{organizer_cap} couldn\'t find another date.'],
    },
    subject: ['{event_cap}: cancelled', 'No {event} this year', 'Weather: {event} is off'], preview: ['{event_cap} is off for good…', 'The weather won…'] }),
  notice('ev_done', '{dept}', '🎉', {
    from: 'events:done', autoResolve: 'yes',   // (its take is posted by EventCards on the day it comes, not on an answer)
    parts: {
      open: ['{event_cap} is done: {result_line}', 'How {event} went: {result_line}', 'The last of {event} is packed up. {result_line_cap}'],
      more: ['The club\'s take: {take}.', 'It brought in {take} for the club.', 'We earned {take}.'],
    },
    subject: ['How {event} went', '{event_cap}: the wrap-up', 'After {event}'], preview: ['{event_cap} is done…', 'How {event} went…'] }),
];
