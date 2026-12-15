import { useId, useMemo, useState } from 'react';
import { searchPlayers } from '../core/search.ts';
import type { Player } from '../core/graph.ts';
import { useApp } from '../lib/context.ts';
import { currentClub, country } from '../lib/playerMeta.ts';
import { Avatar } from './Avatar.tsx';
import { IconX } from './Icons.tsx';

interface Props {
  value: string | null;
  onChange: (key: string | null) => void;
  placeholder?: string;
  status?: 'good' | 'partial' | 'bad' | null;
  autoFocus?: boolean;
  disabled?: boolean;
  onEnter?: () => void;
  /** Remove the whole slot instead of just clearing it. */
  onRemove?: () => void;
}

export function PlayerInput({ value, onChange, placeholder = 'Search for a player…', status, autoFocus, disabled, onEnter, onRemove }: Props) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => (open ? searchPlayers(graph, text, 7) : []), [graph, text, open]);
  const selected = value ? graph.byKey(value) : undefined;

  const choose = (p: Player) => {
    onChange(p.title);
    setText('');
    setOpen(false);
  };

  if (selected) {
    return (
      <div className={`chip ${status ?? ''}`}>
        <Avatar title={selected.title} name={selected.name} size={36} />
        <button type="button" className="chip-text" onClick={() => openPlayer(selected.title)} title="View career">
          <span className="chip-name">{selected.name}</span>
          <span className="chip-meta">{[currentClub(graph, selected), country(graph, selected)].filter(Boolean).join(' · ')}</span>
        </button>
        {!disabled && (
          <button type="button" className="icon-btn subtle" aria-label={`Remove ${selected.name}`} onClick={() => (onRemove ? onRemove() : onChange(null))}>
            <IconX size={16} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="search">
      <input
        value={text}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="words"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !results.length && !text) {
            e.preventDefault();
            onEnter?.();
            return;
          }
          if (!results.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => (a - 1 + results.length) % results.length);
          } else if (e.key === 'Enter' || e.key === 'Tab') {
            if (e.key === 'Enter') e.preventDefault();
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
              <Avatar title={p.title} name={p.name} size={34} />
              <span className="s-text">
                <span className="s-name">{p.name}</span>
                <span className="s-meta">{[currentClub(graph, p), country(graph, p), p.born ? `b. ${p.born}` : null].filter(Boolean).join(' · ')}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
