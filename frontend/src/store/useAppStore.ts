import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  timezone: string;
  currency: string;
  locale: string;
  emailVerifiedAt: string | null;
}

export type ThemeMode = 'light' | 'dark' | 'system';

interface AppState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  theme: ThemeMode;
  quickAddOpen: boolean;
  setAuth: (user: UserProfile, accessToken: string, refreshToken: string) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: UserProfile) => void;
  setTheme: (theme: ThemeMode) => void;
  setQuickAddOpen: (open: boolean) => void;
  logout: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      theme: 'system',
      quickAddOpen: false,
      setAuth: (user, accessToken, refreshToken) => set({ user, accessToken, refreshToken }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      setUser: (user) => set({ user }),
      setTheme: (theme) => set({ theme }),
      setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    {
      name: 'lifeos-storage',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        theme: state.theme,
      }),
    }
  )
);
