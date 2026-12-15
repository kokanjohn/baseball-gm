/**
 * engine/cards/AskCards.js — r391 §122.289 asking before deciding: the question, and the answer as a message a little
 * later (engine/AskAdvice.js reads the decision). A department answers for free; the owner too on the owner's own kind of
 * call, and at a little trust on anything smaller (the owner's answer says so). One question a decision.
 */
import * as StateManager from '../../store/StateManager.js';
import { ASK } from '../../data/constants.js';
import { askable, readOf } from '../AskAdvice.js';
import { composeText } from '../MessageParts.js';
import { gmReason } from '../GmLine.js';
import { dice, diceSeed } from '../Dice.js';
import { _deliverNotice } from './RosterCards.js';

const word = (n) => ['no', 'one thing', 'two things', 'three things', 'four things', 'five things'][n] || `${n} things`;

/** The answer's sentences: each a few versions, the read in words. */
function _reads(card, r, owner) {
  const out = [];
  const Y = card.yesLabel, N = card.noLabel;
  const { yes, no, notes } = r;
  // the crowd
  if (yes.raw > 0) {
    if (yes.crowd >= 1.5) out.push(['The fans would really notice it.', 'It\'s the kind of thing the crowd remembers.', 'This one would land with the fans.']);
    else if (yes.crowd >= 0.4) out.push(['It would help with the crowd a little.', 'Fans would like it, though it won\'t change much.', 'A small plus in the stands, nothing more.']);
    else if (notes.tiredOf) out.push([`We've done ${word(notes.lately)} like it this past week, and fans won't notice one more.`, `After ${word(notes.lately)} like it lately, another won't register with the crowd.`, 'Fans have seen plenty of this lately; one more won\'t move them.']);
    else if (notes.topped) out.push(['The park is already about as lively as it gets; this won\'t add much.', 'The crowd is already with us. This won\'t add much to it.']);
    else out.push(['Honestly, the crowd won\'t notice much either way.', 'I doubt the stands would feel it.']);
  } else if (yes.raw < 0) out.push(['Fans won\'t love it.', 'It\'ll cost us a little with the crowd.', 'The stands won\'t like this part.']);
  if (no.raw < 0) out.push(['Saying no would cost us some goodwill in the stands.', 'Passing on it will disappoint some fans.', 'A no won\'t go over well with the crowd.']);
  // the money
  if (yes.k < 0) {
    if (yes.cantPay) out.push(['The money isn\'t there right now; this would go past what ownership allows.', 'We can\'t really afford it right now.']);
    else if (yes.short) out.push(['It\'s a real piece of what we have left.', 'That would take a real bite out of the funds we have.', 'Money is getting thin, and this isn\'t cheap.']);
    else out.push(['The money is manageable.', 'We can cover it without trouble.', 'The cost is fine.']);
  } else if (yes.k > 0) out.push(['It\'s money we could use.', 'The money is real.', 'It brings in money.']);
  if (no.k < 0) out.push(['Passing on it costs money too.', 'Saying no isn\'t free either.']);
  // the owner, the players
  if (yes.trust < 0) out.push([owner ? 'I won\'t love it.' : 'Ownership won\'t love it.', owner ? 'I\'d rather we didn\'t.' : 'The owner will have a view on this one.']);
  if (no.trust < 0) out.push([owner ? 'I\'d hear about it if we passed.' : 'Ownership will hear about it if we pass.', owner ? 'Passing would cost us with people I deal with.' : 'A no gets back to the owner.']);
  if (yes.trust > 0) out.push([owner ? 'I\'d appreciate it.' : 'The owner would appreciate it.']);
  if (yes.morale < 0) out.push(['The players won\'t be thrilled.', 'It asks something of the players, and they\'ll feel it.']);
  if (no.morale < 0) out.push(['The players would take a no badly.', 'The clubhouse wants this one.']);
  if (r.lean === 'yes') out.push(owner ? [`I'd go with "${Y}".`, `If it were me: "${Y}".`] : [`We'd go with "${Y}".`, `Our read: "${Y}".`, `We lean toward "${Y}".`]);
  else if (r.lean === 'no') out.push(owner ? [`I'd go with "${N}".`, `If it were me: "${N}".`] : [`We'd go with "${N}".`, `Our read: "${N}".`, `We lean toward "${N}".`]);
  else out.push(['It\'s close; either way is defensible.', 'Honestly, it\'s close.', 'Either answer is reasonable here.']);
  return out;
}

/**
 * Ask about a decision: `who` 'staff' or 'owner'. The answer arrives a little later (ASK.delayMin), as a message.
 * Returns { name, atMs, late, cost } or null.
 */
export function askAbout(instanceId, who, nowMs = Date.now()) {
  const st = StateManager.get();
  const card = (st.inbox || []).find(c => c.instanceId === instanceId);
  const a = askable(st, card, nowMs);
  if (!a) return null;
  const owner = who === 'owner';
  const small = owner && !a.owner.ownerOwn;
  const r = readOf(st, card, nowMs);
  const [lo, hi] = ASK.delayMin;
  const atMs = nowMs + Math.round((lo + dice(diceSeed(st), 'ask', instanceId)() * (hi - lo)) * 60_000);
  const subj = String(card.subject || 'that decision').replace(/"/g, '\'');
  const reads = _reads(card, r, owner);
  const parts = { open: owner
      ? (small ? ['Honestly, you don\'t need me for this one.', 'This is the kind of call I hired you to make.', 'You can decide this one yourself, you know.']
               : [`You asked me about "${subj}".`, `About "${subj}":`, `On "${subj}":`])
      : [`You asked about "${subj}".`, `About "${subj}":`, `On "${subj}":`] };
  reads.forEach((v, i) => { parts[`r${i}`] = v; });
  if (small) parts.then = ['Since you asked:', 'But since you asked:'];
  const body = ['{@open}', ...(small ? ['{@then}'] : []), ...reads.map((_, i) => `{@r${i}}`)].join(' ');
  const from = owner ? 'owner' : a.staff.from;
  const w = composeText(st, atMs, { id: owner ? 'ask_answer:owner' : 'ask_answer:staff', from, body, parts,
    subject: [`About "${subj}"`, `Our read on "${subj}"`, `Re: ${subj}`],
    preview: owner ? ['Since you asked…', 'My take…'] : ['Our read…', 'Since you asked…'] });
  if (!w?.body) return null;
  const name = owner ? (st.userTeam?.ownerName || 'The Owner') : a.staff.name;
  StateManager.mutate(s => {
    const c = (s.inbox || []).find(x => x.instanceId === instanceId);
    if (c) c._asked = { who: owner ? 'owner' : 'staff', name, at: nowMs, answerAt: atMs };
    if (small) s.userTeam.ownerTrust = Math.max(0, Math.min(100, (s.userTeam.ownerTrust ?? 60) + ASK.ownerSmallTrust));
  });
  _deliverNotice(`ask:${instanceId}`, {
    cardId: owner ? 'ask_answer_owner' : 'ask_answer', tag: 'ADVICE', sender: name, avatar: owner ? '💼' : '💬',
    subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from,
    ...(w._partsRound ? { _partsRound: w._partsRound } : {}),
    _gmReason: gmReason(card).reason || 'money', _askAbout: instanceId,
  }, atMs);
  return { name, atMs, late: a.late && Number.isFinite(a.due) && atMs > a.due, cost: small };
}
