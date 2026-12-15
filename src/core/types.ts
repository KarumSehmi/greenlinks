/**
 * Shared data types used by the data pipeline (scripts/) and the web app (src/).
 */

/** How two players are allowed to be linked. */
export type LinkMode = 'club' | 'both';

/** A spell at a team, as written in a Wikipedia infobox (calendar years). */
export interface RawStint {
  /** Canonical team id (resolved Wikipedia article title, or a plain label). */
  team: string;
  /** Short label for display, e.g. "Manchester City". */
  label: string;
  /** Calendar year the spell started. */
  from: number;
  /** Calendar year the spell ended, or null if it is ongoing. */
  to: number | null;
  loan?: boolean;
  apps?: number;
  goals?: number;
}

/** One player as stored in data/players.raw.json(.gz). */
export interface RawPlayer {
  /** Wikipedia article title; unique key. */
  title: string;
  /** Display name, e.g. "Mohamed Salah". */
  name: string;
  fullName?: string;
  /** ISO date (YYYY-MM-DD) or year (YYYY). */
  born?: string;
  birthPlace?: string;
  position?: string;
  currentClub?: string;
  /** Wikipedia page views over the scrape window; used for difficulty/popularity. */
  views?: number;
  clubs: RawStint[];
  intl: RawStint[];
  youth?: RawStint[];
  manager?: RawStint[];
}

export interface RawDataset {
  generatedAt: string;
  source: string;
  players: RawPlayer[];
}

/** Team kinds in the compact dataset. */
export const TEAM_CLUB = 0;
export const TEAM_INTL = 1;

/**
 * Compact dataset shipped to the browser.
 * teams[i] = [label, kind]
 * players[i] = [name, wikiTitle, position, bornYear (0 = unknown), popularity rank (0 = most popular), stints]
 * stints is a flat number array of triples [teamIndex, firstSeason, lastSeason] where a season
 * is identified by the year it starts (2024 = 2024/25).
 */
export interface CompactDataset {
  v: 2;
  generatedAt: string;
  currentSeason: number;
  teams: [string, number][];
  players: [string, string, string, number, number, number[]][];
}

export interface PuzzleRound {
  /** Player keys (Wikipedia titles). */
  start: string;
  end: string;
  mode: LinkMode;
  /** One shortest chain, including start and end. */
  optimal: string[];
}

export interface PuzzleDay {
  date: string; // YYYY-MM-DD
  rounds: PuzzleRound[];
}

export interface PuzzleSchedule {
  generatedAt: string;
  days: PuzzleDay[];
}
