import { useEffect, useMemo, useState } from 'react';
import { puzzleFor } from '../lib/data.ts';
import { useApp } from '../lib/context.ts';
import { getStanding, onlineEnabled, submitScore, type DailyStanding } from '../lib/firebase.ts';
import { MAX_ROUND_SCORE } from '../lib/scoring.ts';
import { loadDay, loadNickname, recordDaily, saveDay, saveNickname, type DayState, type RoundState } from '../lib/storage.ts';
import { RoundBoard } from './RoundBoard.tsx';
import { PartnerBadge } from './Partner.tsx';

function freshRound(r: { start: string; end: string; mode: RoundState['mode'] }): RoundState {
  return { start: r.start, end: r.end, mode: r.mode, attempts: [], status: 'playing', hints: { career: false, reveal: false }, score: 0, draft: [null] };
}

function prettyDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function DailyGame({ date, archive = false }: { date: string; archive?: boolean }) {
  const { data } = useApp();
  const puzzle = useMemo(() => puzzleFor(data, date), [data, date]);
  const [state, setState] = useState<DayState>(() => {
    const saved = loadDay(date);
    const matches = saved && saved.rounds.length === puzzle.rounds.length && saved.rounds.every((r, i) => r.start === puzzle.rounds[i].start && r.end === puzzle.rounds[i].end);
    return matches ? saved : { date, current: 0, rounds: puzzle.rounds.map(freshRound) };
  });

  useEffect(() => saveDay(state), [state]);

  const done = state.rounds.every((r) => r.status !== 'playing');
  const total = state.rounds.reduce((n, r) => n + r.score, 0);
  const maxTotal = state.rounds.length * MAX_ROUND_SCORE;
  const round = state.rounds[state.current];

  useEffect(() => {
    if (done && !archive) recordDaily(date, total);
  }, [done, archive, date, total]);

  const update = (r: RoundState) => setState((s) => ({ ...s, rounds: s.rounds.map((x, i) => (i === s.current ? r : x)) }));

  return (
    <section className="daily">
      <div className="daily-head">
        <div>
          <p className="eyebrow">{archive ? 'Archive' : 'Daily puzzle'}</p>
          <h1>{prettyDate(date)}</h1>
        </div>
        <div className="score-pill" aria-label="Score">
          {total}
          <small>/{maxTotal}</small>
        </div>
      </div>

      <nav className="round-tabs" aria-label="Rounds">
        {state.rounds.map((r, i) => (
          <button
            type="button"
            key={i}
            className={`round-tab ${i === state.current ? 'current' : ''} ${r.status}`}
            onClick={() => setState((s) => ({ ...s, current: i }))}
          >
            <span>Round {i + 1}</span>
            <small>{r.status === 'playing' ? ['Warm-up', 'Tricky', 'Club only'][i] ?? '' : r.status === 'won' ? `+${r.score}` : '✗'}</small>
          </button>
        ))}
      </nav>

      <RoundBoard key={`${date}-${state.current}`} round={round} optimal={puzzle.rounds[state.current].optimal} onChange={update} />

      {round.status !== 'playing' && !done && (
        <div className="actions">
          <button
            type="button"
            className="btn primary"
            onClick={() => setState((s) => ({ ...s, current: s.rounds.findIndex((r) => r.status === 'playing') }))}
          >
            Next round →
          </button>
        </div>
      )}

      {done && <DaySummary state={state} total={total} maxTotal={maxTotal} archive={archive} onSubmitted={() => setState((s) => ({ ...s, submitted: true }))} />}
    </section>
  );
}

function shareText(state: DayState, total: number, maxTotal: number): string {
  const lines = state.rounds.map((r, i) => {
    const marks = r.attempts.map((a) => (a.valid ? '🟩' : '🟥')).join('');
    const star = r.perfect ? '⭐' : '';
    return `R${i + 1} ${marks}${star} ${r.score}`;
  });
  return `🔗 GreenLinks ${state.date}: ${total}/${maxTotal}\n${lines.join('\n')}\nhttps://www.greenlinks.club`;
}

function DaySummary({ state, total, maxTotal, archive, onSubmitted }: { state: DayState; total: number; maxTotal: number; archive: boolean; onSubmitted: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = shareText(state, total, maxTotal);
  const share = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* fall back to clipboard */
      }
    }
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="summary card">
      <h2>{total >= maxTotal * 0.8 ? 'Superb!' : total >= maxTotal * 0.5 ? 'Nice work!' : 'Done for today'}</h2>
      <p className="summary-score">
        {total}
        <small> / {maxTotal}</small>
      </p>
      <pre className="share-preview">{text}</pre>
      <div className="actions">
        <button type="button" className="btn primary" onClick={share}>
          {copied ? 'Copied!' : 'Share result'}
        </button>
      </div>
      {!archive && onlineEnabled && <Leaderboard state={state} total={total} onSubmitted={onSubmitted} />}
      {!archive && <NextPuzzleCountdown />}
      <PartnerBadge variant="card" />
    </div>
  );
}

function NextPuzzleCountdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((midnight.getTime() - now) / 1000));
  const hms = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return <p className="muted countdown">Next puzzle in {hms}</p>;
}

function Leaderboard({ state, total, onSubmitted }: { state: DayState; total: number; onSubmitted: () => void }) {
  const [name, setName] = useState(loadNickname);
  const [standing, setStanding] = useState<DailyStanding | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = () => getStanding(state.date, total).then(setStanding).catch(() => setErr('Leaderboard is unavailable right now.'));
  useEffect(() => {
    if (state.submitted) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.submitted]);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      saveNickname(name.trim());
      await submitScore(state.date, total, state.rounds.map((r) => r.score), name.trim());
      onSubmitted();
    } catch {
      setErr('Couldn’t submit your score. Try again later.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="leaderboard">
      {!state.submitted ? (
        <div className="lb-submit">
          <input value={name} maxLength={20} placeholder="Your name (optional)" onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn" disabled={busy} onClick={submit}>
            {busy ? 'Submitting…' : 'Join today’s leaderboard'}
          </button>
        </div>
      ) : standing ? (
        <>
          <p className="lb-standing">
            You beat <strong>{standing.beaten}%</strong> of {standing.players} player{standing.players === 1 ? '' : 's'} today.
          </p>
          <ol className="lb-list">
            {standing.top.map((e, i) => (
              <li key={i} className={e.mine ? 'mine' : ''}>
                <span>{e.name}</span>
                <span>{e.score}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="muted">Loading leaderboard…</p>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
