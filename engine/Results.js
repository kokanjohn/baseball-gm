/**
 * engine/Results.js
 * r329 §122.228–230 The results of the GM's decisions, as decisions (the user's choice in the notices audit): where a
 * real next step exists, the result offers it (another round of the work or move on; into the rotation now or more
 * stretching; shop the player or give them time). One option may be the "nothing more" kind, worded to the situation,
 * never the same words every time. A result with no next step gets Thank You (it warms the sender) and a fitting
 * second option.
 *
 *   asResult(card, { yes, no }, pick)   a news card's fields as a decision: `yes` the step (its label, its action, what
 *                                       the action reads), `no` Thank You ({ thanks: who }) or a way to move on
 *                                       ({ label: [versions] }); `pick` chooses a version (the message's own dice)
 *   MOVE_ON                             the "nothing more" words, by situation
 *   THANK_YOU                           Thank You (one label: it's the same answer everywhere)
 *   step(kind, …)                       the steps a result can offer: praise (tell the player well done: morale +1),
 *                                       shop (the scouting director calls around about the player), star (watch a
 *                                       player who left: Starred), and the work's own (another round of the work, more
 *                                       position work, more sim games, into the rotation)
 *
 * The actions: CardActions `result_option` (praise, shop, star), and the existing coach_work, teach_position,
 * sim_games and move_bp_to_rotation. Thank You: `report_thanks`. PURE: no StateManager.
 */

export const THANK_YOU = 'Thank You';

export const MOVE_ON = Object.freeze({
  work:    ['Leave It There', 'Move On From It', 'That\'s Enough for Now', 'Let It Rest'],
  teach:   ['Leave the Position There', 'That\'s Enough Reps', 'Stop the Position Work'],
  sim:     ['Leave It There for Now', 'Keep Them in the Bullpen', 'No More Sim Games'],
  ready:   ['Not Yet: the Bullpen for Now', 'Keep Them in the Bullpen for Now', 'Hold Off on the Rotation'],
  time:    ['Give Them Time', 'Let It Play Out', 'Stay Patient'],
});

/**
 * The step's card fields. kind: 'praise' | 'shop' | 'star' (result_option); 'work' (coach_work: raw { skill, owner,
 * gain }, costK); 'teach' (teach_position: raw { pos, odds }); 'sim' (sim_games); 'rotation' (move_bp_to_rotation).
 */
export function step(kind, { name = 'them', costK = 0, raw = {}, label = null } = {}) {
  const k = (n) => `$${n}K`;
  switch (kind) {
    case 'praise': return { label: label || [`Tell ${name} Well Done`, `Pass Along My Congratulations`, `Let ${name} Know We Noticed`], onYes: 'result_option', fields: { _resultOpt: 'praise' } };
    case 'shop':   return { label: label || [`Shop ${name} Around`, `See What ${name} Would Bring`, `Call Around About ${name}`], onYes: 'result_option', fields: { _resultOpt: 'shop' } };
    case 'star':   return { label: label || [`Keep an Eye on ${name}`, `Star ${name}`, `Watch ${name} From Here`], onYes: 'result_option', fields: { _resultOpt: 'star' } };
    case 'work':   return { label: label || [`Another Round${costK ? ` (${k(costK)})` : ''}`, `More Work With ${name}${costK ? ` (${k(costK)})` : ''}`, `Run It Again${costK ? ` (${k(costK)})` : ''}`],
                            onYes: 'coach_work', fields: costK ? { _budgetCost: costK } : {},
                            raw: { _workSkill: raw.skill, _workOwner: raw.owner, _workDays: 0, _workGain: raw.gain, _workSource: raw.source || 'cb_work' } };
    case 'teach':  return { label: label || [`Another Week at ${raw.pos}`, `More Reps at ${raw.pos}`, `Keep at ${raw.pos}`], onYes: 'teach_position', raw: { _teachPos: raw.pos, _teachOdds: raw.odds ?? 0.6 } };
    case 'sim':    return { label: label || ['More Sim Games', 'Finish the Stretching', 'Another Round of Sim Games'], onYes: 'sim_games' };
    case 'rotation': return { label: label || [`Put ${name} in the Rotation`, `${name} Starts Next Time Through`, `Into the Rotation Now`], onYes: 'move_bp_to_rotation' };
    default: return null;
  }
}

export function asResult(card, { yes, no }, pick = (xs) => xs[0]) {
  const one = (x) => (Array.isArray(x) ? pick(x) : x);
  const thanks = !!no?.thanks;
  const { _news, ...rest } = card;
  return {
    ...rest, ...(yes.fields || {}), ...(no?.fields || {}),
    // (telling a player well done lifts the room a little; any other step does what it does, nothing more)
    yesEffect: yes.fields?._resultOpt === 'praise' ? { ...(card.yesEffect || {}), morale: 1 } : (yes.fields?.yesEffect || {}), noEffect: no?.effect || {},
    yesLabel: one(yes.label), noLabel: thanks ? THANK_YOU : one(no.label),
    // (r331 a word from the GM, or Thank You: the GM's people, unless the message names another reason)
    autoResolve: 'skip', _noRec: true, _result: true, _gmReason: card._gmReason || yes.fields?._gmReason || 'relations',
    ...(thanks ? { _thanks: typeof no.thanks === 'string' ? { staff: no.thanks } : no.thanks } : {}),
    _raw: { ...(card._raw || {}), ...(yes.raw || {}), onYes: yes.onYes, onNo: thanks ? 'report_thanks' : (no?.onNo || null) },
    yesMsg: card.yesMsg || null, noMsg: card.noMsg || null,
  };
}
