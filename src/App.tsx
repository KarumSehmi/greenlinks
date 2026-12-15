import { useCallback, useEffect, useState } from 'react';
import { DailyGame } from './components/DailyGame.tsx';
import { FreePlay } from './components/FreePlay.tsx';
import { HelpModal, PlayerModal, StatsModal } from './components/Modals.tsx';
import { PartnerBadge } from './components/Partner.tsx';
import { AppContext } from './lib/context.ts';
import { loadGameData, todayKey, type GameData } from './lib/data.ts';
import { loadSeenHelp, saveSeenHelp } from './lib/storage.ts';

type View = 'daily' | 'free';

export function App() {
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => (location.hash === '#free' ? 'free' : 'daily'));
  const [modal, setModal] = useState<'help' | 'stats' | null>(() => (loadSeenHelp() ? null : 'help'));
  const [player, setPlayer] = useState<string | null>(null);
  const [today, setToday] = useState(todayKey);

  useEffect(() => {
    loadGameData().then(setData, (e: Error) => setError(e.message));
  }, []);

  // Roll over to the new puzzle at midnight if the tab stays open.
  useEffect(() => {
    const t = setInterval(() => setToday(todayKey()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    history.replaceState(null, '', view === 'free' ? '#free' : location.pathname);
  }, [view]);

  const openPlayer = useCallback((key: string) => setPlayer(key), []);
  const closeModal = () => {
    if (modal === 'help') saveSeenHelp();
    setModal(null);
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => (e.preventDefault(), setView('daily'))}>
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span>
            Green<b>Links</b>
          </span>
        </a>
        <nav className="tabs">
          <button type="button" className={view === 'daily' ? 'on' : ''} onClick={() => setView('daily')}>
            Daily
          </button>
          <button type="button" className={view === 'free' ? 'on' : ''} onClick={() => setView('free')}>
            Free play
          </button>
        </nav>
        <div className="topbar-icons">
          <button type="button" className="icon-btn" aria-label="Stats" onClick={() => setModal('stats')}>
            📊
          </button>
          <button type="button" className="icon-btn" aria-label="How to play" onClick={() => setModal('help')}>
            ?
          </button>
        </div>
      </header>

      <main>
        {error ? (
          <div className="card center">
            <p>Couldn’t load the game data.</p>
            <p className="muted">{error}</p>
            <button type="button" className="btn" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className="loading">
            <div className="spinner" />
            <p className="muted">Loading players…</p>
          </div>
        ) : (
          <AppContext.Provider value={{ data, openPlayer }}>
            {view === 'daily' ? <DailyGame key={today} date={today} /> : <FreePlay />}
            {player && <PlayerModal playerKey={player} onClose={() => setPlayer(null)} />}
          </AppContext.Provider>
        )}
      </main>

      {modal === 'help' && <HelpModal onClose={closeModal} />}
      {modal === 'stats' && <StatsModal onClose={closeModal} />}

      <footer className="footer">
        <PartnerBadge />
        <p className="muted">
          Player data from Wikipedia{data ? `, updated ${new Date(data.manifest.generatedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : ''}
          {data ? ` · ${data.graph.size.toLocaleString()} players` : ''}.
        </p>
      </footer>
    </div>
  );
}
