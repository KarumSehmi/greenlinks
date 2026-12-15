import { describe, expect, it } from 'vitest';
import { roundScore } from './scoring.ts';

describe('roundScore', () => {
  it('rewards early, optimal wins', () => {
    expect(roundScore({ won: true, failedAttempts: 0, optimal: true, hintCost: 0 })).toBe(10);
    expect(roundScore({ won: true, failedAttempts: 0, optimal: false, hintCost: 0 })).toBe(8);
    expect(roundScore({ won: true, failedAttempts: 2, optimal: false, hintCost: 0 })).toBe(4);
    expect(roundScore({ won: true, failedAttempts: 2, optimal: false, hintCost: 3 })).toBe(1);
    expect(roundScore({ won: false, failedAttempts: 3, optimal: false, hintCost: 0 })).toBe(0);
  });
});
