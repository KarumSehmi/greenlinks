import { useMemo, useState } from 'react';
import { bestShortestChain } from '../core/puzzles.ts';
import type { LinkMode } from '../core/types.ts';
import { archiveDates, todayKey } from '../lib/data.ts';
import { useApp } from '../lib/context.ts';
import type { RoundState } from '../lib/storage.ts';
import { DailyGame } from './DailyGame.tsx';
import { PlayerInput } from './PlayerInput.tsx';
import { RoundBoard } from './RoundBoard.tsx';
import { IconShuffle } from './Icons.tsx';
import { PartnerCard } from './Partner.tsx';

type Game = { round: RoundState; optimal: string[] };

export function FreePlay() {
  const { data } = useApp();
  const graph = data.graph;
  const [tab, setTab] = useState<'custom' | 'archive'>('custom');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [mode, setMode] = useState<LinkMode>('both');
  const [poolSize, setPoolSize] = useState(300);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [archiveDate, setArchiveDate] = useState<string | null>(null);
  const dates = useMemo(() => archiveDates(data, todayKey()), [data]);

  const begin = (a: string, b: string, m: LinkMode) => {
    const pa = graph.byKey(a)!;
    const pb = graph.byKey(b)!;
    if (pa.id === pb.id) return setError('Pick two different players.');
    if (graph.areLinked(pa.id, pb.id, m)) return setError(`${pa.name} and ${pb.name} were already team-mates. Pick a harder pair!`);
    const path = graph.shortestPath(pa.id, pb.id, m, 7);
    if (!path) return setError(`No chain found between ${pa.name} and ${pb.name}${m === 'club' ? ' using clubs only' : ''}.`);
    const chain = bestShortestChain(graph, pa.id, pb.id, m, path.length - 1) ?? path;
    setError(null);
    setGame({
      optimal: chain.map((id) => graph.players[id].title),
      round: { start: a, end: b, mode: m, attempts: [], status: 'playing', hints: { career: false, reveal: false }, score: 0, draft: [null] },
    });
  };

  const random = () => {
    for (let i = 0; i < 200; i++) {
      const a = graph.players[Math.floor(Math.random() * Math.min(poolSize, graph.size))];
      const b = graph.players[Math.floor(Math.random() * Math.min(poolSize, graph.size))];
      if (a.id !== b.id && !graph.areLinked(a.id, b.id, mode)) {
        setStart(a.title);
        setEnd(b.title);
        return begin(a.title, b.title, mode);
      }
    }
  };

  if (archiveDate) {
    return (
      <>
        <button type="button" className="btn ghost back" onClick={() => setArchiveDate(null)}>
          ← Back to archive
        </button>
        <DailyGame key={archiveDate} date={archiveDate} archive />
      </>
    );
  }

  if (game) {
    return (
      <section>
        <div className="hero">
          <div>
            <p className="eyebrow">Free play</p>
            <h1>Custom link</h1>
          </div>
        </div>
        <RoundBoard round={game.round} optimal={game.optimal} onChange={(round) => setGame({ ...game, round })} />
        <div className="next-row">
          <button type="button" className="btn ghost" onClick={() => setGame(null)}>
            ← Choose players
          </button>
          <button type="button" className={`btn ${game.round.status !== 'playing' ? 'primary' : ''}`} onClick={random}>
            <IconShuffle size={16} /> Random pair
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="freeplay">
      <div className="hero">
        <div>
          <p className="eyebrow">Unlimited</p>
          <h1>Free play</h1>
          <p className="hero-sub">Link any two players you like, or let us pick a pair.</p>
        </div>
      </div>
      <div className="seg">
        <button type="button" className={tab === 'custom' ? 'on' : ''} onClick={() => setTab('custom')}>
          Pick players
        </button>
        <button type="button" className={tab === 'archive' ? 'on' : ''} onClick={() => setTab('archive')}>
          Past puzzles
        </button>
      </div>

      {tab === 'custom' ? (
        <div className="panel setup">
          <label htmlFor="fp-start">Start player</label>
          <PlayerInput id="fp-start" label="Start player" value={start} onChange={setStart} placeholder="e.g. Bukayo Saka" />
          <label htmlFor="fp-end">End player</label>
          <PlayerInput id="fp-end" label="End player" value={end} onChange={setEnd} placeholder="e.g. Andrea Pirlo" />
          <span className="label" id="fp-mode">Links allowed</span>
          <div className="seg small" role="group" aria-labelledby="fp-mode">
            <button type="button" className={mode === 'both' ? 'on' : ''} aria-pressed={mode === 'both'} onClick={() => setMode('both')}>
              Club + international
            </button>
            <button type="button" className={mode === 'club' ? 'on' : ''} aria-pressed={mode === 'club'} onClick={() => setMode('club')}>
              Clubs only
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button type="button" className="btn primary" disabled={!start || !end} onClick={() => start && end && begin(start, end, mode)}>
              Play this pair
            </button>
          </div>
          <div className="random-row">
            <span className="muted">Random pair from the</span>
            <select value={poolSize} onChange={(e) => setPoolSize(Number(e.target.value))}>
              <option value={150}>150 most famous</option>
              <option value={300}>300 most famous</option>
              <option value={1000}>1,000 most famous</option>
              <option value={5000}>5,000 most famous</option>
              <option value={100000}>all players</option>
            </select>
            <button type="button" className="btn" onClick={random}>
              <IconShuffle size={16} /> Random pair
            </button>
          </div>
        </div>
      ) : (
        <div className="panel archive">
          {dates.length === 0 ? (
            <p className="muted">No past puzzles yet. Come back tomorrow!</p>
          ) : (
            <ul className="archive-list">
              {dates.map((d) => (
                <li key={d}>
                  <button type="button" onClick={() => setArchiveDate(d)}>
                    {new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <PartnerCard />
    </section>
  );
}
