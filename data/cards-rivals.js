/**
 * data/cards-rivals.js
 * r302 §122.193 Rivals and history (the design: §122.192): how the GM hears of it, written in parts.
 *
 *   riv_brief    the manager's word on the clubs with a past (early in the first season; an old save's next day)
 *   riv_new      new history made in play: what happened, and what it means for dealing with that club
 *   riv_series   a series against a club with history: the manager's reminder (the day plan draws it); r303 a rival or
 *                bitter club in our park, rivalry night, its `home` angle (mon_pg_rival merged in)
 *
 * The facts are RivalCards' and AroundGame's: {rival_lines}, {club}, {club_cap}, {moment}, {moment_cap}, {after_line},
 * {history_line}, {come_words}, {where_short}. Notices: what happened, and what follows (MessageParts.NOTICE_PARTS).
 */
const notice = (id, extra) => ({ id, sender: '{manager_name} (Manager)', avatar: '⚔️', tag: 'TRADE', type: 'normal', body: '{@open} {@more}',
  autoResolve: 'yes', yesLabel: 'Understood', noLabel: 'Understood', _toastOnly: true, yesEffect: {}, noEffect: {}, _ttl: 2, ...extra });

export const RIVAL_POOL = [
  notice('riv_brief', {
    from: 'rivals:brief', _tier: 'important',
    parts: {
      open: [
        'Before the season gets going, a word on the clubs we have history with.',
        'You should know who has a past with this club. Some of it goes back a long way.',
        'Every club has its old scores. Here are ours.',
      ],
      more: [
        '{rival_lines} Their front offices remember all of it, and it shows when we try to deal with them.',
        '{rival_lines} None of it is forgotten on their side, so expect it to come up in any trade talk.',
        '{rival_lines} Keep it in mind when the phone rings.',
      ],
    },
    subject: ['The clubs we have history with', 'Old scores around the league', 'A word on our rivals'],
    preview: ['A word on the clubs we have history with…', 'Who has a past with this club…'] }),

  // r330 §122.231 new history: a call to their GM (warmer, or mending it), or Thank You / let it lie (RivalCards sets the
  // labels by how things stand, `_rivalWord`)
  notice('riv_new', {
    from: 'rivals:new', _tier: 'important', _toastOnly: false, _result: true, autoResolve: 'skip', _noRec: true, _gmReason: 'relations',
    yesLabel: ['Call Their GM', 'Pick Up the Phone', 'A Call to Their Front Office'], noLabel: 'Thank You', onYes: 'rival_word', onNo: 'report_thanks', _thanks: { staff: 'manager' },
    yesMsg: ['The call went well. They\'ll remember it.', 'I called. It was a good conversation.'], noMsg: ['Understood.', 'Noted.'],
    parts: {
      open: [
        '{club_cap} won\'t forget {moment}.',
        'That one will stick with {club}: {moment}.',
        'Add {moment} to our history with {club}.',
        'Something new between us and {club}: {moment}.',
        '{moment_cap}: {club} will remember it.',
        'Their front office took note of {moment}, I\'m told.',
      ],
      more: ['{after_line}', 'From what I hear, {after_line_lc}', 'For what it\'s worth, {after_line_lc}',
             'My read: {after_line_lc}', 'The way I see it, {after_line_lc}', 'Where that leaves us: {after_line_lc}'],
    },
    subject: ['{club_cap} won\'t forget this one', 'New history with {club}', 'After this, {club}'],
    preview: ['{club_cap} won\'t forget {moment}…', 'That one will stick with {club}…'] }),

  // r330 §122.231 a series with history: a call to their GM before it (a friendly club), or talking it up with the press
  // (a rival: the crowd, at a little cost with them), or Thank You (AroundGame sets the labels, `_rivalWord`)
  notice('riv_series', {
    from: 'rivals:series', _around: 'rivalSeries', tag: 'SCOUTING', _ttl: 1, _toastOnly: false, _result: true, autoResolve: 'skip', _noRec: true, _gmReason: 'relations',
    yesLabel: ['Call Their GM Before the Series', 'A Call to Their GM', 'Touch Base With Their GM'], noLabel: 'Thank You', onYes: 'rival_word', onNo: 'report_thanks', _thanks: { staff: 'manager' },
    yesMsg: ['Done.', 'It\'s taken care of.'], noMsg: ['Understood.', 'Noted.'],
    parts: {
      open: [
        '{club_cap} {come_words}, and you know the history.',
        'It\'s {club} next, {where_short}.',
        'Next up: {club}, {where_short}.',
      ],
      more: [
        'Everyone remembers {history_line}. {series_line}',
        '{history_line_cap} still comes up whenever we play them. {series_line}',
        'The fans haven\'t forgotten {history_line}. {series_line}',
      ],
    },
    subject: ['{club_cap} {come_words}', 'History with {club}', 'This series means more'],
    preview: ['{club_cap} {come_words}…', 'It\'s {club} next…'],
    // r303 §122.195 a rival or bitter club in our park: rivalry night, an ask to dress the park (mon_pg_rival, merged
    // in; it went by division, and now goes by the real history, the user's choice)
    _angles: {
      // r317 §122.212 a later series the same season: this season's meetings, not the history again
      again: {
        parts: {
          open: [
            '{club_cap} again, {where_short}.',
            'Another series with {club}, {where_short}.',
            'We see {club} again, {where_short}.',
          ],
          more: [
            '{season_line} {series_line}',
            '{season_line} And {series_line_lc}',
            'Where we stand with them this year: {season_line_lc} {series_line}',
          ],
        },
        subject: ['{club_cap} again', 'Another series with {club}', 'Back at it with {club}'],
        preview: ['{club_cap} again, {where_short}…', 'Another series with {club}…'],
      },
      home: {
        from: 'dept:marketing', sender: 'Marketing', tag: 'MARKETING', avatar: '⚔️', type: 'good', _toastOnly: false, _result: false, onYes: null, onNo: null, _thanks: null, _gmReason: 'fans', _noRec: false,
        autoResolve: 'skip', yesLabel: ['Make it an event', 'Dress the park', 'Go big'], noLabel: ['Just play the game', 'Keep it simple', 'No extras'],
        body: '{@open} {@ask} {@stakes} {@close}',
        parts: {
          open: [
            '{club_cap} are in town, and nobody here has forgotten {history_line}.',
            'It\'s {club} at home, and the fans remember {history_line}.',
            '{club_cap} come to our park next. {history_line_cap} still gets brought up.',
            // r333 §122.234 more ways to say it (two home sets read alike on the audit)
            'Our place, {club} in the other dugout. People around here still talk about {history_line}.',
            'The next homestand opens with {club}, and {history_line} hasn\'t been forgotten.',
          ],
          ask: [
            'We\'d like to make it rivalry night: the rally towels we keep in storage, a pregame video, the old-timers on the field, for {misc_cost_xs}.',
            'For {misc_cost_xs} we\'d dress the park for it: the towels from storage on every seat and a video before first pitch.',
            'We want to turn the opener into an event: the towels in storage, a video, the works, at {misc_cost_xs}.',
            'There\'s a box of rally towels in storage and a highlight video ready to cut. Putting it all on would run {misc_cost_xs}.',
            'We could bring back a few old-timers for the first pitch and hand out the towels from storage: {misc_cost_xs} all in.',
          ],
          stakes: [
            'Rivalry nights sell themselves; this would sell a few more.',
            'The crowd will be loud anyway. This makes it louder, and a little fuller.',
            'It\'s a small spend for a night people talk about.',
            'A rival in town fills seats on its own. Dressing it up brings in the walk-up crowd too.',
            'The fans would love it, and so would the gate.',
          ],
          close: ['Shall we?', 'Your call.', 'Can we go ahead?', 'Want us to set it up?', 'Is it a go?'],
        },
        subject: ['Rivalry night: dress the park?', '{club_cap} in town: make it an event?', 'Rivalry night with {club}'],
        preview: ['{club_cap} are in town…', 'It\'s {club} at home…'],
        yesMsg: ['Towels on every seat. It\'s going to be loud.', 'Rivalry night is set.'], noMsg: ['Just baseball today.', 'No extras; just the game.'],
        yesEffect: { gate: { price: 0, fill: 0.06, homeGames: 1 }, atmo: 3, morale: 1 }, noEffect: {}, _budgetCost: 'misc_cost_xs',
      },
    } }),
];
