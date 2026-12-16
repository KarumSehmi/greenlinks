/**
 * Scrapes up-to-date player careers from Wikipedia (via the MediaWiki API, not HTML scraping)
 * and writes data/players.raw.json.gz. Run `npm run data:build` afterwards.
 *
 *   node scripts/scrape-wikipedia.ts [--limit 200] [--concurrency 2] [--max-minutes 300]
 *
 * With --max-minutes, it stops fetching when time runs out and keeps the previous data for
 * any players it didn't reach, so a slow run still produces a usable (partly refreshed) file.
 *
 * Set WIKI_USER_AGENT to identify yourself to Wikimedia (recommended by their API policy),
 * e.g. WIKI_USER_AGENT="GreenLinksBot/2.0 (https://www.greenlinks.club; you@example.com)".
 */
import { parseArgs } from 'node:util';
import type { RawDataset, RawPlayer } from '../src/core/types.ts';
import { stripDisambiguation } from '../src/core/normalize.ts';
import { existsSync, readJson, writeJson } from './lib/io.ts';
import { normalizeTitle, parseFootballInfobox } from './lib/infobox.ts';

const { values: args } = parseArgs({
  options: {
    limit: { type: 'string' },
    concurrency: { type: 'string', default: '2' },
    out: { type: 'string', default: 'data/players.raw.json.gz' },
    categories: { type: 'string' },
    'max-minutes': { type: 'string' },
    'max-pages': { type: 'string' },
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
const USER_AGENT = process.env.WIKI_USER_AGENT?.trim() || 'GreenLinksDataBot/2.0 (football trivia game; data refresh script)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const startedAt = Date.now();
const deadline = args['max-minutes'] ? startedAt + Number(args['max-minutes']) * 60_000 : Infinity;

class RetryableError extends Error {
  waitMs?: number;
  constructor(message: string, waitMs?: number) {
    super(message);
    this.waitMs = waitMs;
  }
}

type ApiResponse = Record<string, any>;

async function api(params: Record<string, string>): Promise<ApiResponse> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } });
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        throw new RetryableError(`HTTP ${res.status}`, retryAfter > 0 ? retryAfter * 1000 : undefined);
      }
      const json = (await res.json()) as ApiResponse;
      if (json.error?.code === 'maxlag') throw new Error('maxlag');
      if (json.error) throw new Error(`API error ${json.error.code}: ${json.error.info}`);
      return json;
    } catch (err) {
      if (attempt >= 6) throw err;
      const wait = Math.max((err as RetryableError).waitMs ?? 0, 1000 * 2 ** attempt);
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
  // Refresh the stalest players first, so a run that hits its time limit picks up where the last one stopped.
  if (existsSync(args.out!)) {
    // Stale = never scraped from Wikipedia. The old site's data has no page views or no appearance counts.
    const isFresh = (p: RawPlayer) => !!p.views && [...p.clubs, ...p.intl].some((c) => c.apps !== undefined);
    const fresh = new Set(readJson<RawDataset>(args.out!).players.filter(isFresh).map((p) => p.title));
    list = [...list.filter((t) => !fresh.has(t)), ...list.filter((t) => fresh.has(t))];
  }
  if (args.limit) list = list.slice(0, Number(args.limit));

  // 2. Fetch wikitext + page views in batches of 50.
  const players: RawPlayer[] = [];
  let skipped = 0;
  const batches = chunk(list, 50);
  const fetched = new Set<string>();
  let stoppedEarly = false;
  await pool(batches, Number(args.concurrency), async (batch, i) => {
    if (Date.now() > deadline || (args['max-pages'] && i * 50 >= Number(args['max-pages']))) {
      stoppedEarly = true;
      return;
    }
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
    for (const t of batch) fetched.add(t);
    for (const page of pages.values()) {
      fetched.add(page.title);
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

  // Out of time: keep last run's data for players we didn't reach, so nobody disappears.
  if (stoppedEarly && existsSync(args.out!)) {
    const previous = readJson<RawDataset>(args.out!);
    const wanted = new Set(list);
    let reused = 0;
    for (const p of previous.players) {
      if (wanted.has(p.title) && !fetched.has(p.title)) {
        players.push(p);
        reused++;
      }
    }
    console.log(`Stopped early after ${fetched.size} pages: kept previous data for ${reused} players not refreshed this run`);
  }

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
