import { formatSeasonList } from '../core/seasons.ts';
import type { LinkMode } from '../core/types.ts';
import { useApp } from '../lib/context.ts';

/** Renders a chain of players with the team each pair shared (or a red break where they didn't). */
export function ChainView({ chain, mode, compact, hideEnds }: { chain: string[]; mode: LinkMode; compact?: boolean; hideEnds?: boolean }) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const ids = chain.map((k) => graph.byKey(k)?.id ?? -1);
  if (ids.includes(-1)) return null;
  const check = graph.checkChain(ids, mode);
  return (
    <ol className={`chain-view ${compact ? 'compact' : ''}`}>
      {ids.map((id, i) => {
        const p = graph.players[id];
        const link = check.links[i];
        const verdict = i === 0 || i === ids.length - 1 ? 'end' : check.verdicts[i - 1];
        return (
          <li key={`${id}-${i}`}>
            {!(hideEnds && verdict === 'end') && (
              <button type="button" className={`cv-player ${verdict}`} onClick={() => openPlayer(p.title)}>
                {p.name}
              </button>
            )}
            {link && (
              <div className={`cv-link ${link.ok ? 'ok' : 'broken'}`}>
                {link.ok ? (
                  <>
                    <span className="cv-team">{link.shared[0].team.label}</span>
                    <span className="cv-seasons">{formatSeasonList(link.shared[0].seasons)}</span>
                    {link.shared.length > 1 && <span className="cv-more">+{link.shared.length - 1} more</span>}
                  </>
                ) : (
                  <span>No shared {mode === 'club' ? 'club' : 'team'} in the same season</span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
