import { useEffect, useMemo, useState } from 'react';
import { puzzleFor } from '../lib/data.ts';
import { useApp } from '../lib/context.ts';
import { getStanding, onlineEnabled, submitScore, type DailyStanding } from '../lib/firebase.ts';
import { MAX_ROUND_SCORE } from '../lib/scoring.ts';
import { loadDay, loadNickname, loadStats, recordDaily, saveDay, saveNickname, type DayState, type RoundState } from '../lib/storage.ts';
import { IconCheck, IconFlame, IconShare, IconStar, IconX } from './Icons.tsx';
import { PartnerCard } from './Partner.tsx';
import { RoundBoard } from './RoundBoard.tsx';
import { ScoreRing } from './ScoreRing.tsx';

const ROUND_NAMES = ['Warm-up', 'Tricky', 'Club only'];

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
    const matches =
      saved && saved.rounds.length === puzzle.rounds.length && saved.rounds.every((r, i) => r.start === puzzle.rounds[i].start && r.end === puzzle.rounds[i].end);
    return matches ? saved : { date, current: 0, rounds: puzzle.rounds.map(freshRound) };
  });
  const [streak, setStreak] = useState(() => loadStats().streak);

  useEffect(() => saveDay(state), [state]);

  const done = state.rounds.every((r) => r.status !== 'playing');
  const total = state.rounds.reduce((n, r) => n + r.score, 0);
  const maxTotal = state.rounds.length * MAX_ROUND_SCORE;
  const round = state.rounds[state.current];
  const [showSummary, setShowSummary] = useState(done);

  useEffect(() => {
    if (done && !archive) setStreak(recordDaily(date, total).streak);
  }, [done, archive, date, total]);

  const update = (r: RoundState) => setState((s) => ({ ...s, rounds: s.rounds.map((x, i) => (i === s.current ? r : x)) }));
  const nextIndex = state.rounds.findIndex((r) => r.status === 'playing');

  return (
    <section className="daily">
      <div className="hero">
        <div>
          <p className="eyebrow">{archive ? 'From the archive' : 'Today’s puzzle'}</p>
          <h1>{prettyDate(date)}</h1>
        </div>
        <div className="hero-side">
          {!archive && streak > 0 && (
            <span className="streak" title="Daily streak">
              <IconFlame size={15} /> {streak}
            </span>
          )}
          <span className="hero-score">
            {total}
            <small>/{maxTotal}</small>
          </span>
        </div>
      </div>

      <nav className="stepper" aria-label="Rounds">
        {state.rounds.map((r, i) => (
          <button
            type="button"
            key={i}
            className={`step ${i === state.current && !showSummary ? 'current' : ''} ${r.status}`}
            onClick={() => {
              setShowSummary(false);
              setState((s) => ({ ...s, current: i }));
            }}
          >
            <span className="step-dot">{r.status === 'won' ? r.perfect ? <IconStar size={13} /> : <IconCheck size={13} /> : r.status === 'lost' ? <IconX size={13} /> : i + 1}</span>
            <span className="step-text">
              <span>Round {i + 1}</span>
              <small>{r.status === 'playing' ? ROUND_NAMES[i] : `+${r.score} pts`}</small>
            </span>
          </button>
        ))}
        {done && (
          <button type="button" className={`step summary-step ${showSummary ? 'current' : ''}`} onClick={() => setShowSummary(true)}>
            <span className="step-dot">
              <IconStar size={13} />
            </span>
            <span className="step-text">
              <span>Result</span>
              <small>{total} pts</small>
            </span>
          </button>
        )}
      </nav>

      {showSummary && done ? (
        <DaySummary state={state} total={total} maxTotal={maxTotal} archive={archive} onSubmitted={() => setState((s) => ({ ...s, submitted: true }))} />
      ) : (
        <>
          <RoundBoard key={`${date}-${state.current}`} round={round} optimal={puzzle.rounds[state.current].optimal} onChange={update} />
          {round.status !== 'playing' && (
            <div className="next-row">
              {done ? (
                <button type="button" className="btn primary big" onClick={() => (setShowSummary(true), scrollTo({ top: 0, behavior: 'smooth' }))}>
                  See your result
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary big"
                  onClick={() => {
                    setState((s) => ({ ...s, current: nextIndex }));
                    scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Next round →
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function shareText(state: DayState, total: number, maxTotal: number): string {
  const lines = state.rounds.map((r, i) => {
    const marks = r.attempts.map((a) => (a.valid ? '🟩' : '🟥')).join('') || '⬛';
    return `R${i + 1} ${marks}${r.perfect ? '⭐' : ''}`;
  });
  return `GreenLinks ${state.date}\n${total}/${maxTotal} 🔗\n${lines.join('\n')}\nhttps://${location.host}`;
}

function verdict(total: number, max: number): string {
  const r = total / max;
  if (r >= 0.95) return 'World class.';
  if (r >= 0.8) return 'Ballon d’Or form.';
  if (r >= 0.6) return 'Solid shift.';
  if (r >= 0.3) return 'Scrappy, but points on the board.';
  return 'Tough day at the office.';
}

function DaySummary({ state, total, maxTotal, archive, onSubmitted }: { state: DayState; total: number; maxTotal: number; archive: boolean; onSubmitted: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = shareText(state, total, maxTotal);
  const share = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return; // they closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers or blocked clipboard: fall back to a hidden textarea.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="summary">
      <div className="ticket">
        <p className="eyebrow">{archive ? 'Archive result' : 'Today’s result'}</p>
        <ScoreRing score={total} max={maxTotal} />
        <h2>{verdict(total, maxTotal)}</h2>
        <ul className="ticket-rounds">
          {state.rounds.map((r, i) => (
            <li key={i}>
              <span className="tr-name">Round {i + 1}</span>
              <span className="tr-marks">
                {r.attempts.map((a, j) => (
                  <span key={j} className={`mark ${a.valid ? 'ok' : 'bad'}`} />
                ))}
                {r.perfect && <IconStar size={14} className="tr-star" />}
              </span>
              <span className="tr-pts">{r.score}</span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn primary big" onClick={share}>
          <IconShare size={18} /> {copied ? 'Copied to clipboard' : 'Share result'}
        </button>
        {!archive && <NextPuzzleCountdown />}
      </div>
      {!archive && onlineEnabled && <Leaderboard state={state} total={total} onSubmitted={onSubmitted} />}
      <PartnerCard />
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
  return (
    <p className="countdown">
      Next puzzle in <strong>{hms}</strong>
    </p>
  );
}

function Leaderboard({ state, total, onSubmitted }: { state: DayState; total: number; onSubmitted: () => void }) {
  const [name, setName] = useState(loadNickname);
  const [standing, setStanding] = useState<DailyStanding | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (state.submitted) getStanding(state.date, total).then(setStanding).catch(() => setErr('Leaderboard is unavailable right now.'));
  }, [state.submitted, state.date, total]);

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
    <div className="board-card">
      <h3>Today’s leaderboard</h3>
      {!state.submitted ? (
        <div className="lb-submit">
          <input value={name} maxLength={20} placeholder="Your name" aria-label="Name for the leaderboard" onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn" disabled={busy} onClick={submit}>
            {busy ? 'Posting…' : 'Post score'}
          </button>
        </div>
      ) : standing ? (
        <>
          <p className="lb-standing">
            You beat <strong>{standing.beaten}%</strong> of {standing.players.toLocaleString()} player{standing.players === 1 ? '' : 's'} today.
          </p>
          <ol className="lb-list">
            {standing.top.map((e, i) => (
              <li key={i} className={e.mine ? 'mine' : ''}>
                <span className="lb-rank">{i + 1}</span>
                <span className="lb-name">{e.name}</span>
                <span className="lb-score">{e.score}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="muted">Loading…</p>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
