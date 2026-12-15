import { useCallback, useEffect, useState } from 'react';
import { DailyGame } from './components/DailyGame.tsx';
import { FreePlay } from './components/FreePlay.tsx';
import { IconChart, IconHelp, LogoMark } from './components/Icons.tsx';
import { HelpModal, PlayerModal, StatsModal } from './components/Modals.tsx';
import { PartnerLine } from './components/Partner.tsx';
import { AppContext } from './lib/context.ts';
import { loadGameData, todayKey, type GameData } from './lib/data.ts';
import { isDayInProgress, loadSeenHelp, saveSeenHelp } from './lib/storage.ts';

type View = 'daily' | 'free';

export function App() {
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => (location.hash === '#free' ? 'free' : 'daily'));
  const [modal, setModal] = useState<'help' | 'stats' | null>(() => (loadSeenHelp() ? null : 'help'));
  const [player, setPlayer] = useState<string | null>(null);
  // The day being played stays pinned at midnight if a game is in progress, so nothing is lost.
  const [playDate, setPlayDate] = useState(todayKey);
  const [newDay, setNewDay] = useState<string | null>(null);
  const [freeOpened, setFreeOpened] = useState(view === 'free');

  useEffect(() => {
    loadGameData().then(setData, (e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    const check = () => {
      const now = todayKey();
      if (now === playDate) return;
      if (isDayInProgress(playDate)) setNewDay(now);
      else {
        setPlayDate(now);
        setNewDay(null);
      }
    };
    const t = setInterval(check, 30_000);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [playDate]);

  useEffect(() => {
    if (view === 'free') setFreeOpened(true);
    history.replaceState(null, '', location.pathname + location.search + (view === 'free' ? '#free' : ''));
  }, [view]);

  const startNewDay = () => {
    if (newDay) setPlayDate(newDay);
    setNewDay(null);
    setView('daily');
  };

  const openPlayer = useCallback((key: string) => setPlayer(key), []);
  const closeModal = () => {
    if (modal === 'help') saveSeenHelp();
    setModal(null);
  };

  return (
    <div className="app">
      <div className="bg" aria-hidden>
        <div className="bg-glow" />
        <svg className="bg-pitch" viewBox="0 0 800 1200" preserveAspectRatio="xMidYMin slice">
          <g fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="60" y="40" width="680" height="1120" rx="6" />
            <line x1="60" y1="600" x2="740" y2="600" />
            <circle cx="400" cy="600" r="110" />
            <rect x="230" y="40" width="340" height="170" />
            <rect x="320" y="40" width="160" height="60" />
            <path d="M330 210 a90 90 0 0 0 140 0" />
            <rect x="230" y="990" width="340" height="170" />
            <rect x="320" y="1100" width="160" height="60" />
            <path d="M330 990 a90 90 0 0 1 140 0" />
          </g>
        </svg>
      </div>

      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => (e.preventDefault(), setView('daily'))}>
          <LogoMark size={34} />
          <span className="brand-text">
            Green<b>Links</b>
          </span>
        </a>
        <nav className="tabs" aria-label="Game mode">
          <button type="button" className={view === 'daily' ? 'on' : ''} aria-pressed={view === 'daily'} onClick={() => setView('daily')}>
            Daily
          </button>
          <button type="button" className={view === 'free' ? 'on' : ''} aria-pressed={view === 'free'} onClick={() => setView('free')}>
            Free play
          </button>
        </nav>
        <div className="topbar-icons">
          <button type="button" className="icon-btn" aria-label="Your stats" onClick={() => setModal('stats')}>
            <IconChart size={19} />
          </button>
          <button type="button" className="icon-btn" aria-label="How to play" onClick={() => setModal('help')}>
            <IconHelp size={19} />
          </button>
        </div>
      </header>

      <div className="partner-strip">
        <PartnerLine />
      </div>

      <main>
        {error ? (
          <div className="panel center">
            <p>Couldn’t load the game.</p>
            <p className="muted small">{error}</p>
            <button type="button" className="btn" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <div className="loading">
            <div className="loader">
              <span />
              <span />
              <span />
            </div>
            <p className="muted">Warming up…</p>
          </div>
        ) : (
          <AppContext.Provider value={{ data, openPlayer }}>
            {newDay && (
              <div className="new-day" role="status">
                <span>Tomorrow’s puzzle is ready.</span>
                <button type="button" className="btn primary" onClick={startNewDay}>
                  Play it
                </button>
              </div>
            )}
            {view === 'daily' && (
              <div className="view">
                <DailyGame key={playDate} date={playDate} />
              </div>
            )}
            {/* Free play stays mounted so switching tabs never loses a game in progress. */}
            {freeOpened && (
              <div className="view" hidden={view !== 'free'}>
                <FreePlay />
              </div>
            )}
            {player && <PlayerModal playerKey={player} onClose={() => setPlayer(null)} />}
          </AppContext.Provider>
        )}
      </main>

      {modal === 'help' && <HelpModal onClose={closeModal} />}
      {modal === 'stats' && <StatsModal onClose={closeModal} />}

      <footer className="footer">
        <PartnerLine />
        <p className="muted small">
          Careers and photos from Wikipedia
          {data ? ` · ${data.graph.size.toLocaleString()} players · updated ${new Date(data.manifest.generatedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : ''}
        </p>
      </footer>
    </div>
  );
}
