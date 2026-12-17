import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/context.ts';
import { formatSeasonList } from '../core/seasons.ts';
import { shortPosition } from '../lib/playerMeta.ts';
import { buzz, confetti } from '../lib/confetti.ts';
import { HINT_COST, MAX_INTERMEDIATES, MAX_LIVES, roundScore } from '../lib/scoring.ts';
import type { RoundState } from '../lib/storage.ts';
import { AttemptLine, ChainView } from './ChainView.tsx';
import { CareerTable } from './CareerTable.tsx';
import { IconBolt, IconDown, IconEye, IconHeart, IconPlus, IconStar, IconUp, IconX } from './Icons.tsx';
import { PlayerCard } from './PlayerCard.tsx';
import { PlayerInput } from './PlayerInput.tsx';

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
  const { data } = useApp();
  const graph = data.graph;
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [showCareers, setShowCareers] = useState(false);
  // Hints cost points, so they need a second tap to confirm.
  const [arming, setArming] = useState<'career' | 'reveal' | null>(null);
  useEffect(() => {
    if (!arming) return;
    const t = setTimeout(() => setArming(null), 3500);
    return () => clearTimeout(t);
  }, [arming]);
  const resultRef = useRef<HTMLDivElement>(null);
  const start = graph.byKey(round.start)!;
  // The clue points to where the first link is (team and seasons, plus their position),
  // without naming them, so the player still has to work it out.
  const clue = (() => {
    const first = graph.byKey(optimal[1]);
    if (!first) return null;
    const shared = graph.sharedTeams(start.id, first.id, round.mode)[0];
    const pos = shortPosition(first.position).toLowerCase() || 'player';
    const who = `${/^[aeiou]/.test(pos) ? 'an' : 'a'} ${pos}`;
    if (!shared) return <>Look for {who} who played with {start.name}.</>;
    return (
      <>
        Look for {who} who played with {start.name} at <strong>{shared.team.label}</strong> in{' '}
        <strong>{formatSeasonList(shared.seasons)}</strong>.
      </>
    );
  })();
  const end = graph.byKey(round.end)!;
  const failed = round.attempts.filter((a) => !a.valid).length;
  const lives = MAX_LIVES - failed;
  const finished = round.status !== 'playing';
  const draft = round.draft.length ? round.draft : [null];
  const hintCost = (round.hints.career ? HINT_COST.career : 0) + (round.hints.reveal ? HINT_COST.reveal : 0);
  const won = round.status === 'won';
  const winning = won ? round.attempts[round.attempts.length - 1].chain : null;

  const last = round.attempts[round.attempts.length - 1];
  const showVerdicts = last && !last.valid && sameList(draft, last.chain.slice(1, -1));
  const verdicts = showVerdicts ? graph.checkChain(last.chain.map((k) => graph.byKey(k)!.id), round.mode).verdicts : [];
  let filledIndex = -1;

  useEffect(() => {
    if (finished) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [finished]);

  const setDraft = (next: (string | null)[]) => {
    setError(null);
    onChange({ ...round, draft: next });
  };

  const submit = () => {
    const mids = draft.filter((k): k is string => Boolean(k));
    if (!mids.length) return setError('Add at least one player to build your chain.');
    if (mids.includes(round.start) || mids.includes(round.end)) return setError('The start and end players can’t be links in the chain.');
    if (new Set(mids).size !== mids.length) return setError('Each player can only appear once.');
    if (round.attempts.some((a) => sameList(mids, a.chain.slice(1, -1)))) return setError('You’ve already tried that exact chain.');
    const chain = [round.start, ...mids, round.end];
    const check = graph.checkChain(chain.map((k) => graph.byKey(k)!.id), round.mode);
    const attempts = [...round.attempts, { chain, valid: check.valid }];
    const failedNow = attempts.filter((a) => !a.valid).length;
    let next: RoundState = { ...round, attempts, draft: mids };
    if (check.valid) {
      const perfect = chain.length <= optimal.length;
      next = { ...next, status: 'won', perfect, score: roundScore({ won: true, failedAttempts: failedNow, optimal: perfect, hintCost }) };
      confetti({ gold: perfect, count: perfect ? 200 : 120 });
      buzz([30, 40, 30]);
    } else {
      setShake((s) => s + 1);
      buzz(120);
      if (failedNow >= MAX_LIVES) next = { ...next, status: 'lost', score: 0 };
    }
    onChange(next);
  };

  const announcement = !last
    ? ''
    : last.valid
      ? `Correct! ${round.perfect ? 'Perfect chain. ' : ''}${round.score} points.`
      : round.status === 'lost'
        ? 'Out of lives. The answer is shown below.'
        : `Not quite. ${lives} ${lives === 1 ? 'life' : 'lives'} left.`;

  return (
    <div className="round">
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="round-top">
        <span className={`mode ${round.mode}`}>
          <IconBolt size={13} />
          {round.mode === 'club' ? 'Club team-mates only' : 'Club or country team-mates'}
        </span>
        <span className="lives" role="img" aria-label={`${lives} of ${MAX_LIVES} lives left`}>
          {Array.from({ length: MAX_LIVES }, (_, i) => (
            <IconHeart key={i} size={18} className={i < lives ? 'life' : 'life gone'} />
          ))}
        </span>
      </div>

      <PlayerCard player={start} role="start" />

      {!finished && (
        <div className={`track ${shake ? 'shake' : ''}`} key={shake}>
          {draft.map((key, i) => {
            if (key) filledIndex++;
            const status = key && showVerdicts ? verdicts[filledIndex] : null;
            return (
              <div className={`slot ${status ?? ''}`} key={i}>
                <span className="node" aria-hidden />
                <div className="slot-main">
                  <PlayerInput
                    value={key}
                    onRemove={draft.length > 1 ? () => setDraft(draft.filter((_, j) => j !== i)) : undefined}
                    status={status}
                    autoFocus={i === draft.length - 1 && !key && round.attempts.length + i > 0}
                    placeholder={i === 0 ? 'Who links them? Search players…' : 'Add the next link…'}
                    onChange={(k) => setDraft(draft.map((v, j) => (j === i ? k : v)))}
                    onEnter={submit}
                  />
                </div>
                {draft.length > 1 && (
                  <div className="slot-tools" role="group" aria-label={`Reorder link ${i + 1}`}>
                    <button type="button" className="icon-btn subtle" disabled={i === 0} aria-label="Move up" onClick={() => {
                      const n = [...draft];
                      [n[i - 1], n[i]] = [n[i], n[i - 1]];
                      setDraft(n);
                    }}>
                      <IconUp size={16} />
                    </button>
                    <button type="button" className="icon-btn subtle" disabled={i === draft.length - 1} aria-label="Move down" onClick={() => {
                      const n = [...draft];
                      [n[i + 1], n[i]] = [n[i], n[i + 1]];
                      setDraft(n);
                    }}>
                      <IconDown size={16} />
                    </button>
                    {!key && (
                      <button type="button" className="icon-btn subtle" aria-label="Remove this empty link" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>
                        <IconX size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {draft.length < MAX_INTERMEDIATES && (
            <button type="button" className="add-link" onClick={() => setDraft([...draft, null])}>
              <IconPlus size={16} /> Add a link
            </button>
          )}
        </div>
      )}

      {finished && winning && (
        <div className="track solved">
          <ChainView chain={winning} mode={round.mode} hideEnds highlight />
        </div>
      )}
      {finished && !winning && (
        <div className="track lost">
          <span className="lost-text">No link found</span>
        </div>
      )}

      <PlayerCard player={end} role="end" />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {showVerdicts && !finished && (
        <div className="legend">
          <span className="lg good">Linked both sides</span>
          <span className="lg partial">One side</span>
          <span className="lg bad">Not linked</span>
        </div>
      )}

      {!finished && round.hints.reveal && (
        <p className="reveal">
          <IconStar size={14} /> {clue}
        </p>
      )}

      {!finished && (
        <div className="action-bar">
          <div className="hint-row">
            <button
              type="button"
              className={`hint ${round.hints.career ? 'used' : ''} ${arming === 'career' ? 'armed' : ''}`}
              onClick={() => {
                if (round.hints.career) return setShowCareers((s) => !s);
                if (arming !== 'career') return setArming('career');
                setArming(null);
                onChange({ ...round, hints: { ...round.hints, career: true } });
                setShowCareers(true);
              }}
            >
              <IconEye size={15} />{' '}
              {round.hints.career ? (showCareers ? 'Hide careers' : 'Show careers') : arming === 'career' ? <>Tap again · <em>−{HINT_COST.career}</em></> : <>Careers <em>−{HINT_COST.career}</em></>}
            </button>
            <button
              type="button"
              className={`hint ${round.hints.reveal ? 'used' : ''} ${arming === 'reveal' ? 'armed' : ''}`}
              disabled={round.hints.reveal}
              onClick={() => {
                if (arming !== 'reveal') return setArming('reveal');
                setArming(null);
                onChange({ ...round, hints: { ...round.hints, reveal: true } });
              }}
            >
              <IconStar size={14} />{' '}
              {round.hints.reveal ? 'Clue used' : arming === 'reveal' ? <>Tap again · <em>−{HINT_COST.reveal}</em></> : <>Get a clue <em>−{HINT_COST.reveal}</em></>}
            </button>
          </div>
          <button type="button" className="btn primary big" onClick={submit}>
            Check chain
          </button>
        </div>
      )}

      {!finished && round.hints.career && showCareers && (
        <div className="careers">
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
        <div className="attempts">
          <p className="attempts-title">Attempts</p>
          {round.attempts.map((a, i) => (
            <div className={`attempt ${a.valid ? 'ok' : 'bad'}`} key={i}>
              <span className="attempt-num">{a.valid ? '✓' : i + 1}</span>
              <AttemptLine chain={a.chain} mode={round.mode} />
            </div>
          ))}
        </div>
      )}

      {finished && (
        <div className={`result ${won ? (round.perfect ? 'perfect' : 'won') : 'lost'}`} ref={resultRef}>
          <p className="result-eyebrow">{won ? (round.perfect ? 'Perfect link' : 'Linked') : 'Out of lives'}</p>
          <p className="result-points">
            +{round.score}
            <small> pts</small>
          </p>
          <p className="result-sub">
            {won
              ? round.perfect
                ? 'You found a shortest possible chain.'
                : `Your chain used ${winning!.length - 2} players; the best uses ${optimal.length - 2}.`
              : 'Here’s one way to link them:'}
          </p>
          {(!won || !round.perfect) && (
            <div className="track solved optimal">
              <ChainView chain={optimal} mode={round.mode} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
