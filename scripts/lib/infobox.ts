/**
 * Minimal, dependency-free parser for Wikipedia's {{Infobox football biography}} wikitext.
 */
import type { RawStint } from '../../src/core/types.ts';

const INFOBOX_NAME = /^infobox[ _]+(football|soccer|footballer)/i;

/** Return the text between the braces of the football infobox, or null. */
export function findInfobox(wikitext: string): string | null {
  let idx = 0;
  while ((idx = wikitext.indexOf('{{', idx)) !== -1) {
    const after = wikitext.slice(idx + 2, idx + 80).trimStart();
    if (INFOBOX_NAME.test(after)) {
      let depth = 0;
      for (let i = idx; i < wikitext.length - 1; i++) {
        if (wikitext[i] === '{' && wikitext[i + 1] === '{') {
          depth++;
          i++;
        } else if (wikitext[i] === '}' && wikitext[i + 1] === '}') {
          depth--;
          i++;
          if (depth === 0) return wikitext.slice(idx + 2, i - 1);
        }
      }
      return null;
    }
    idx += 2;
  }
  return null;
}

/** Split a template body into named parameters, respecting nested {{ }} and [[ ]]. */
export function templateParams(body: string): Map<string, string> {
  const parts: string[] = [];
  let depthT = 0;
  let depthL = 0;
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '{{') { depthT++; cur += two; i++; continue; }
    if (two === '}}') { depthT--; cur += two; i++; continue; }
    if (two === '[[') { depthL++; cur += two; i++; continue; }
    if (two === ']]') { depthL--; cur += two; i++; continue; }
    if (body[i] === '|' && depthT === 0 && depthL === 0) {
      parts.push(cur);
      cur = '';
      continue;
    }
    cur += body[i];
  }
  parts.push(cur);
  const params = new Map<string, string>();
  for (const part of parts.slice(1)) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim().toLowerCase().replace(/[ _]/g, '');
    params.set(key, part.slice(eq + 1).trim());
  }
  return params;
}

const KEEP_FIRST_ARG = new Set(['nowrap', 'nobr', 'small', 'nobold', 'abbr', 'lang', 'nobreak', 'sup', 'sub', 'tooltip', 'lang-en']);

/** Strip refs, comments and templates (keeping the content of a few formatting templates). */
export function cleanWikitext(value: string): string {
  let v = value
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/&rarr;/g, '→');
  for (let guard = 0; guard < 20 && v.includes('{{'); guard++) {
    const next = v.replace(/\{\{([^{}]*)\}\}/g, (_, inner: string) => {
      const [name, ...args] = splitTopLevel(inner);
      const n = name.trim().toLowerCase();
      if (KEEP_FIRST_ARG.has(n)) return args.find((a) => !a.includes('=')) ?? '';
      if (n === 'loan' || n === 'on loan') return '(loan)';
      if (n === 'ndash' || n === 'snd' || n === 'spaced ndash') return '–';
      return '';
    });
    if (next === v) break;
    v = next;
  }
  return v.replace(/\s+/g, ' ').trim();
}

function splitTopLevel(inner: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === '[[') { depth++; cur += two; i++; continue; }
    if (two === ']]') { depth--; cur += two; i++; continue; }
    if (inner[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += inner[i];
  }
  out.push(cur);
  return out;
}

/** Replace [[target|label]] with label and [[target]] with target. */
export function stripLinks(text: string): string {
  return text.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').trim();
}

export function normalizeTitle(title: string): string {
  const t = title.replace(/_/g, ' ').replace(/#.*$/, '').replace(/^:/, '').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function parseTeam(raw: string): { team: string; label: string; loan: boolean } | null {
  const v = cleanWikitext(raw);
  if (!v) return null;
  const loan = /\(loan\)|→|\bloan\b/i.test(v);
  const link = v.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
  if (link) {
    const team = normalizeTitle(link[1]);
    const label = stripLinks(link[2] ?? link[1]).replace(/\s+/g, ' ').trim();
    if (team) return { team, label: label || team, loan };
  }
  const label = stripLinks(v).replace(/→/g, '').replace(/\((on )?loan\)/gi, '').replace(/\s+/g, ' ').trim();
  if (!label || /^[\d\s()–-]+$/.test(label)) return null;
  return { team: label, label, loan };
}

/** "2013–2015" -> {2013, 2015}; "2019–" -> {2019, null}; "2019" -> {2019, 2019}. */
export function parseYears(raw: string): { from: number; to: number | null } | null {
  const v = cleanWikitext(raw);
  const range = v.match(/(\d{4})\s*[–—−-]\s*(\d{4}|\d{2})?/);
  if (range) {
    const from = Number(range[1]);
    if (!range[2]) return { from, to: null };
    let to = Number(range[2]);
    if (range[2].length === 2) to = Math.floor(from / 100) * 100 + to;
    return { from, to: to < from ? from : to };
  }
  const single = v.match(/(\d{4})/);
  if (single) return { from: Number(single[1]), to: Number(single[1]) };
  return null;
}

function firstInt(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const m = cleanWikitext(raw).match(/\d+/);
  return m ? Number(m[0]) : undefined;
}

function stints(params: Map<string, string>, yearsKey: string, teamKey: string, appsKey?: string, goalsKey?: string): RawStint[] {
  const out: RawStint[] = [];
  for (let n = 1; n <= 80; n++) {
    const years = params.get(`${yearsKey}${n}`);
    const team = params.get(`${teamKey}${n}`);
    if (years === undefined && team === undefined) {
      if (n > 3) break;
      continue;
    }
    if (!years || !team) continue;
    const y = parseYears(years);
    const t = parseTeam(team);
    if (!y || !t) continue;
    const stint: RawStint = { team: t.team, label: t.label, from: y.from, to: y.to };
    if (t.loan) stint.loan = true;
    const apps = appsKey ? firstInt(params.get(`${appsKey}${n}`)) : undefined;
    const goals = goalsKey ? firstInt(params.get(`${goalsKey}${n}`)) : undefined;
    if (apps !== undefined) stint.apps = apps;
    if (goals !== undefined) stint.goals = goals;
    out.push(stint);
  }
  return out;
}

export function parseBirthDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const tpl = raw.match(/\{\{\s*birth[ _]date(?:[ _]and[ _]age)?\s*\|([^}]*)\}\}/i);
  if (tpl) {
    const nums = tpl[1].split('|').map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
    if (nums.length >= 3) return `${nums[0]}-${nums[1].padStart(2, '0')}-${nums[2].padStart(2, '0')}`;
    if (nums.length >= 1) return nums[0];
  }
  const year = cleanWikitext(raw).match(/\b(1[89]\d\d|20\d\d)\b/);
  return year ? year[1] : undefined;
}

export interface ParsedInfobox {
  fullName?: string;
  born?: string;
  birthPlace?: string;
  position?: string;
  currentClub?: string;
  clubs: RawStint[];
  intl: RawStint[];
  youth: RawStint[];
  manager: RawStint[];
}

export function parseFootballInfobox(wikitext: string): ParsedInfobox | null {
  const body = findInfobox(wikitext);
  if (!body) return null;
  const p = templateParams(body);
  const text = (key: string) => {
    const v = p.get(key);
    if (!v) return undefined;
    const t = stripLinks(cleanWikitext(v));
    return t || undefined;
  };
  return {
    fullName: text('fullname'),
    born: parseBirthDate(p.get('birthdate')),
    birthPlace: text('birthplace'),
    position: text('position'),
    currentClub: p.get('currentclub') ? parseTeam(p.get('currentclub')!)?.label : undefined,
    clubs: stints(p, 'years', 'clubs', 'caps', 'goals'),
    intl: stints(p, 'nationalyears', 'nationalteam', 'nationalcaps', 'nationalgoals'),
    youth: stints(p, 'youthyears', 'youthclubs'),
    manager: stints(p, 'manageryears', 'managerclubs'),
  };
}
