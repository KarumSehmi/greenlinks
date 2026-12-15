import { useApp } from '../lib/context.ts';
import { loadStats } from '../lib/storage.ts';
import { HINT_COST } from '../lib/scoring.ts';
import { CareerTable } from './CareerTable.tsx';
import { Modal } from './Modal.tsx';

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose}>
      <p>
        Link the <strong>start</strong> player to the <strong>end</strong> player through a chain of team-mates. Two players are linked if they
        played for the <strong>same team in the same season</strong>.
      </p>
      <ul className="rules">
        <li>Each day has three rounds. Some rounds allow international team-mates, the last one is clubs only.</li>
        <li>Add as many link players as you need (up to 6), then check your chain.</li>
        <li>
          After a miss, link players turn <span className="key good">green</span> if linked on both sides, <span className="key partial">amber</span> if
          linked on one side and <span className="key bad">grey</span> if neither.
        </li>
        <li>You have three lives per round.</li>
      </ul>
      <h3>Scoring</h3>
      <ul className="rules">
        <li>First-try win: 8 points. Second try: 6. Third try: 4.</li>
        <li>+2 for finding a shortest possible chain.</li>
        <li>
          Hints cost points: careers −{HINT_COST.career}, reveal a link player −{HINT_COST.reveal}.
        </li>
      </ul>
      <p className="muted">Player careers come from Wikipedia. Spells are counted by season, so a January move counts from the following season.</p>
    </Modal>
  );
}

export function StatsModal({ onClose }: { onClose: () => void }) {
  const s = loadStats();
  const scores = Object.values(s.history);
  const buckets = [0, 0, 0, 0, 0, 0];
  for (const v of scores) buckets[Math.min(5, Math.floor(v / 5))]++;
  const max = Math.max(1, ...buckets);
  return (
    <Modal title="Your stats" onClose={onClose}>
      <div className="stat-grid">
        <div>
          <strong>{s.played}</strong>
          <span>Played</span>
        </div>
        <div>
          <strong>{s.played ? (s.totalScore / s.played).toFixed(1) : '–'}</strong>
          <span>Average</span>
        </div>
        <div>
          <strong>{s.best}</strong>
          <span>Best</span>
        </div>
        <div>
          <strong>{s.streak}</strong>
          <span>Streak</span>
        </div>
        <div>
          <strong>{s.maxStreak}</strong>
          <span>Max streak</span>
        </div>
      </div>
      <h3>Score distribution</h3>
      <div className="histogram">
        {buckets.map((n, i) => (
          <div className="bar-row" key={i}>
            <span>{i === 5 ? '25–30' : `${i * 5}–${i * 5 + 4}`}</span>
            <div className="bar" style={{ width: `${(n / max) * 100}%` }}>
              {n}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function PlayerModal({ playerKey, onClose }: { playerKey: string; onClose: () => void }) {
  const { data } = useApp();
  const p = data.graph.byKey(playerKey);
  if (!p) return null;
  return (
    <Modal title={p.name} onClose={onClose}>
      <p className="muted">{[p.position, p.born ? `born ${p.born}` : null].filter(Boolean).join(' · ')}</p>
      <CareerTable playerKey={playerKey} />
      <p>
        <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`} target="_blank" rel="noopener">
          View on Wikipedia ↗
        </a>
      </p>
    </Modal>
  );
}
