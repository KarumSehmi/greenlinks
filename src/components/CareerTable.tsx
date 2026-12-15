import { formatSeason } from '../core/seasons.ts';
import { useApp } from '../lib/context.ts';

export function CareerTable({ playerKey, showIntl = true }: { playerKey: string; showIntl?: boolean }) {
  const { data } = useApp();
  const graph = data.graph;
  const p = graph.byKey(playerKey);
  if (!p) return null;
  const career = graph.career(p.id).filter((c) => showIntl || !c.team.intl);
  const clubs = career.filter((c) => !c.team.intl);
  const intl = career.filter((c) => c.team.intl);
  const range = (first: number, last: number) => (first === last ? formatSeason(first) : `${formatSeason(first)} – ${formatSeason(last)}`);
  return (
    <div className="career">
      <table>
        <tbody>
          {clubs.map((c, i) => (
            <tr key={`c${i}`}>
              <td className="career-years">{range(c.first, c.last)}</td>
              <td>{c.team.label}</td>
            </tr>
          ))}
          {intl.length > 0 && (
            <tr className="career-divider">
              <td colSpan={2}>International</td>
            </tr>
          )}
          {intl.map((c, i) => (
            <tr key={`i${i}`}>
              <td className="career-years">{range(c.first, c.last)}</td>
              <td>{c.team.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
