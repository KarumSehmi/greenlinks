import { createContext, useContext } from 'react';
import type { GameData } from './data.ts';

export interface AppContextValue {
  data: GameData;
  openPlayer: (key: string) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside provider');
  return ctx;
}
