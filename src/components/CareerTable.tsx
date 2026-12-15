import { formatSeason } from '../core/seasons.ts';
import { useApp } from '../lib/context.ts';

export function CareerTable({ playerKey, showIntl = true, highlight }: { playerKey: string; showIntl?: boolean; highlight?: Set<string> }) {
  const { data } = useApp();
  const graph = data.graph;
  const p = graph.byKey(playerKey);
  if (!p) return null;
  const career = graph.career(p.id).filter((c) => showIntl || !c.team.intl);
  const clubs = career.filter((c) => !c.team.intl);
  const intl = career.filter((c) => c.team.intl);
  const range = (first: number, last: number) => (first === last ? formatSeason(first) : `${formatSeason(first)} – ${formatSeason(last)}`);
  const row = (c: (typeof career)[number], i: number) => (
    <li key={i} className={highlight?.has(c.team.label) ? 'hl' : ''}>
      <span className="ct-years">{range(c.first, c.last)}</span>
      <span className="ct-team">{c.team.label}</span>
    </li>
  );
  return (
    <div className="career">
      <ul className="timeline">{clubs.map(row)}</ul>
      {intl.length > 0 && (
        <>
          <p className="career-label">International</p>
          <ul className="timeline intl">{intl.map(row)}</ul>
        </>
      )}
    </div>
  );
}
