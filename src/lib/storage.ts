import type { LinkMode } from '../core/types.ts';

export interface Attempt {
  chain: string[]; // player keys, including start and end
  valid: boolean;
}

export interface RoundState {
  start: string;
  end: string;
  mode: LinkMode;
  attempts: Attempt[];
  status: 'playing' | 'won' | 'lost';
  hints: { career: boolean; reveal: boolean };
  score: number;
  /** Won with a shortest possible chain. */
  perfect?: boolean;
  /** Draft intermediates the player is editing (keys or free text not yet resolved). */
  draft: (string | null)[];
}

export interface DayState {
  date: string;
  rounds: RoundState[];
  current: number;
  submitted?: boolean;
}

export interface Stats {
  played: number;
  totalScore: number;
  best: number;
  streak: number;
  maxStreak: number;
  lastPlayed?: string;
  history: Record<string, number>;
}

const read = <T,>(key: string): T | null => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled: the game still works, it just won't persist */
  }
};

const isRound = (r: unknown): r is RoundState => {
  const x = r as RoundState;
  return (
    !!x &&
    typeof x.start === 'string' &&
    typeof x.end === 'string' &&
    Array.isArray(x.attempts) &&
    Array.isArray(x.draft) &&
    !!x.hints &&
    ['playing', 'won', 'lost'].includes(x.status)
  );
};

/** Saved progress for a day, or null if missing or written by an incompatible version. */
export const loadDay = (date: string): DayState | null => {
  const d = read<DayState>(`gl:day:${date}`);
  return d && Array.isArray(d.rounds) && d.rounds.every(isRound) && typeof d.current === 'number' ? d : null;
};
export const clearDay = (date: string) => {
  try {
    localStorage.removeItem(`gl:day:${date}`);
  } catch {
    /* ignore */
  }
};
/** A day the player has started but not finished. */
export const isDayInProgress = (date: string) => {
  const d = loadDay(date);
  return !!d && d.rounds.some((r) => r.status === 'playing') && d.rounds.some((r) => r.attempts.length > 0 || r.draft.some(Boolean) || r.status !== 'playing');
};
export const saveDay = (state: DayState) => write(`gl:day:${state.date}`, state);

export const emptyStats = (): Stats => ({ played: 0, totalScore: 0, best: 0, streak: 0, maxStreak: 0, history: {} });
export const loadStats = () => read<Stats>('gl:stats') ?? emptyStats();

function previousDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Record a completed daily game. Archive replays don't count towards streaks. */
export function recordDaily(date: string, score: number): Stats {
  const stats = loadStats();
  if (stats.history[date] !== undefined) return stats;
  stats.history[date] = score;
  stats.played++;
  stats.totalScore += score;
  stats.best = Math.max(stats.best, score);
  stats.streak = stats.lastPlayed === previousDay(date) ? stats.streak + 1 : 1;
  stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
  stats.lastPlayed = date;
  write('gl:stats', stats);
  return stats;
}

export const loadNickname = () => read<string>('gl:nickname') ?? '';
export const saveNickname = (name: string) => write('gl:nickname', name);
export const loadSeenHelp = () => read<boolean>('gl:seen-help') ?? false;
export const saveSeenHelp = () => write('gl:seen-help', true);
