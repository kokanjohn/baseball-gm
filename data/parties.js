/**
 * data/parties.js
 * r298 §122.185 Memory (the design: §122.184): the outside parties a save remembers, and how their names are drawn.
 * Each save draws its own names from these (the save's dice and the club's city); the city release adds its full cast.
 * Each club's GM is a party too (`club:<teamId>`), beside the trade rapport.
 *
 *   kind     sponsor | community | media | city    (how a memory message speaks to them: which department relays)
 *   names    the versions to draw from; {city} is the club's city
 */
export const PARTIES = Object.freeze([
  { id: 'presenting_sponsor', kind: 'sponsor', names: ['{city} Mutual Insurance', 'Keystone Auto Group', 'Northgate Health', 'Lakeshore Credit Union', 'Meridian Energy'] },
  { id: 'bank',        kind: 'sponsor',   names: ['{city} Savings Bank', 'First {city} Bank', '{city} Federal', 'Harborline Bank', 'Crossroads Bank'] },
  { id: 'brewery',     kind: 'sponsor',   names: ['Ironside Brewing', 'Copper Kettle Brewing', 'Riverbend Brewing', 'Old Mill Brewing', 'Tall Pines Brewing'] },
  { id: 'restaurants', kind: 'sponsor',   names: ['Marlowe\'s Kitchen', 'Benny\'s Grill', 'Rosa\'s Cantina', 'Hartley\'s Diners', 'The Corner Pit'] },
  { id: 'apparel',     kind: 'sponsor',   names: ['Northline Outfitters', 'Fieldstone Apparel', 'Highmark Athletic', 'Ridgeway Sportswear'] },
  { id: 'beverage',    kind: 'sponsor',   names: ['Summit Cola', 'BrightSpring', 'Fizzline', 'Glacier Pop'] },
  { id: 'broadcaster', kind: 'media',     names: ['Pinnacle Sports Network', 'Northstar Media', 'Regional Sports One'] },
  { id: 'radio',       kind: 'media',     names: ['{city} Sports Radio', 'The Fan 1050', 'Talk 97.1', 'ESR 880'] },
  { id: 'paper',       kind: 'media',     names: ['the {city} Herald', 'the {city} Ledger', 'the {city} Tribune', 'the {city} Gazette'] },
  { id: 'outlet',      kind: 'media',     names: ['The Sporting Ledger', 'Fieldhouse Magazine', 'The Dugout Review', 'Baseball Weekly'] },   // r305 §122.198 the national outlet ({media_outlet})
  { id: 'city',        kind: 'city',      names: ['the mayor\'s office'] },
  // r299 §122.187 the city's cast (the design: §122.186)
  { id: 'council',     kind: 'city',      names: ['the city council'] },
  { id: 'chamber',     kind: 'city',      names: ['the {city} Chamber of Commerce', 'the {city} Chamber'] },
  { id: 'police',      kind: 'city',      names: ['the {city} Police Department', 'the police department'] },
  { id: 'transit',     kind: 'city',      names: ['{city} Transit', 'the {city} Metro', 'the Regional Transit Authority'] },
  { id: 'visitors',    kind: 'city',      names: ['Visit {city}', 'the {city} Visitors Bureau'] },
  { id: 'schools',     kind: 'city',      names: ['{city} Public Schools', 'the {city} school district'] },   // (r299 the city's)
  { id: 'university',  kind: 'community', names: ['{city} State', 'the University of {city}', '{city} College'] },
  { id: 'charity',     kind: 'community', names: ['the {city} Children\'s Fund', 'Hope Harbor', 'the {city} Food Bank', 'Second Wind'] },
  { id: 'boosters',    kind: 'community', names: ['the Booster Club'] },
  { id: 'alumni',      kind: 'community', names: ['the alumni association', 'the club\'s alumni'] },   // r305 §122.198 the former players (the legends their faces)
  // r300 §122.189 the calendar's organizers
  { id: 'fair_board',  kind: 'community', names: ['the {city} County Fair board', 'the Tri-County Fair board'] },
  { id: 'race_org',    kind: 'community', names: ['the {city} Marathon', 'the {city} Running Club'] },
  { id: 'food_fest',   kind: 'sponsor',   names: ['Taste of {city}', 'the {city} Food & Music Festival'] },
  { id: 'promoter',    kind: 'sponsor',   names: ['Bright Lights Live', 'Northstar Concerts', 'Grandstand Presents'] },
  { id: 'youth_league', kind: 'community', names: ['{city} Youth Baseball', 'the {city} Little League'] },
  { id: 'neighbors',   kind: 'community', names: ['the Eastside Neighborhood Association', 'the Mill District Association', 'the Riverside Neighbors\' Council'] },
]);

/**
 * How an answer weighs with a party, by the kind of ask (a message tagged `party` may give `partyAsk`, or its own
 * `partyW`). An offer turned down isn't a slight; a request turned down is; left to its deadline is worse.
 */
export const PARTY_ASK = Object.freeze({
  offer:   Object.freeze({ yes: 1, no: 0, ignored: -0.5 }),
  request: Object.freeze({ yes: 1, no: -1, ignored: -1.5 }),
});

/**
 * The standing, from the record (never shown): warm at `warm`+, cool at `cool` or less, sour at `sour` or less.
 * Slights fade over `slightDays`, good turns over `goodDays` (about two and three seasons, the user's choice); a big
 * moment (`partyBig`) never fades.
 */
export const MEMORY = Object.freeze({
  warm: 1.75, cool: -0.75, sour: -2.25,
  slightDays: 730, goodDays: 1095,
  newFace: 0.6,   // r299 a record from before the person now in office counts this much
  // the memory messages (a warm party's favor, a cool one pulling back): a party again after `partyGapDays`
  partyGapDays: 30,
});

/**
 * r299 §122.187 The city's people (the design: §122.186): each office has a person the GM deals with, named per save.
 * They change over time: an election every `ELECTION_SEASONS` seasons (the mayor, the councilmember; their cycles
 * apart), or a retirement (`retireChance` a season, the others). The office keeps its memory of the club, but a
 * record from before the person now in office counts `MEMORY.newFace` as much (a fresh start, or a friend lost).
 *   title    how the person is named ('Mayor Okafor')
 *   term     'election' (offset: the cycle's season) | 'retire'
 */
export const CITY_PEOPLE = Object.freeze({
  city:     Object.freeze({ title: 'Mayor', term: 'election', offset: 0 }),
  council:  Object.freeze({ title: 'Councilmember', term: 'election', offset: 2 }),
  chamber:  Object.freeze({ title: 'Chamber president', term: 'retire' }),
  police:   Object.freeze({ title: 'Commander', term: 'retire' }),
  transit:  Object.freeze({ title: 'transit director', term: 'retire' }),
  visitors: Object.freeze({ title: 'bureau director', term: 'retire' }),
  schools:  Object.freeze({ title: 'Superintendent', term: 'retire' }),
});
export const ELECTION_SEASONS = 4;
export const RETIRE_CHANCE = 0.15;
export const CITY_SURNAMES = Object.freeze(['Okafor', 'Reyes', 'Lindqvist', 'Haddad', 'Moreau', 'Castellano', 'Nakamura', 'Brennan', 'Abernathy', 'Delgado',
  'Whitcomb', 'Osei', 'Kowalczyk', 'Takahashi', 'Ferreira', 'Galloway', 'Iverson', 'Mbeki', 'Novak', 'Quintero', 'Ruiz', 'Sandoval', 'Thornbury', 'Vance',
  'Achebe', 'Bellamy', 'Corrigan', 'Dunleavy', 'Escobar', 'Fairbanks', 'Grady', 'Holloway', 'Ito', 'Jaramillo', 'Kessler', 'Lachance', 'Marsh', 'Nyberg']);
