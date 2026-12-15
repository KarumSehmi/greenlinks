/**
 * Scrapes up-to-date player careers from Wikipedia (via the MediaWiki API, not HTML scraping)
 * and writes data/players.raw.json.gz. Run `npm run data:build` afterwards.
 *
 *   node scripts/scrape-wikipedia.ts [--limit 200] [--concurrency 2]
 *
 * Set WIKI_USER_AGENT to identify yourself to Wikimedia (recommended by their API policy),
 * e.g. WIKI_USER_AGENT="GreenLinksBot/2.0 (https://www.greenlinks.club; you@example.com)".
 */
import { parseArgs } from 'node:util';
import type { RawDataset, RawPlayer } from '../src/core/types.ts';
import { stripDisambiguation } from '../src/core/normalize.ts';
import { writeJson } from './lib/io.ts';
import { normalizeTitle, parseFootballInfobox } from './lib/infobox.ts';

const { values: args } = parseArgs({
  options: {
    limit: { type: 'string' },
    concurrency: { type: 'string', default: '2' },
    out: { type: 'string', default: 'data/players.raw.json.gz' },
    categories: { type: 'string' },
  },
});

const CATEGORIES = args.categories?.split(',') ?? [
  'UEFA Champions League winning players',
  'Premier League players',
  'La Liga players',
  'Bundesliga players',
  'Ligue 1 players',
  'Serie A players',
];

const API = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = process.env.WIKI_USER_AGENT ?? 'GreenLinksDataBot/2.0 (football trivia game; data refresh script)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type ApiResponse = Record<string, any>;

async function api(params: Record<string, string>): Promise<ApiResponse> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as ApiResponse;
      if (json.error?.code === 'maxlag') throw new Error('maxlag');
      if (json.error) throw new Error(`API error ${json.error.code}: ${json.error.info}`);
      return json;
    } catch (err) {
      if (attempt >= 6) throw err;
      const wait = 1000 * 2 ** attempt;
      console.warn(`  retry ${attempt} in ${wait}ms (${(err as Error).message})`);
      await sleep(wait);
    }
  }
}

/** Query with automatic `continue` handling; calls onPage for each response. */
async function apiAll(params: Record<string, string>, onPage: (r: ApiResponse) => void): Promise<void> {
  let cont: Record<string, string> = {};
  for (;;) {
    const r = await api({ ...params, ...cont });
    onPage(r);
    if (!r.continue) return;
    cont = r.continue;
  }
}

async function pool<T>(items: T[], size: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

function chunk<T>(items: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

async function main() {
  // 1. Collect player titles from the league categories.
  const titles = new Set<string>();
  for (const cat of CATEGORIES) {
    const before = titles.size;
    await apiAll({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmnamespace: '0', cmlimit: 'max' }, (r) => {
      for (const m of r.query?.categorymembers ?? []) titles.add(m.title);
    });
    console.log(`Category:${cat}: +${titles.size - before} (total ${titles.size})`);
  }
  let list = [...titles].sort();
  if (args.limit) list = list.slice(0, Number(args.limit));

  // 2. Fetch wikitext + page views in batches of 50.
  const players: RawPlayer[] = [];
  let skipped = 0;
  const batches = chunk(list, 50);
  await pool(batches, Number(args.concurrency), async (batch, i) => {
    const pages = new Map<number, ApiResponse>();
    await apiAll(
      { action: 'query', prop: 'revisions|pageviews', rvprop: 'content', rvslots: 'main', pvipdays: '60', titles: batch.join('|') },
      (r) => {
        for (const p of r.query?.pages ?? []) {
          const prev = pages.get(p.pageid) ?? {};
          pages.set(p.pageid, { ...prev, ...p, revisions: p.revisions ?? prev.revisions, pageviews: { ...(prev.pageviews ?? {}), ...(p.pageviews ?? {}) } });
        }
      },
    );
    for (const page of pages.values()) {
      const text: string | undefined = page.revisions?.[0]?.slots?.main?.content;
      const info = text ? parseFootballInfobox(text) : null;
      if (!info || (!info.clubs.length && !info.intl.length)) {
        skipped++;
        continue;
      }
      const views = Object.values(page.pageviews ?? {}).reduce<number>((a, b) => a + (Number(b) || 0), 0);
      players.push({ title: page.title, name: stripDisambiguation(page.title), views, ...info });
    }
    if (i % 20 === 0) console.log(`Batch ${i + 1}/${batches.length}: ${players.length} players, ${skipped} skipped`);
  });

  // 3. Resolve team links through redirects so "Inter Milan" and "F.C. Internazionale Milano" are one team.
  const teamTitles = new Set<string>();
  for (const p of players) for (const s of [...p.clubs, ...p.intl]) if (s.team !== s.label || /[A-Z]/.test(s.team)) teamTitles.add(s.team);
  const redirect = new Map<string, string>();
  const missing = new Set<string>();
  await pool(chunk([...teamTitles], 50), Number(args.concurrency), async (batch) => {
    const r = await api({ action: 'query', redirects: '1', titles: batch.join('|') });
    const norm = new Map<string, string>();
    for (const n of r.query?.normalized ?? []) norm.set(n.from, n.to);
    for (const rd of r.query?.redirects ?? []) redirect.set(rd.from, normalizeTitle(rd.to));
    for (const p of r.query?.pages ?? []) if (p.missing) missing.add(p.title);
    for (const [from, to] of norm) if (redirect.has(to)) redirect.set(from, redirect.get(to)!);
  });
  for (const p of players) {
    for (const s of [...p.clubs, ...p.intl]) {
      const to = redirect.get(s.team);
      if (to) s.team = to;
    }
  }
  console.log(`Teams: ${teamTitles.size} linked titles, ${redirect.size} redirects resolved, ${missing.size} red links`);

  players.sort((a, b) => a.title.localeCompare(b.title));
  const dataset: RawDataset = { generatedAt: new Date().toISOString(), source: 'wikipedia', players };
  writeJson(args.out!, dataset);
  console.log(`Wrote ${players.length} players (${skipped} pages without a usable infobox) to ${args.out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
