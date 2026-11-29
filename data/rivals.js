/**
 * data/rivals.js
 * r302 §122.193 Rivals and history (the design: §122.192): the invented past a save starts with, and the history
 * made in play.
 *
 * PAST: what a club's history with ours can be before the save (each with how much it still stings: below zero a
 * grudge, above it goodwill). A new save gives three or four clubs a past (Rivals.pastOf): one arch-rival (usually in
 * our division, two grudges), one or two old grudges, one friendly club. {year} is a season before the save;
 * {old_name} a player or manager of that time.
 *
 * MADE: the history play makes, by kind: its sting, how long it takes to fade (days; a playoff series lingers), and
 * how a sentence says it ({year}, {round}, {player}, {month}, {gap}, {n}).
 *
 * RIVAL: the lines between the levels (the sum of the stings, each fading), and what each level does: a rival's GM
 * sets a higher bar in a deal (`bar`, about 15% of a deal) and calls about half as often (`callShare`); a bitter one
 * won't take our calls at all; a friendly one sets a lower bar (about 10%) and calls more often. A rival's visit
 * brings a bigger crowd (`crowd`).
 */
export const PAST = Object.freeze({
  grudge: Object.freeze([
    { kind: 'series',  sting: -3, text: 'the {year} division series they took from us in the last game' },
    { kind: 'trade',   sting: -3, text: 'the {year} trade that sent {old_name} there for three prospects who never made it' },
    { kind: 'manager', sting: -3, text: 'the manager, {old_name}, who walked out on us for their job in {year}' },
    { kind: 'stadium', sting: -3, text: 'the {year} stadium vote their owner campaigned against' },
    { kind: 'brawl',   sting: -3, text: 'the bench-clearing fight in {year} that cost both clubs a week of suspensions' },
    { kind: 'pennant', sting: -3, text: 'the {year} pennant they won on the last weekend, at our ballpark' },
  ]),
  friendly: Object.freeze([
    { kind: 'partner', sting: 3, text: 'twenty years of swapping prospects without a bad deal between us' },
    { kind: 'mentor',  sting: 3, text: 'the help their front office gave ours when we rebuilt in {year}' },
    { kind: 'spring',  sting: 3, text: 'the spring training complex we shared for a decade' },
  ]),
  oldNames: Object.freeze(['Ray Delacroix', 'Buddy Ostrowski', 'Lefty Marchetti', 'Ace Whitfield', 'Dutch Varga', 'Sonny Albright', 'Chico Barrera', 'Red Pruitt', 'Moose Halvorsen', 'Skip Tanaka']),
});

export const MADE = Object.freeze({
  po_won:     { sting: -4,   fadeDays: 1095, text: 'the {year} {round} we took from them' },
  po_lost:    { sting: -2,   fadeDays: 1095, text: 'the {year} {round} they took from us' },
  race_won:   { sting: -3,   fadeDays: 730,  text: 'the {year} division race we won by {gap}' },
  race_lost:  { sting: -2,   fadeDays: 730,  text: 'the {year} division race they won by {gap}' },
  trade_hurt: { sting: -2,   fadeDays: 730,  text: 'how {player} got hurt weeks after we traded the player to them' },
  trade_bloom:{ sting: -2,   fadeDays: 730,  text: 'how {player} took off after they traded the player to us' },
  backout:    { sting: -2,   fadeDays: 365,  text: 'the deal we backed out of in {month}' },
  trade_done: { sting: 1,    fadeDays: 730,  text: 'the {month} trade between us' },
  tense:      { sting: -1.5, fadeDays: 365,  text: 'the {month} series with {n} hit batters' },
});

export const RIVAL = Object.freeze({
  bitter: -9, rival: -2.5, friendly: 2.5,
  bar: Object.freeze({ rival: 6, bitter: 10, friendly: -4 }),
  callShare: Object.freeze({ rival: 0.5, friendly: 1.5 }),
  crowd: Object.freeze({ rival: 0.04, bitter: 0.06 }),
  // a soured trade: within `soonDays` of the deal, the player we sent hurt for `hurtDays`+, or the one we got up `bloomOvr`+
  soonDays: 45, hurtDays: 15, bloomOvr: 3,
  tenseHbp: 3,
  raceGap: 3,
});
