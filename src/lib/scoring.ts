export const MAX_LIVES = 3;
export const MAX_INTERMEDIATES = 6;
export const MAX_ROUND_SCORE = 10;
export const HINT_COST = { career: 1, reveal: 2 } as const;

/**
 * Round score: a first-try win is worth 8, a second-try win 6 and a third-try win 4.
 * Matching the optimal (shortest) chain adds 2. Hints cost points, but a win always scores at least 1.
 */
export function roundScore(opts: { won: boolean; failedAttempts: number; optimal: boolean; hintCost: number }): number {
  if (!opts.won) return 0;
  const livesLeft = MAX_LIVES - opts.failedAttempts;
  const base = 4 + 2 * (livesLeft - 1) + (opts.optimal ? 2 : 0);
  return Math.max(1, Math.min(MAX_ROUND_SCORE, base - opts.hintCost));
}
