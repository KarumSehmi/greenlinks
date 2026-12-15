import { useId, useMemo, useRef, useState } from 'react';
import { searchPlayers } from '../core/search.ts';
import { useApp } from '../lib/context.ts';
import type { Player } from '../core/graph.ts';

interface Props {
  value: string | null;
  onChange: (key: string | null) => void;
  placeholder?: string;
  status?: 'good' | 'partial' | 'bad' | null;
  autoFocus?: boolean;
  disabled?: boolean;
}

export function lastClub(player: Player, teams: { label: string; intl: boolean }[]): string | undefined {
  const clubs = player.stints.filter((s) => !teams[s.team].intl).sort((a, b) => b.last - a.last || b.first - a.first);
  return clubs[0] ? teams[clubs[0].team].label : undefined;
}

export function PlayerInput({ value, onChange, placeholder = 'Type a player…', status, autoFocus, disabled }: Props) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (open ? searchPlayers(graph, text, 8) : []), [graph, text, open]);
  const selected = value ? graph.byKey(value) : undefined;

  const choose = (p: Player) => {
    onChange(p.title);
    setText('');
    setOpen(false);
  };

  if (selected) {
    return (
      <div className={`player-chip ${status ?? ''}`}>
        <button type="button" className="chip-name" onClick={() => openPlayer(selected.title)} title="View career">
          {selected.name}
        </button>
        <span className="chip-meta">{lastClub(selected, graph.teams)}</span>
        {!disabled && (
          <button type="button" className="icon-btn" aria-label={`Remove ${selected.name}`} onClick={() => onChange(null)}>
            ×
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="player-input">
      <input
        ref={inputRef}
        value={text}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!results.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && results.length > 0 && (
        <ul className="suggestions" id={listId} role="listbox">
          {results.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="s-name">{p.name}</span>
              <span className="s-meta">
                {[lastClub(p, graph.teams), p.born ? `b. ${p.born}` : null].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
