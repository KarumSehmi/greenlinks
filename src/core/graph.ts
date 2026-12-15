import { TEAM_INTL, type CompactDataset, type LinkMode } from './types.ts';
import { normalizeName } from './normalize.ts';

export interface Stint {
  team: number;
  first: number;
  last: number;
}

export interface Player {
  id: number;
  name: string;
  title: string;
  position: string;
  born: number;
  rank: number;
  stints: Stint[];
  /** Normalised name used for search. */
  norm: string;
}

export interface Team {
  id: number;
  label: string;
  intl: boolean;
}

export interface SharedTeam {
  team: Team;
  seasons: number[];
}

export interface LinkCheck {
  from: number;
  to: number;
  shared: SharedTeam[];
  ok: boolean;
}

export interface ChainCheck {
  valid: boolean;
  links: LinkCheck[];
  /** Per intermediate player: 'good' links on both sides, 'partial' one side, 'bad' neither. */
  verdicts: ('good' | 'partial' | 'bad')[];
}

const SEASON_BASE = 1850;
const SEASON_SPAN = 300;

/** In-memory player graph built from the compact dataset. Players are linked when they were at the same team in the same season. */
export class PlayerGraph {
  readonly players: Player[];
  readonly teams: Team[];
  readonly currentSeason: number;
  readonly generatedAt: string;
  private readonly byTitle = new Map<string, number>();
  private readonly buckets = new Map<number, number[]>();

  constructor(data: CompactDataset) {
    this.currentSeason = data.currentSeason;
    this.generatedAt = data.generatedAt;
    this.teams = data.teams.map(([label, kind], id) => ({ id, label, intl: kind === TEAM_INTL }));
    this.players = data.players.map(([name, title, position, born, rank, flat], id) => {
      const stints: Stint[] = [];
      for (let i = 0; i + 2 < flat.length; i += 3) stints.push({ team: flat[i], first: flat[i + 1], last: flat[i + 2] });
      return { id, name, title, position, born, rank, stints, norm: normalizeName(name) };
    });
    for (const p of this.players) {
      this.byTitle.set(p.title, p.id);
      for (const s of p.stints) {
        for (let season = s.first; season <= s.last; season++) {
          const key = this.key(s.team, season);
          const list = this.buckets.get(key);
          if (list) {
            if (list[list.length - 1] !== p.id) list.push(p.id);
          } else this.buckets.set(key, [p.id]);
        }
      }
    }
  }

  private key(team: number, season: number): number {
    return team * SEASON_SPAN + (season - SEASON_BASE);
  }

  get size(): number {
    return this.players.length;
  }

  byKey(title: string): Player | undefined {
    const id = this.byTitle.get(title);
    return id === undefined ? undefined : this.players[id];
  }

  /** Teams (and the seasons) that two players shared. */
  sharedTeams(a: number, b: number, mode: LinkMode): SharedTeam[] {
    const pa = this.players[a];
    const pb = this.players[b];
    const result = new Map<number, Set<number>>();
    for (const sa of pa.stints) {
      if (mode === 'club' && this.teams[sa.team].intl) continue;
      for (const sb of pb.stints) {
        if (sb.team !== sa.team) continue;
        const lo = Math.max(sa.first, sb.first);
        const hi = Math.min(sa.last, sb.last);
        for (let s = lo; s <= hi; s++) {
          let set = result.get(sa.team);
          if (!set) result.set(sa.team, (set = new Set()));
          set.add(s);
        }
      }
    }
    return [...result.entries()]
      .map(([team, seasons]) => ({ team: this.teams[team], seasons: [...seasons].sort((x, y) => x - y) }))
      .sort((x, y) => Number(x.team.intl) - Number(y.team.intl) || x.seasons[0] - y.seasons[0]);
  }

  areLinked(a: number, b: number, mode: LinkMode): boolean {
    return a !== b && this.sharedTeams(a, b, mode).length > 0;
  }

  /** All team-mates of a player under a link mode. */
  neighbors(id: number, mode: LinkMode): Set<number> {
    const out = new Set<number>();
    for (const s of this.players[id].stints) {
      if (mode === 'club' && this.teams[s.team].intl) continue;
      for (let season = s.first; season <= s.last; season++) {
        const list = this.buckets.get(this.key(s.team, season));
        if (list) for (const n of list) out.add(n);
      }
    }
    out.delete(id);
    return out;
  }

  /**
   * Shortest chain between two players (bidirectional BFS). Returns the full chain including
   * both ends, or null if they are not connected within maxLinks links.
   */
  shortestPath(start: number, end: number, mode: LinkMode, maxLinks = 8): number[] | null {
    if (start === end) return [start];
    const parentA = new Map<number, number>([[start, -1]]);
    const parentB = new Map<number, number>([[end, -1]]);
    let frontierA = [start];
    let frontierB = [end];
    let depth = 0;
    while (frontierA.length && frontierB.length && depth < maxLinks) {
      depth++;
      const expandA = frontierA.length <= frontierB.length;
      const frontier = expandA ? frontierA : frontierB;
      const mine = expandA ? parentA : parentB;
      const other = expandA ? parentB : parentA;
      const next: number[] = [];
      let meet = -1;
      for (const node of frontier) {
        for (const n of this.neighbors(node, mode)) {
          if (mine.has(n)) continue;
          mine.set(n, node);
          if (other.has(n)) {
            meet = n;
            break;
          }
          next.push(n);
        }
        if (meet !== -1) break;
      }
      if (meet !== -1) {
        const left: number[] = [];
        for (let n = meet; n !== -1; n = parentA.get(n)!) left.unshift(n);
        for (let n = parentB.get(meet)!; n !== -1; n = parentB.get(n)!) left.push(n);
        return left;
      }
      if (expandA) frontierA = next;
      else frontierB = next;
    }
    return null;
  }

  /** Check a full chain [start, ...intermediates, end]. */
  checkChain(chain: number[], mode: LinkMode): ChainCheck {
    const links: LinkCheck[] = [];
    for (let i = 0; i + 1 < chain.length; i++) {
      const shared = chain[i] === chain[i + 1] ? [] : this.sharedTeams(chain[i], chain[i + 1], mode);
      links.push({ from: chain[i], to: chain[i + 1], shared, ok: shared.length > 0 });
    }
    const verdicts = chain.slice(1, -1).map((_, i) => {
      const left = links[i].ok;
      const right = links[i + 1].ok;
      return left && right ? 'good' : left || right ? 'partial' : 'bad';
    });
    const unique = new Set(chain).size === chain.length;
    return { valid: unique && links.every((l) => l.ok), links, verdicts };
  }

  /** Career summary grouped into consecutive spells, for hints and player cards. */
  career(id: number): { team: Team; first: number; last: number }[] {
    return [...this.players[id].stints]
      .sort((a, b) => a.first - b.first || a.last - b.last)
      .map((s) => ({ team: this.teams[s.team], first: s.first, last: s.last }));
  }
}
