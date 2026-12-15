/** The season (by start year) that is in progress on a date. Seasons roll over on 1 July. */
export function currentSeasonStart(date: Date = new Date()): number {
  return date.getUTCMonth() >= 6 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
}

/**
 * Convert a spell in calendar years (as written in infoboxes, e.g. "2017–2019") into the
 * inclusive range of seasons it covers, identified by start year.
 *   2017–2019 -> 2017/18, 2018/19   => [2017, 2018]
 *   2019      -> 2019/20            => [2019, 2019]
 *   2024–     -> up to the current season
 */
export function stintSeasons(from: number, to: number | null, current: number): [number, number] | null {
  if (!Number.isFinite(from)) return null;
  let last: number;
  if (to === null) last = Math.max(from, current);
  else if (to <= from) last = from;
  else last = to - 1;
  if (last < from) return null;
  return [from, Math.min(last, Math.max(from, current))];
}

export function formatSeason(start: number): string {
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Compress a sorted list of seasons into readable ranges: [2012,2013,2014,2017] -> "2012/13–2014/15, 2017/18". */
export function formatSeasonList(seasons: number[]): string {
  const s = [...new Set(seasons)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(i === j ? formatSeason(s[i]) : `${formatSeason(s[i])}–${formatSeason(s[j])}`);
    i = j + 1;
  }
  return parts.join(', ');
}
