import type { Player, PlayerGraph } from '../core/graph.ts';

const YOUTH = /\bU-?\d{2}\b|under-?\d|olympic|youth|amateur|\bB\b|reserves|\bA'?$/i;

export function currentClub(graph: PlayerGraph, p: Player): string | undefined {
  const clubs = p.stints.filter((s) => !graph.teams[s.team].intl).sort((a, b) => b.last - a.last || b.first - a.first);
  return clubs[0] ? graph.teams[clubs[0].team].label : undefined;
}

export function country(graph: PlayerGraph, p: Player): string | undefined {
  const senior = p.stints
    .filter((s) => graph.teams[s.team].intl && !YOUTH.test(graph.teams[s.team].label))
    .sort((a, b) => b.last - b.first - (a.last - a.first));
  return senior[0] ? graph.teams[senior[0].team].label : undefined;
}

export function isActive(graph: PlayerGraph, p: Player): boolean {
  return p.stints.some((s) => s.last >= graph.currentSeason);
}

export function shortPosition(position: string): string {
  const first = position.split(/[,/;]| and /)[0]?.trim() ?? '';
  return first.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
