import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlayerAccount } from '@lol-coach/domain';

const MAX_RECENT = 5;

interface AppState {
  activePlayer: PlayerAccount | null;
  recentAccounts: PlayerAccount[];
  setActivePlayer: (player: PlayerAccount | null) => void;
  removeAccount: (puuid: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activePlayer: null,
      recentAccounts: [],
      setActivePlayer: (player) =>
        set((state) => {
          if (!player) return { activePlayer: null };
          const filtered = state.recentAccounts.filter((a) => a.puuid !== player.puuid);
          return {
            activePlayer: player,
            recentAccounts: [player, ...filtered].slice(0, MAX_RECENT),
          };
        }),
      removeAccount: (puuid) =>
        set((state) => ({
          activePlayer: state.activePlayer?.puuid === puuid ? null : state.activePlayer,
          recentAccounts: state.recentAccounts.filter((a) => a.puuid !== puuid),
        })),
    }),
    { name: 'lol-coach-app' },
  ),
);
