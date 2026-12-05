/**
 * engine/SupportStaff.js — r336 §122.237 the people behind the club's other offices: the Head Groundskeeper, the Travel
 * Coordinator, the Team Physician and the head of the Ticket Office. Each has a last name (from the staff names, never
 * one in use) and an id in the record (People.js), so the GM can rename them (Team → Staff) and every message from
 * their office shows "Name, Role" (Senders.js). They're club employees, not hires: no salary on the books, no
 * contract, no market. The relationship is the one the club already keeps (`userTeam[rel]`).
 *
 *   userTeam.supportStaff = { groundskeeper: { id, name }, travel, physician, ticketOffice }
 *
 * The messages keep their sender as written (the office: 'Head Groundskeeper', 'Ticket Office'): what it's shown as
 * comes from here, so a rename reads everywhere, old messages included.
 *
 * Pure: takes the state (or a draft to change).
 */
import { STAFF_NAMES } from '../data/player-names.js';
import { enroll, namesInUse } from './People.js';

export const SUPPORT_STAFF = Object.freeze([
  Object.freeze({ key: 'groundskeeper', role: 'Head Groundskeeper', sender: 'Head Groundskeeper', rel: 'groundskeeperRelationship', channel: 'groundskeeper' }),
  Object.freeze({ key: 'travel',        role: 'Travel Coordinator', sender: 'Travel Coordinator', rel: 'travelRelationship',        channel: 'travel' }),
  Object.freeze({ key: 'physician',     role: 'Team Physician',     sender: 'Team Physician',     rel: 'physicianRelationship',     channel: 'physician' }),
  Object.freeze({ key: 'ticketOffice',  role: 'Ticket Office',      sender: 'Ticket Office',      rel: 'ticketOfficeRelationship',  channel: 'ticket_office' }),
]);

const BY_SENDER = new Map(SUPPORT_STAFF.map(s => [s.sender, s]));
const BY_KEY = new Map(SUPPORT_STAFF.map(s => [s.key, s]));
const BY_CHANNEL = new Map(SUPPORT_STAFF.map(s => [s.channel, s]));

/** A string's own small hash (the names are picked without a draw on any random stream). */
function _hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/**
 * Every office has its person (on a draft): a new game, or a save from before r336. A name nobody in the league goes
 * by (People's record, our staff and owner, every club's manager and GM). Returns the keys filled.
 */
export function ensureSupportStaff(draft) {
  const u = draft?.userTeam;
  if (!u) return [];
  const staff = u.supportStaff || (u.supportStaff = {});
  const used = new Set([...namesInUse(draft), ...Object.values(u.coachingStaff || {}).map(c => c?.name), u.ownerName,
    ...(draft.leagueTeams || []).flatMap(t => [t.manager?.name, t.gm?.name]), ...(draft.managerPool || []).map(m => m?.name),
    ...Object.values(staff).map(s => s?.name)].filter(Boolean));
  const filled = [];
  for (const s of SUPPORT_STAFF) {
    if (staff[s.key]?.name && staff[s.key]?.id) continue;
    const free = STAFF_NAMES.filter(n => !used.has(n));
    const pool = free.length ? free : STAFF_NAMES;
    const name = staff[s.key]?.name || pool[_hash(`${u.abbr || u.name || 'club'}:${s.key}:${draft.seasonNum || 1}`) % pool.length];
    used.add(name);
    const who = { ...(staff[s.key] || {}), name };
    enroll(draft, who, { role: s.key, clubId: 'user', season: draft.seasonNum || 1 });
    staff[s.key] = { id: who.id, name: who.name };
    filled.push(s.key);
  }
  return filled;
}

/** The office a message's sender is (null: not one of these). */
export function supportOfSender(sender) { return BY_SENDER.get(String(sender || '').trim()) || null; }
/** The office by its key, or by its Compose channel. */
export function supportOf(key) { return BY_KEY.get(key) || BY_CHANNEL.get(key) || null; }

/** The person in the office now ({ id, name }; null before they're named). */
export function supportPerson(state, key) {
  const s = supportOf(key);
  const p = s ? state?.userTeam?.supportStaff?.[s.key] : null;
  if (!p?.name) return null;
  const now = p.id ? state?.people?.[p.id]?.name : null;
  return { id: p.id || null, name: now || p.name };
}

/** The relationship with the office (the club's; 50 when it's never been set). */
export function supportRelationship(state, key) {
  const s = supportOf(key);
  return s ? (state?.userTeam?.[s.rel] ?? 50) : 50;
}
