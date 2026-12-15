import { describe, expect, it } from 'vitest';
import { PlayerGraph } from './graph.ts';
import { stintSeasons, formatSeasonList } from './seasons.ts';
import { searchPlayers } from './search.ts';
import type { CompactDataset } from './types.ts';

// teams: 0 Club A, 1 Club B, 2 Club C, 3 Nation (intl)
const data: CompactDataset = {
  v: 2,
  generatedAt: '2026-01-01',
  currentSeason: 2025,
  teams: [['Club A', 0], ['Club B', 0], ['Club C', 0], ['Nation', 1]],
  players: [
    ['Alpha One', 'Alpha One', 'FW', 1990, 0, [0, 2010, 2012, 3, 2010, 2015]],
    ['Bravo Two', 'Bravo Two', 'MF', 1991, 1, [0, 2012, 2014, 1, 2015, 2017]],
    ['Charlie Three', 'Charlie Three', 'DF', 1992, 2, [1, 2017, 2019]],
    ['Delta Four', 'Delta Four', 'GK', 1993, 3, [2, 2001, 2003, 3, 2014, 2016]],
    ['Ünal Echo', 'Ünal Echo', 'DF', 1994, 4, [2, 2003, 2005]],
  ],
};
const g = new PlayerGraph(data);

describe('PlayerGraph', () => {
  it('links players who shared a team in the same season', () => {
    expect(g.sharedTeams(0, 1, 'club').map((s) => [s.team.label, s.seasons])).toEqual([['Club A', [2012]]]);
    expect(g.areLinked(0, 2, 'both')).toBe(false);
  });

  it('respects link mode for international teams', () => {
    expect(g.areLinked(0, 3, 'both')).toBe(true);
    expect(g.areLinked(0, 3, 'club')).toBe(false);
  });

  it('finds shortest chains', () => {
    expect(g.shortestPath(0, 2, 'club')).toEqual([0, 1, 2]);
    expect(g.shortestPath(2, 4, 'both')).toEqual([2, 1, 0, 3, 4]);
    expect(g.shortestPath(2, 4, 'club')).toBeNull();
  });

  it('checks a chain and grades intermediates', () => {
    const ok = g.checkChain([0, 1, 2], 'club');
    expect(ok.valid).toBe(true);
    expect(ok.verdicts).toEqual(['good']);
    const bad = g.checkChain([0, 3, 2], 'club');
    expect(bad.valid).toBe(false);
    expect(bad.verdicts).toEqual(['bad']);
    const dup = g.checkChain([0, 1, 0, 1, 2], 'club');
    expect(dup.valid).toBe(false);
  });

  it('searches with accents and surnames', () => {
    expect(searchPlayers(g, 'unal')[0].name).toBe('Ünal Echo');
    expect(searchPlayers(g, 'two')[0].name).toBe('Bravo Two');
    // surname prefix ranks by popularity, not below a weaker first-name match
    expect(searchPlayers(g, 'echo')[0].name).toBe('Ünal Echo');
  });
});

describe('seasons', () => {
  it('expands calendar years to seasons', () => {
    expect(stintSeasons(2017, 2019, 2026)).toEqual([2017, 2018]);
    expect(stintSeasons(2019, 2019, 2026)).toEqual([2019, 2019]);
    expect(stintSeasons(2024, null, 2026)).toEqual([2024, 2026]);
  });
  it('formats season lists', () => {
    expect(formatSeasonList([2012, 2013, 2014, 2017])).toBe('2012/13–2014/15, 2017/18');
  });
});
