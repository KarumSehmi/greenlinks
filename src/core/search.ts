import type { Player, PlayerGraph } from './graph.ts';
import { normalizeName } from './normalize.ts';

/**
 * Autocomplete over player names. An exact name match comes first; after that any name with a
 * word starting with the query ranks by popularity, so "salah" finds Mohamed Salah first.
 */
export function searchPlayers(graph: PlayerGraph, query: string, limit = 8): Player[] {
  const q = normalizeName(query);
  if (q.length < 2) return [];
  const scored: { p: Player; score: number }[] = [];
  for (const p of graph.players) {
    const n = p.norm;
    let score: number;
    if (n === q) score = 0;
    else if (n.startsWith(q) || n.includes(' ' + q)) score = 1;
    else if (q.length >= 3 && n.includes(q)) score = 2;
    else continue;
    scored.push({ p, score });
  }
  scored.sort((a, b) => a.score - b.score || a.p.rank - b.p.rank);
  return scored.slice(0, limit).map((s) => s.p);
}

/** Resolve typed text to a player: exact (normalised) match, preferring the most popular. */
export function resolvePlayer(graph: PlayerGraph, text: string): Player | undefined {
  const q = normalizeName(text);
  if (!q) return undefined;
  let best: Player | undefined;
  for (const p of graph.players) {
    if (p.norm === q && (!best || p.rank < best.rank)) best = p;
  }
  return best;
}
