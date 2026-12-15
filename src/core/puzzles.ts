import type { PlayerGraph } from './graph.ts';
import type { LinkMode, PuzzleDay, PuzzleRound } from './types.ts';

/** Small deterministic PRNG so a given date always produces the same puzzle. */
export function rng(seedText: string): () => number {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distances (in links) from `source`, explored up to maxDepth. */
function distancesFrom(graph: PlayerGraph, source: number, mode: LinkMode, maxDepth: number): Map<number, number> {
  const dist = new Map<number, number>([[source, 0]]);
  let frontier = [source];
  for (let d = 1; d <= maxDepth && frontier.length; d++) {
    const next: number[] = [];
    for (const node of frontier) {
      for (const n of graph.neighbors(node, mode)) {
        if (!dist.has(n)) {
          dist.set(n, d);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

/**
 * Exact number of links between two players (up to maxLinks) plus the "nicest" shortest chain,
 * i.e. the one that goes through the most popular players at each step.
 */
export function bestShortestChain(graph: PlayerGraph, start: number, end: number, mode: LinkMode, maxLinks: number): number[] | null {
  const fromEnd = distancesFrom(graph, end, mode, maxLinks - 1);
  let best = Infinity;
  for (const n of graph.neighbors(start, mode)) {
    const d = fromEnd.get(n);
    if (d !== undefined && d + 1 < best) best = d + 1;
  }
  if (best === Infinity) return null;
  const chain = [start];
  let cur = start;
  for (let remaining = best; remaining > 0; remaining--) {
    if (remaining === 1) {
      chain.push(end);
      break;
    }
    let pick = -1;
    for (const n of graph.neighbors(cur, mode)) {
      if (n === end || chain.includes(n)) continue;
      if (fromEnd.get(n) === remaining - 1 && (pick === -1 || graph.players[n].rank < graph.players[pick].rank)) pick = n;
    }
    if (pick === -1) return null;
    chain.push(pick);
    cur = pick;
  }
  return chain;
}

export interface RoundSpec {
  mode: LinkMode;
  /** Acceptable number of links in the optimal chain (2 = one intermediate player). */
  links: number[];
  /** Pick start/end from the N most popular players. */
  pool: number;
  /** Only players whose career reached this season (keeps the first round contemporary). */
  activeSince?: number;
}

export function roundSpecs(currentSeason: number): RoundSpec[] {
  return [
    { mode: 'both', links: [2], pool: 300, activeSince: currentSeason - 6 },
    { mode: 'both', links: [3, 2], pool: 450 },
    { mode: 'club', links: [3, 4], pool: 500 },
  ];
}

function lastSeason(graph: PlayerGraph, id: number): number {
  return Math.max(...graph.players[id].stints.map((s) => s.last));
}

export function generateDay(
  graph: PlayerGraph,
  date: string,
  ranked: number[],
  recentlyUsed: Set<number>,
): PuzzleDay {
  const random = rng(`greenlinks:${date}`);
  const used = new Set<number>();
  const rounds: PuzzleRound[] = [];
  for (const spec of roundSpecs(graph.currentSeason)) {
    let candidates = ranked.slice(0, spec.pool).filter((id) => !recentlyUsed.has(id) && !used.has(id));
    if (spec.activeSince) candidates = candidates.filter((id) => lastSeason(graph, id) >= spec.activeSince!);
    let found: PuzzleRound | null = null;
    for (let attempt = 0; attempt < 400 && !found; attempt++) {
      const a = candidates[Math.floor(random() * candidates.length)];
      const b = candidates[Math.floor(random() * candidates.length)];
      if (a === b || a === undefined || b === undefined) continue;
      // Allow a looser match after many failed attempts.
      const allowed = attempt < 250 ? spec.links.slice(0, 1) : spec.links;
      const maxLinks = Math.max(...allowed);
      if (graph.areLinked(a, b, spec.mode)) continue;
      const chain = bestShortestChain(graph, a, b, spec.mode, maxLinks);
      if (!chain || !allowed.includes(chain.length - 1)) continue;
      found = { start: graph.players[a].title, end: graph.players[b].title, mode: spec.mode, optimal: chain.map((id) => graph.players[id].title) };
      used.add(a);
      used.add(b);
    }
    if (!found) throw new Error(`Could not generate round ${rounds.length + 1} for ${date}`);
    rounds.push(found);
  }
  return { date, rounds };
}
