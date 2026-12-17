import { useApp } from '../lib/context.ts';
import { loadStats } from '../lib/storage.ts';
import { HINT_COST } from '../lib/scoring.ts';
import { country, currentClub } from '../lib/playerMeta.ts';
import { Avatar } from './Avatar.tsx';
import { CareerTable } from './CareerTable.tsx';
import { IconExternal } from './Icons.tsx';
import { Modal } from './Modal.tsx';

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose}>
      <p className="lead">
        Connect two footballers through a chain of <strong>team-mates</strong>. Two players are linked if they played for the{' '}
        <strong>same team in the same season</strong>.
      </p>
      <div className="example">
        <span className="ex-player end">Kevin De Bruyne</span>
        <span className="ex-link">Chelsea · 2012/13</span>
        <span className="ex-player good">Nathan Aké</span>
        <span className="ex-link">Chelsea · 2014/15</span>
        <span className="ex-player end">Mohamed Salah</span>
      </div>
      <ol className="steps">
        <li>
          <strong>Three rounds a day.</strong> Round 1 and 2 allow club or national team-mates. Round 3 is clubs only.
        </li>
        <li>
          <strong>Build your chain.</strong> Add as many link players as you need, then check it.
        </li>
        <li>
          <strong>Three lives per round.</strong> After a miss, links turn <span className="lg good">green</span> if they connect on both sides,{' '}
          <span className="lg partial">amber</span> if one side, <span className="lg bad">grey</span> if neither.
        </li>
      </ol>
      <div className="scoring">
        <div>
          <strong>8</strong>
          <span>First try</span>
        </div>
        <div>
          <strong>6</strong>
          <span>Second try</span>
        </div>
        <div>
          <strong>4</strong>
          <span>Third try</span>
        </div>
        <div className="gold">
          <strong>+2</strong>
          <span>Shortest chain</span>
        </div>
      </div>
      <p className="muted small">
        Hints cost points: careers −{HINT_COST.career}, a clue to the first link −{HINT_COST.reveal}. Careers come from Wikipedia and are counted by season, so a
        January signing counts from the following season.
      </p>
    </Modal>
  );
}

export function StatsModal({ onClose }: { onClose: () => void }) {
  const s = loadStats();
  const scores = Object.values(s.history);
  const buckets = [0, 0, 0, 0, 0, 0];
  for (const v of scores) buckets[Math.min(5, Math.floor(v / 5))]++;
  const max = Math.max(1, ...buckets);
  const tiles = [
    [s.played, 'Played'],
    [s.played ? (s.totalScore / s.played).toFixed(1) : '–', 'Average'],
    [s.best, 'Best'],
    [s.streak, 'Streak'],
    [s.maxStreak, 'Best streak'],
  ] as const;
  return (
    <Modal title="Your stats" onClose={onClose}>
      <div className="tiles">
        {tiles.map(([v, l]) => (
          <div key={l}>
            <strong>{v}</strong>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <p className="section-label">Score distribution</p>
      <div className="histogram">
        {buckets.map((n, i) => (
          <div className="hist-row" key={i}>
            <span>{i === 5 ? '25–30' : `${i * 5}–${i * 5 + 4}`}</span>
            <div className="hist-track">
              <div className="hist-bar" style={{ width: `${Math.max(4, (n / max) * 100)}%` }}>
                {n}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function PlayerModal({ playerKey, onClose }: { playerKey: string; onClose: () => void }) {
  const { data } = useApp();
  const graph = data.graph;
  const p = graph.byKey(playerKey);
  if (!p) return null;
  const title = (
    <span className="pm-title">
      <Avatar title={p.title} name={p.name} size={52} ring="ring" />
      <span>
        <span className="pm-name">{p.name}</span>
        <span className="pm-meta">{[p.position, country(graph, p), p.born ? `b. ${p.born}` : null].filter(Boolean).join(' · ')}</span>
      </span>
    </span>
  );
  return (
    <Modal title={title} onClose={onClose}>
      <p className="section-label">Career · now at {currentClub(graph, p)}</p>
      <CareerTable playerKey={playerKey} />
      <a className="wiki-link" href={`https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`} target="_blank" rel="noopener">
        Read more on Wikipedia <IconExternal size={14} />
      </a>
    </Modal>
  );
}
