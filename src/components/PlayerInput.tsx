import { useId, useMemo, useRef, useState } from 'react';
import { resolvePlayer, searchPlayers } from '../core/search.ts';
import type { Player } from '../core/graph.ts';
import { useApp } from '../lib/context.ts';
import { currentClub, country } from '../lib/playerMeta.ts';
import { Avatar } from './Avatar.tsx';
import { IconX } from './Icons.tsx';

interface Props {
  value: string | null;
  onChange: (key: string | null) => void;
  placeholder?: string;
  /** Accessible name for the search box (defaults to the placeholder). */
  label?: string;
  id?: string;
  status?: 'good' | 'partial' | 'bad' | null;
  autoFocus?: boolean;
  disabled?: boolean;
  onEnter?: () => void;
  /** Remove the whole slot instead of just clearing it. */
  onRemove?: () => void;
}

const STATUS_TEXT = { good: 'linked on both sides', partial: 'linked on one side', bad: 'not linked' } as const;

export function PlayerInput({ value, onChange, placeholder = 'Search for a player…', label, id, status, autoFocus, disabled, onEnter, onRemove }: Props) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const chipRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (open ? searchPlayers(graph, text, 6) : []), [graph, text, open]);
  const selected = value ? graph.byKey(value) : undefined;

  const choose = (p: Player) => {
    onChange(p.title);
    setText('');
    setOpen(false);
    requestAnimationFrame(() => chipRef.current?.focus());
  };

  if (selected) {
    return (
      <div className={`chip ${status ?? ''}`}>
        <Avatar title={selected.title} name={selected.name} size={36} />
        <button type="button" ref={chipRef} className="chip-text" onClick={() => openPlayer(selected.title)} aria-label={`${selected.name}${status ? `, ${STATUS_TEXT[status]}` : ''}. View career`}>
          <span className="chip-name">{selected.name}</span>
          <span className="chip-meta">{[currentClub(graph, selected), country(graph, selected)].filter(Boolean).join(' · ')}</span>
        </button>
        {status && <span className={`chip-flag ${status}`} aria-hidden>{status === 'good' ? '✓' : status === 'partial' ? '½' : '✕'}</span>}
        {!disabled && (
          <button type="button" className="icon-btn subtle" aria-label={`Remove ${selected.name}`} onClick={() => (onRemove ? onRemove() : onChange(null))}>
            <IconX size={16} />
          </button>
        )}
      </div>
    );
  }

  const showEmpty = open && text.trim().length >= 2 && results.length === 0;
  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div className="search">
      <input
        ref={inputRef}
        id={id}
        value={text}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results.length ? optionId(active) : undefined}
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
        onFocus={(e) => {
          setOpen(true);
          if (matchMedia('(max-width: 600px)').matches) {
            const el = e.currentTarget;
            setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
          }
        }}
        onBlur={() => {
          // Accept an exactly typed name without picking it from the list.
          const exact = text.trim() ? resolvePlayer(graph, text) : undefined;
          if (exact) {
            onChange(exact.title);
            setText('');
          }
          setTimeout(() => setOpen(false), 150);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !results.length) {
            e.preventDefault();
            const exact = text.trim() ? resolvePlayer(graph, text) : undefined;
            if (exact) choose(exact);
            else if (!text) onEnter?.();
            return;
          }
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
      {open && (results.length > 0 || showEmpty) && (
        <ul className="suggestions" id={listId} role="listbox" aria-label="Matching players">
          {results.map((p, i) => (
            <li
              key={p.id}
              id={optionId(i)}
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
          {showEmpty && (
            <li className="s-empty" role="option" aria-selected={false} aria-disabled>
              No players found. Try a surname.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
