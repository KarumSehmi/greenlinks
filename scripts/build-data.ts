/**
 * Builds the files the web app loads from the raw player dataset:
 *   public/data/players.<hash>.json  compact player graph
 *   public/data/puzzles.json         daily puzzle schedule (past days are kept stable)
 *   public/data/manifest.json        points the app at the current files
 *
 *   node scripts/build-data.ts [--days 400] [--from YYYY-MM-DD]
 */
import { createHash } from 'node:crypto';
import { readdirSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { PlayerGraph } from '../src/core/graph.ts';
import { stintSeasons, currentSeasonStart } from '../src/core/seasons.ts';
import { stripDisambiguation } from '../src/core/normalize.ts';
import { TEAM_CLUB, TEAM_INTL, type CompactDataset, type PuzzleDay, type PuzzleSchedule, type RawDataset, type RawPlayer } from '../src/core/types.ts';
import { existsSync, readJson } from './lib/io.ts';
import { generateDay } from '../src/core/puzzles.ts';

const { values: args } = parseArgs({
  options: {
    input: { type: 'string', default: 'data/players.raw.json.gz' },
    days: { type: 'string', default: '400' },
    from: { type: 'string' },
  },
});

const OUT_DIR = 'public/data';
const raw = readJson<RawDataset>(args.input!);
const current = currentSeasonStart(new Date(raw.generatedAt));

// ---- Teams -----------------------------------------------------------------------------
const teamIndex = new Map<string, number>();
const teamLabels: Map<string, number>[] = [];
const teamKinds: number[] = [];
function teamId(kind: number, id: string, label: string): number {
  const key = `${kind}|${id}`;
  let idx = teamIndex.get(key);
  if (idx === undefined) {
    idx = teamKinds.length;
    teamIndex.set(key, idx);
    teamKinds.push(kind);
    teamLabels.push(new Map());
  }
  const labels = teamLabels[idx];
  labels.set(label, (labels.get(label) ?? 0) + 1);
  return idx;
}

// ---- Players ---------------------------------------------------------------------------
function bornYear(p: RawPlayer): number {
  const y = Number(p.born?.slice(0, 4));
  return Number.isFinite(y) && y > 1800 ? y : 0;
}

function flatten(p: RawPlayer): number[] {
  const out: number[] = [];
  const add = (kind: number, list: RawPlayer['clubs']) => {
    for (const s of list) {
      const range = stintSeasons(s.from, s.to, current);
      if (!range || range[0] < 1860) continue;
      out.push(teamId(kind, s.team, s.label), range[0], range[1]);
    }
  };
  add(TEAM_CLUB, p.clubs);
  add(TEAM_INTL, p.intl);
  return out;
}

const usable = raw.players.filter((p) => p.clubs.length > 0);
// Popularity: Wikipedia page views, then career length as a tie-breaker.
const careerLength = (p: RawPlayer) => p.clubs.reduce((n, s) => n + ((s.to ?? current + 1) - s.from), 0);
usable.sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || careerLength(b) - careerLength(a) || a.title.localeCompare(b.title));

// Display names, disambiguated when two players share one.
const baseName = (p: RawPlayer) => stripDisambiguation(p.name || p.title);
const nameCount = new Map<string, number>();
for (const p of usable) nameCount.set(baseName(p).toLowerCase(), (nameCount.get(baseName(p).toLowerCase()) ?? 0) + 1);
const seenNames = new Set<string>();
function displayName(p: RawPlayer): string {
  const base = baseName(p);
  let name = base;
  if ((nameCount.get(base.toLowerCase()) ?? 0) > 1) {
    const year = bornYear(p);
    name = year ? `${base} (b. ${year})` : p.title !== base ? p.title : base;
  }
  let unique = name;
  for (let i = 2; seenNames.has(unique.toLowerCase()); i++) unique = `${name} #${i}`;
  seenNames.add(unique.toLowerCase());
  return unique;
}

const compactPlayers: CompactDataset['players'] = usable.map((p, rank) => [
  displayName(p),
  p.title,
  (p.position ?? '').slice(0, 60),
  bornYear(p),
  rank,
  flatten(p),
]);

const compact: CompactDataset = {
  v: 2,
  generatedAt: raw.generatedAt,
  currentSeason: current,
  teams: teamKinds.map((kind, i) => {
    const label = [...teamLabels[i].entries()].sort((a, b) => b[1] - a[1])[0][0];
    return [label, kind];
  }),
  players: compactPlayers,
};

// ---- Write players file (content-hashed for long-term caching) -----------------------------
mkdirSync(OUT_DIR, { recursive: true });
const playersJson = JSON.stringify(compact);
const hash = createHash('sha256').update(playersJson).digest('hex').slice(0, 10);
const playersFile = `players.${hash}.json`;
for (const f of readdirSync(OUT_DIR)) if (/^players\..+\.json$/.test(f) && f !== playersFile) unlinkSync(`${OUT_DIR}/${f}`);
writeFileSync(`${OUT_DIR}/${playersFile}`, playersJson);
console.log(`Players: ${compact.players.length}, teams: ${compact.teams.length}, ${(playersJson.length / 1e6).toFixed(2)} MB -> ${playersFile}`);

// ---- Puzzles ------------------------------------------------------------------------------
const graph = new PlayerGraph(compact);
const ranked = graph.players.map((p) => p.id); // already sorted by popularity
const today = args.from ?? new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
// Keep every day people may already be playing (today and tomorrow, for time zones ahead of UTC).
const keepBefore = addDays(today, 2);
const existingPath = `${OUT_DIR}/puzzles.json`;
const kept: PuzzleDay[] = existsSync(existingPath)
  ? readJson<PuzzleSchedule>(existingPath).days.filter(
      (d) => d.date < keepBefore && d.rounds.every((r) => r.optimal.every((t) => graph.byKey(t))),
    )
  : [];

const days: PuzzleDay[] = [...kept];
const recent: number[][] = kept
  .slice(-21)
  .map((d) => d.rounds.flatMap((r) => [graph.byKey(r.start)!.id, graph.byKey(r.end)!.id]));
const dayCount = Number(args.days);
const firstNew = kept.length && kept[kept.length - 1].date >= today ? addDays(kept[kept.length - 1].date, 1) : today;
const start = new Date(`${firstNew}T00:00:00Z`);
for (let i = 0; i < dayCount; i++) {
  const date = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
  const recentlyUsed = new Set(recent.slice(-21).flat());
  const day = generateDay(graph, date, ranked, recentlyUsed);
  recent.push(day.rounds.flatMap((r) => [graph.byKey(r.start)!.id, graph.byKey(r.end)!.id]));
  days.push(day);
  if (i % 50 === 0) console.log(`  ${date}: ${day.rounds.map((r) => `${r.start} → ${r.end} (${r.optimal.length - 1})`).join(' | ')}`);
}
const schedule: PuzzleSchedule = { generatedAt: new Date().toISOString(), days };
writeFileSync(existingPath, JSON.stringify(schedule));
writeFileSync(
  `${OUT_DIR}/manifest.json`,
  JSON.stringify({ players: playersFile, puzzles: 'puzzles.json', generatedAt: raw.generatedAt, source: raw.source }, null, 2),
);
console.log(`Puzzles: kept ${kept.length} past days, generated ${dayCount} from ${firstNew}`);
