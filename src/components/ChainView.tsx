import { formatSeasonList } from '../core/seasons.ts';
import type { LinkMode } from '../core/types.ts';
import { useApp } from '../lib/context.ts';
import { currentClub } from '../lib/playerMeta.ts';
import { Avatar } from './Avatar.tsx';

/** A chain of players with the team each neighbouring pair shared (or a red break where they didn't). */
export function ChainView({ chain, mode, hideEnds, highlight }: { chain: string[]; mode: LinkMode; hideEnds?: boolean; highlight?: boolean }) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const ids = chain.map((k) => graph.byKey(k)?.id ?? -1);
  if (ids.includes(-1)) return null;
  const check = graph.checkChain(ids, mode);
  return (
    <ol className={`chain ${highlight ? 'highlight' : ''}`}>
      {ids.map((id, i) => {
        const p = graph.players[id];
        const link = check.links[i];
        const isEnd = i === 0 || i === ids.length - 1;
        return (
          <li key={`${id}-${i}`} style={{ ['--i' as string]: i }}>
            {!(hideEnds && isEnd) && (
              <button type="button" className={`chain-player ${isEnd ? 'end' : check.verdicts[i - 1]}`} onClick={() => openPlayer(p.title)}>
                <Avatar title={p.title} name={p.name} size={34} />
                <span className="cp-text">
                  <span className="cp-name">{p.name}</span>
                  <span className="cp-meta">{currentClub(graph, p)}</span>
                </span>
              </button>
            )}
            {link && (
              <div className={`chain-link ${link.ok ? 'ok' : 'broken'}`}>
                <span className="cl-line" />
                {link.ok ? (
                  <span className="cl-badge">
                    <span className="cl-team">{link.shared[0].team.label}</span>
                    <span className="cl-seasons">{formatSeasonList(link.shared[0].seasons)}</span>
                    {link.shared.length > 1 && <span className="cl-more">+{link.shared.length - 1}</span>}
                  </span>
                ) : (
                  <span className="cl-badge broken">Never team-mates</span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** One-line summary of an attempt: player names joined by coloured links. */
export function AttemptLine({ chain, mode }: { chain: string[]; mode: LinkMode }) {
  const { data } = useApp();
  const graph = data.graph;
  const ids = chain.map((k) => graph.byKey(k)?.id ?? -1);
  if (ids.includes(-1)) return null;
  const check = graph.checkChain(ids, mode);
  return (
    <p className="attempt-line">
      {ids.map((id, i) => (
        <span key={i}>
          <span className={i === 0 || i === ids.length - 1 ? 'al-end' : `al-${check.verdicts[i - 1]}`}>{graph.players[id].name}</span>
          {i < ids.length - 1 && <span className={`al-arrow ${check.links[i].ok ? 'ok' : 'bad'}`}>{check.links[i].ok ? ' → ' : ' ✕ '}</span>}
        </span>
      ))}
    </p>
  );
}
