import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  Target,
  CheckSquare,
  Flame,
  Wallet,
  HeartPulse,
  BookLock,
  CalendarCheck,
  FileLock2,
  Sparkles,
  Settings,
  Plus,
  SunMoon,
  Timer,
  Inbox,
  Server,
  Keyboard,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface CommandItem {
  id: string;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setQuickAddOpen,
    setShortcutsOpen,
    theme,
    setTheme,
  } = useAppStore();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  const commands = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      setCommandPaletteOpen(false);
    };
    return [
      { id: 'quick-add', label: 'Quick Add (Inbox, Task, Expense, Mood, Water, Note)', group: 'Actions', icon: Plus, action: () => { setCommandPaletteOpen(false); setQuickAddOpen(true); } },
      { id: 'toggle-theme', label: 'Toggle Light / Dark Theme', group: 'Actions', icon: SunMoon, action: () => { setTheme(theme === 'dark' ? 'light' : 'dark'); setCommandPaletteOpen(false); } },
      { id: 'shortcuts', label: 'View Keyboard Shortcuts', group: 'Actions', icon: Keyboard, action: () => { setCommandPaletteOpen(false); setShortcutsOpen(true); } },
      { id: 'nav-dash', label: 'Go to Dashboard', group: 'Plan', icon: LayoutDashboard, action: go('/') },
      { id: 'nav-inbox', label: 'Go to Life Inbox', group: 'Plan', icon: Inbox, action: go('/inbox') },
      { id: 'nav-focus', label: 'Start Focus Mode (Pomodoro)', group: 'Plan', icon: Timer, action: go('/focus') },
      { id: 'nav-goals', label: 'Go to Goals & Milestones', group: 'Plan', icon: Target, action: go('/goals') },
      { id: 'nav-tasks', label: 'Go to Tasks & Calendar', group: 'Plan', icon: CheckSquare, action: go('/tasks') },
      { id: 'nav-habits', label: 'Go to Habits & Streaks', group: 'Track', icon: Flame, action: go('/habits') },
      { id: 'nav-finance', label: 'Go to Financial Command Center', group: 'Track', icon: Wallet, action: go('/finance') },
      { id: 'nav-health', label: 'Go to Health & Wellness', group: 'Track', icon: HeartPulse, action: go('/health') },
      { id: 'nav-journal', label: 'Go to Journal & Reflection', group: 'Reflect', icon: BookLock, action: go('/journal') },
      { id: 'nav-review', label: 'Go to Weekly Intelligence Report', group: 'Reflect', icon: CalendarCheck, action: go('/review') },
      { id: 'nav-insights', label: 'Go to Personal AI Assistant & Insights', group: 'Reflect', icon: Sparkles, action: go('/insights') },
      { id: 'nav-devops', label: 'Go to DevOps Control Center (Work)', group: 'Professional', icon: Server, action: go('/devops') },
      { id: 'nav-docs', label: 'Go to Document Vault', group: 'Vault', icon: FileLock2, action: go('/documents') },
      { id: 'nav-settings', label: 'Go to Settings & Change Password', group: 'Vault', icon: Settings, action: go('/settings') },
    ];
  }, [navigate, setCommandPaletteOpen, setQuickAddOpen, setShortcutsOpen, setTheme, theme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, commandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-500 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[selectedIdx]) {
                e.preventDefault();
                filtered[selectedIdx].action();
              }
            }}
            placeholder="Jump to a module or run an action..."
            aria-label="Command search"
            className="flex-1 bg-transparent text-sm outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            aria-label="Close command palette"
            className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-600 dark:text-slate-300">
              No matching commands.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition-colors ${
                    active
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
