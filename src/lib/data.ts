import { PlayerGraph } from '../core/graph.ts';
import { generateDay } from '../core/puzzles.ts';
import type { CompactDataset, PuzzleDay, PuzzleSchedule } from '../core/types.ts';

export interface Manifest {
  players: string;
  puzzles: string;
  generatedAt: string;
  source: string;
}

export interface GameData {
  graph: PlayerGraph;
  schedule: PuzzleSchedule;
  manifest: Manifest;
}

let cache: Promise<GameData> | null = null;

export function loadGameData(): Promise<GameData> {
  cache ??= (async () => {
    const load = async (fresh: boolean) => {
      const init: RequestInit = fresh ? { cache: 'reload' } : {};
      const manifest = (await fetch('/data/manifest.json', init).then(ok)) as Manifest;
      const [players, schedule] = await Promise.all([
        fetch(`/data/${manifest.players}`).then(ok) as Promise<CompactDataset>,
        fetch(`/data/${manifest.puzzles}`, init).then(ok) as Promise<PuzzleSchedule>,
      ]);
      return { graph: new PlayerGraph(players), schedule, manifest };
    };
    // A manifest cached from before a deploy can point at a data file that no longer exists.
    return load(false).catch(() => load(true));
  })();
  cache.catch(() => (cache = null));
  return cache;
}

async function ok(res: Response): Promise<unknown> {
  if (!res.ok) throw new Error(`Failed to load ${res.url} (${res.status})`);
  return res.json();
}

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The puzzle for a date, falling back to generating one in the browser if the schedule has run out. */
export function puzzleFor(data: GameData, date: string): PuzzleDay {
  const day = data.schedule.days.find((d) => d.date === date);
  if (day && day.rounds.every((r) => data.graph.byKey(r.start) && data.graph.byKey(r.end))) return day;
  return generateDay(data.graph, date, data.graph.players.map((p) => p.id), new Set());
}

/** Dates (most recent first) that can be replayed from the archive. */
export function archiveDates(data: GameData, today: string): string[] {
  return data.schedule.days
    .map((d) => d.date)
    .filter((d) => d < today)
    .sort()
    .reverse();
}
