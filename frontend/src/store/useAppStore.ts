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
  dateOfBirth?: string | null;
  role?: 'USER' | 'ADMIN';
  isBlocked?: boolean;
  allowedModules?: string[] | null;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type WorkspaceScope = 'ALL' | 'PERSONAL' | 'PROFESSIONAL';

export interface ToastNotice {
  id: number;
  message: string;
  onUndo?: () => void;
}

interface AppState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  theme: ThemeMode;
  activeWorkspace: WorkspaceScope;
  sidebarCollapsed: boolean;
  quickAddOpen: boolean;
  commandPaletteOpen: boolean;
  shortcutsOpen: boolean;
  toast: ToastNotice | null;
  setAuth: (user: UserProfile, accessToken: string, refreshToken: string) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: UserProfile) => void;
  setTheme: (theme: ThemeMode) => void;
  setActiveWorkspace: (ws: WorkspaceScope) => void;
  toggleSidebar: () => void;
  setQuickAddOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  showToast: (message: string, onUndo?: () => void) => void;
  dismissToast: () => void;
  logout: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      theme: 'system',
      activeWorkspace: 'ALL',
      sidebarCollapsed: false,
      quickAddOpen: false,
      commandPaletteOpen: false,
      shortcutsOpen: false,
      toast: null,
      setAuth: (user, accessToken, refreshToken) => set({ user, accessToken, refreshToken }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      setUser: (user) => set({ user }),
      setTheme: (theme) => set({ theme }),
      setActiveWorkspace: (activeWorkspace) => set({ activeWorkspace }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
      setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
      showToast: (message, onUndo) => {
        if (toastTimer) clearTimeout(toastTimer);
        const id = Date.now();
        set({ toast: { id, message, onUndo } });
        toastTimer = setTimeout(() => {
          set((s) => (s.toast?.id === id ? { toast: null } : s));
        }, 6000);
      },
      dismissToast: () => {
        if (toastTimer) clearTimeout(toastTimer);
        set({ toast: null });
      },
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    {
      name: 'kendra-storage',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        theme: state.theme,
        activeWorkspace: state.activeWorkspace,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);
