/**
 * engine/Seasons.js — r342 §122.243 one season count for the league, everywhere (the user's choice, Dec 6).
 *
 * A team can start on any day of a real year, so a season is never named by a calendar year ("2026"). The league
 * counts its own seasons: it has `LEAGUE_SEASONS_BEFORE` seasons behind it when the GM arrives, so the GM's first
 * season is Season 21, and the record behind every player (LeagueHistory, at most 19 seasons deep: a player can't
 * start younger than 20 or play past 38) always falls inside Season 1 and later.
 *
 * Inside the game nothing changes: `seasonNum` counts the GM's seasons from 1, and the baseball calendar keeps its
 * years for dates and ages. Only what's shown goes through here:
 *   leagueSeason(seasonNum)   the league's number for one of the GM's seasons (history's are 0 and below)
 *   seasonOfYear(state, year) the league's number for a season the record names by its year
 *   seasonName(n) / seasonShort(n)   "Season 21" / "S21"
 *
 * PURE: no StateManager.
 */
import { LEAGUE_SEASONS_BEFORE } from '../data/constants.js';

/** The league's number for one of the GM's seasons (`seasonNum`: 1 is the GM's first). */
export const leagueSeason = (seasonNum) => (Number.isFinite(seasonNum) ? seasonNum : 1) + LEAGUE_SEASONS_BEFORE;

/** The league's number for the season the record names by its baseball year. */
export function seasonOfYear(state, year) {
  const base = Number.isFinite(state?.baseYear) ? state.baseYear : year;
  return leagueSeason(year - base + 1);
}

/** "Season 21" (from the GM's season number). */
export const seasonName = (seasonNum) => `Season ${leagueSeason(seasonNum)}`;
/** "S21" (from the GM's season number). */
export const seasonShort = (seasonNum) => `S${leagueSeason(seasonNum)}`;

/** A season-log entry's league number (its season number, or its year). */
export function seasonOfEntry(state, e) {
  if (Number.isFinite(e?.season)) return leagueSeason(e.season);
  if (Number.isFinite(e?.year)) return seasonOfYear(state, e.year);
  return null;
}
