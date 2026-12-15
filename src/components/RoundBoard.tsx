import { useState } from 'react';
import { useApp } from '../lib/context.ts';
import { HINT_COST, MAX_INTERMEDIATES, MAX_LIVES, roundScore } from '../lib/scoring.ts';
import type { RoundState } from '../lib/storage.ts';
import { ChainView } from './ChainView.tsx';
import { CareerTable } from './CareerTable.tsx';
import { PlayerInput, lastClub } from './PlayerInput.tsx';

interface Props {
  round: RoundState;
  optimal: string[];
  onChange: (next: RoundState) => void;
}

function sameList(a: (string | null)[], b: string[]): boolean {
  const x = a.filter(Boolean);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

export function RoundBoard({ round, optimal, onChange }: Props) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const [error, setError] = useState<string | null>(null);
  const start = graph.byKey(round.start)!;
  const end = graph.byKey(round.end)!;
  const failed = round.attempts.filter((a) => !a.valid).length;
  const lives = MAX_LIVES - failed;
  const finished = round.status !== 'playing';
  const draft = round.draft.length ? round.draft : [null];
  const hintCost = (round.hints.career ? HINT_COST.career : 0) + (round.hints.reveal ? HINT_COST.reveal : 0);

  // Show green/yellow/grey feedback on the slots while they still match the last failed attempt.
  const last = round.attempts[round.attempts.length - 1];
  const lastMids = last ? last.chain.slice(1, -1) : [];
  const showVerdicts = last && !last.valid && sameList(draft, lastMids);
  const verdicts = showVerdicts
    ? graph.checkChain(last.chain.map((k) => graph.byKey(k)!.id), round.mode).verdicts
    : [];
  let filledIndex = -1;

  const setDraft = (next: (string | null)[]) => {
    setError(null);
    onChange({ ...round, draft: next });
  };

  const submit = () => {
    const mids = draft.filter((k): k is string => Boolean(k));
    if (!mids.length) return setError('Add at least one player to link them.');
    if (mids.includes(round.start) || mids.includes(round.end)) return setError('The start and end players can’t be in the middle of the chain.');
    if (new Set(mids).size !== mids.length) return setError('Each player can only appear once.');
    if (round.attempts.some((a) => sameList(mids, a.chain.slice(1, -1)))) return setError('You’ve already tried that chain.');
    const chain = [round.start, ...mids, round.end];
    const check = graph.checkChain(chain.map((k) => graph.byKey(k)!.id), round.mode);
    const attempts = [...round.attempts, { chain, valid: check.valid }];
    const failedNow = attempts.filter((a) => !a.valid).length;
    let next: RoundState = { ...round, attempts, draft: mids };
    if (check.valid) {
      next = {
        ...next,
        status: 'won',
        perfect: chain.length <= optimal.length,
        score: roundScore({ won: true, failedAttempts: failedNow, optimal: chain.length <= optimal.length, hintCost }),
      };
    } else if (failedNow >= MAX_LIVES) {
      next = { ...next, status: 'lost', score: 0 };
    }
    onChange(next);
  };

  const won = round.status === 'won';
  const winning = won ? round.attempts[round.attempts.length - 1].chain : null;

  return (
    <div className="round">
      <div className="round-meta">
        <span className={`mode-badge ${round.mode}`}>{round.mode === 'club' ? 'Club team-mates only' : 'Club or international team-mates'}</span>
        <span className="lives" aria-label={`${lives} lives left`}>
          {Array.from({ length: MAX_LIVES }, (_, i) => (
            <span key={i} className={i < lives ? 'life' : 'life lost'}>
              ●
            </span>
          ))}
        </span>
      </div>

      <div className="board">
        <button type="button" className="endpoint" onClick={() => openPlayer(start.title)}>
          <span className="endpoint-label">Start</span>
          <span className="endpoint-name">{start.name}</span>
          <span className="endpoint-meta">{[start.position, lastClub(start, graph.teams)].filter(Boolean).join(' · ')}</span>
        </button>

        {!finished && (
          <div className="slots">
            {draft.map((key, i) => {
              if (key) filledIndex++;
              const status = key && showVerdicts ? verdicts[filledIndex] : null;
              return (
                <div className="slot" key={i}>
                  <span className="slot-arrow" aria-hidden>
                    ↓
                  </span>
                  <div className="slot-row">
                    <PlayerInput
                      value={key}
                      status={status}
                      autoFocus={i === draft.length - 1 && !key && round.attempts.length + i > 0}
                      placeholder={`Link player ${i + 1}`}
                      onChange={(k) => setDraft(draft.map((v, j) => (j === i ? k : v)))}
                    />
                    {draft.length > 1 && (
                      <div className="slot-tools">
                        <button type="button" className="icon-btn" disabled={i === 0} aria-label="Move up" onClick={() => {
                          const n = [...draft];
                          [n[i - 1], n[i]] = [n[i], n[i - 1]];
                          setDraft(n);
                        }}>↑</button>
                        <button type="button" className="icon-btn" disabled={i === draft.length - 1} aria-label="Move down" onClick={() => {
                          const n = [...draft];
                          [n[i + 1], n[i]] = [n[i], n[i + 1]];
                          setDraft(n);
                        }}>↓</button>
                        <button type="button" className="icon-btn" aria-label="Remove slot" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {draft.length < MAX_INTERMEDIATES && (
              <button type="button" className="add-slot" onClick={() => setDraft([...draft, null])}>
                + Add another player
              </button>
            )}
            <span className="slot-arrow" aria-hidden>
              ↓
            </span>
          </div>
        )}

        {finished && winning && (
          <div className="slots solved">
            <ChainView chain={winning} mode={round.mode} hideEnds />
          </div>
        )}
        {finished && !winning && <div className="slots lost-gap">⋯</div>}

        <button type="button" className="endpoint" onClick={() => openPlayer(end.title)}>
          <span className="endpoint-label">End</span>
          <span className="endpoint-name">{end.name}</span>
          <span className="endpoint-meta">{[end.position, lastClub(end, graph.teams)].filter(Boolean).join(' · ')}</span>
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {!finished && (
        <div className="actions">
          <button type="button" className="btn primary" onClick={submit}>
            Check chain
          </button>
        </div>
      )}

      {showVerdicts && (
        <p className="feedback-key">
          <span className="key good">Linked both sides</span>
          <span className="key partial">Linked one side</span>
          <span className="key bad">Not linked</span>
        </p>
      )}

      {!finished && (
        <div className="hints">
          {!round.hints.career ? (
            <button type="button" className="btn ghost" onClick={() => onChange({ ...round, hints: { ...round.hints, career: true } })}>
              Show both careers (−{HINT_COST.career})
            </button>
          ) : null}
          {!round.hints.reveal ? (
            <button type="button" className="btn ghost" onClick={() => onChange({ ...round, hints: { ...round.hints, reveal: true } })}>
              Reveal a link player (−{HINT_COST.reveal})
            </button>
          ) : (
            <p className="hint-reveal">
              One shortest chain goes through <strong>{graph.byKey(optimal[1])?.name}</strong>.
            </p>
          )}
        </div>
      )}
      {!finished && round.hints.career && (
        <div className="career-hints">
          <div>
            <h4>{start.name}</h4>
            <CareerTable playerKey={start.title} showIntl={round.mode === 'both'} />
          </div>
          <div>
            <h4>{end.name}</h4>
            <CareerTable playerKey={end.title} showIntl={round.mode === 'both'} />
          </div>
        </div>
      )}

      {round.attempts.some((a) => !a.valid) && (
        <details className="attempts" open={!finished}>
          <summary>Your attempts ({round.attempts.length})</summary>
          {round.attempts.map((a, i) => (
            <div className="attempt" key={i}>
              <span className={`attempt-tag ${a.valid ? 'ok' : 'bad'}`}>{a.valid ? '✓' : '✗'} Attempt {i + 1}</span>
              <ChainView chain={a.chain} mode={round.mode} compact />
            </div>
          ))}
        </details>
      )}

      {finished && (
        <div className={`round-result ${won ? 'won' : 'lost'}`}>
          <h3>
            {won
              ? winning!.length <= optimal.length
                ? 'Perfect link! Shortest possible chain.'
                : `Linked in ${winning!.length - 2} players.`
              : 'Out of lives.'}
          </h3>
          <p className="round-points">+{round.score} points</p>
          {(!won || winning!.length > optimal.length) && (
            <>
              <p className="muted">A shortest chain ({optimal.length - 2} player{optimal.length === 3 ? '' : 's'}):</p>
              <ChainView chain={optimal} mode={round.mode} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
