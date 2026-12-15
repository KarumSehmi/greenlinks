/**
 * One-off converter: turns the 2024 scrape (data/legacy/unique_player_stats.txt) into the
 * raw dataset format, so the game has data even before a fresh Wikipedia scrape has run.
 *
 *   node scripts/convert-legacy.ts
 */
import { readFileSync } from 'node:fs';
import type { RawDataset, RawPlayer, RawStint } from '../src/core/types.ts';
import { readJson, writeJson } from './lib/io.ts';

const SRC = 'data/legacy/unique_player_stats.txt';
const TIERS = 'data/legacy/player_tiers.json';
const OUT = 'data/players.raw.json.gz';

function toStints(lines: string[]): RawStint[] {
  const perTeam = new Map<string, { seasons: Set<number>; loan: boolean }>();
  for (const line of lines) {
    const m = line.match(/^(\d{4})\/(\d{4}):\s*(.+)$/);
    if (!m) continue;
    const loan = /\(loan\)/i.test(m[3]);
    const team = m[3].replace(/\(loan\)/gi, '').trim();
    if (!team) continue;
    const entry = perTeam.get(team) ?? { seasons: new Set<number>(), loan };
    entry.seasons.add(Number(m[1]));
    perTeam.set(team, entry);
  }
  const stints: RawStint[] = [];
  for (const [team, { seasons, loan }] of perTeam) {
    const sorted = [...seasons].sort((a, b) => a - b);
    let i = 0;
    while (i < sorted.length) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
      stints.push({ team, label: team, from: sorted[i], to: sorted[j] + 1, ...(loan ? { loan } : {}) });
      i = j + 1;
    }
  }
  return stints.sort((a, b) => a.from - b.from);
}

function section(body: string, header: string): string[] {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.trim() === header);
  if (start === -1) return [];
  const out: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (/^(Youth|Senior|International|Managerial) Career$/.test(l.trim())) break;
    out.push(l.trim());
  }
  return out;
}

const text = readFileSync(SRC, 'utf8');
const tiers = readJson<Record<string, string[]>>(TIERS);
const famous = new Map<string, number>();
for (const list of Object.values(tiers)) list.forEach((n, i) => famous.set(n.toLowerCase(), Math.max(famous.get(n.toLowerCase()) ?? 0, 100000 - i * 100)));

const players: RawPlayer[] = [];
for (const block of text.split(/\n(?=Player Name: )/)) {
  const name = block.match(/^Player Name: (.+)$/m)?.[1]?.trim();
  const url = block.match(/^Wikipedia URL: (.+)$/m)?.[1]?.trim();
  if (!name || !url) continue;
  const title = decodeURIComponent(url.split('/wiki/')[1] ?? name).replace(/_/g, ' ');
  const born = block.match(/Date of birth: \((\d{4}-\d{2}-\d{2})\)/i)?.[1];
  const position = block.match(/^Position\(s\): (.+)$/m)?.[1]?.trim();
  const clubs = toStints(section(block, 'Senior Career'));
  const intl = toStints(section(block, 'International Career'));
  if (!clubs.length && !intl.length) continue;
  players.push({
    title,
    name,
    born,
    position,
    views: famous.get(name.toLowerCase()),
    clubs,
    intl,
    youth: toStints(section(block, 'Youth Career')),
    manager: toStints(section(block, 'Managerial Career')),
  });
}

const dataset: RawDataset = { generatedAt: '2024-09-01T00:00:00Z', source: 'legacy-2024-scrape', players };
writeJson(OUT, dataset);
console.log(`Converted ${players.length} players -> ${OUT}`);
