import { useEffect, useState } from 'react';

/**
 * Player photos come straight from Wikipedia's API in the visitor's browser (batched, cached),
 * so they cost nothing to host and stay current.
 */
const API = 'https://en.wikipedia.org/w/api.php';
const STORE_KEY = 'gl:photos:v1';
const TTL = 1000 * 60 * 60 * 24 * 14;

type Entry = { u: string | null; t: number };
const cache = new Map<string, Entry>();
const waiting = new Map<string, ((url: string | null) => void)[]>();
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, Entry>;
  const now = Date.now();
  for (const [k, v] of Object.entries(saved)) if (now - v.t < TTL) cache.set(k, v);
} catch {
  /* ignore */
}

function persist() {
  try {
    const entries = [...cache.entries()].slice(-1500);
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* ignore */
  }
}

function resolve(title: string, url: string | null) {
  cache.set(title, { u: url, t: Date.now() });
  for (const cb of waiting.get(title) ?? []) cb(url);
  waiting.delete(title);
}

async function flush() {
  timer = null;
  const all = [...queue];
  queue = new Set();
  for (let i = 0; i < all.length; i += 50) {
    const batch = all.slice(i, i + 50);
    try {
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        origin: '*',
        prop: 'pageimages',
        piprop: 'thumbnail',
        pithumbsize: '240',
        pilimit: '50',
        redirects: '1',
        titles: batch.join('|'),
      });
      const json = await fetch(`${API}?${params}`).then((r) => r.json());
      const alias = new Map<string, string>();
      for (const n of json.query?.normalized ?? []) alias.set(n.to, n.from);
      for (const r of json.query?.redirects ?? []) alias.set(r.to, alias.get(r.from) ?? r.from);
      const found = new Set<string>();
      for (const p of json.query?.pages ?? []) {
        const original = alias.get(p.title) ?? p.title;
        resolve(original, p.thumbnail?.source ?? null);
        found.add(original);
      }
      for (const t of batch) if (!found.has(t)) resolve(t, null);
    } catch {
      for (const t of batch) {
        for (const cb of waiting.get(t) ?? []) cb(null);
        waiting.delete(t);
      }
    }
  }
  persist();
}

export function requestPhoto(title: string, cb: (url: string | null) => void): void {
  const hit = cache.get(title);
  if (hit) return cb(hit.u);
  const list = waiting.get(title);
  if (list) list.push(cb);
  else waiting.set(title, [cb]);
  queue.add(title);
  timer ??= setTimeout(flush, 40);
}

export function usePhoto(title: string | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => (title ? cache.get(title)?.u : undefined));
  useEffect(() => {
    if (!title) return;
    let live = true;
    requestPhoto(title, (u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [title]);
  return url;
}
