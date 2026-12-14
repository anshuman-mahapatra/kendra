import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import {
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
  Bell,
  Sun,
  Moon,
  LogOut,
  X,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Menu,
  Timer,
  Inbox,
  Server,
  Keyboard,
  Shield,
  CalendarClock,
} from 'lucide-react';
import { useAppStore, UserProfile } from '../store/useAppStore';
import { apiFetch } from '../lib/api';
import { APP_VERSION } from '../lib/version';
import { QuickAddModal } from './QuickAddModal';
import { BrandLogo } from './BrandLogo';
import { CommandPalette } from './CommandPalette';
import { ToastBanner } from './ToastBanner';

interface NavItem {
  to: string;
  label: string;
  moduleKey?: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  apkOnly?: boolean;
  badgeKey?: 'openTasks' | 'dueHabits' | 'expiringDocs' | 'inboxUntriaged' | 'openIncidents';
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Plan',
    items: [
      { to: '/', label: 'Dashboard', moduleKey: 'dashboard', icon: LayoutDashboard, end: true },
      { to: '/planner', label: 'Planner & Reminders', moduleKey: 'dashboard', icon: CalendarClock, apkOnly: true },
      { to: '/inbox', label: 'Life Inbox', moduleKey: 'inbox', icon: Inbox, badgeKey: 'inboxUntriaged' },
      { to: '/focus', label: 'Focus Mode', moduleKey: 'focus', icon: Timer },
      { to: '/goals', label: 'Goals', moduleKey: 'goals', icon: Target },
      { to: '/tasks', label: 'Tasks', moduleKey: 'tasks', icon: CheckSquare, badgeKey: 'openTasks' },
    ],
  },
  {
    title: 'Track',
    items: [
      { to: '/habits', label: 'Habits', moduleKey: 'habits', icon: Flame, badgeKey: 'dueHabits' },
      { to: '/finance', label: 'Finance', moduleKey: 'finance', icon: Wallet },
      { to: '/health', label: 'Health', moduleKey: 'health', icon: HeartPulse },
    ],
  },
  {
    title: 'Reflect',
    items: [
      { to: '/journal', label: 'Journal', moduleKey: 'journal', icon: BookLock },
      { to: '/review', label: 'Weekly Review', moduleKey: 'review', icon: CalendarCheck },
      { to: '/insights', label: 'AI Assistant', moduleKey: 'insights', icon: Sparkles },
    ],
  },
  {
    title: 'Professional & Vault',
    items: [
      { to: '/devops', label: 'DevOps Center', moduleKey: 'devops', icon: Server, badgeKey: 'openIncidents' },
      { to: '/documents', label: 'Documents', moduleKey: 'documents', icon: FileLock2, badgeKey: 'expiringDocs' },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const MOBILE_PRIMARY_APK = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/planner', label: 'Planner', icon: CalendarClock },
  { to: '/focus', label: 'Focus', icon: Timer },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
];

const MOBILE_PRIMARY_WEB = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/focus', label: 'Focus', icon: Timer },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'Command Center',
  '/planner': 'Planner & Reminders',
  '/inbox': 'Life Inbox',
  '/focus': 'Focus Mode',
  '/goals': 'Goals & Milestones',
  '/tasks': 'Tasks & Calendar',
  '/habits': 'Habits & Streaks',
  '/finance': 'Financial Command Center',
  '/health': 'Health & Wellness',
  '/journal': 'Journal & Reflection',
  '/review': 'Weekly Intelligence Report',
  '/insights': 'Personal AI Assistant & Insights',
  '/devops': 'DevOps Control Center (Work)',
  '/documents': 'Document Vault',
  '/settings': 'Settings & Privacy',
};

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

interface DashboardCounts {
  counts?: {
    openTasks: number;
    dueHabits: number;
    expiringDocs: number;
    inboxUntriaged: number;
    openIncidents: number;
    unreadNotifications: number;
  };
}

export function Layout() {
  const {
    user,
    setUser,
    theme,
    setTheme,
    sidebarCollapsed,
    toggleSidebar,
    setQuickAddOpen,
    setCommandPaletteOpen,
    shortcutsOpen,
    setShortcutsOpen,
    logout,
    refreshToken,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

  const isNativeApk = Capacitor.isNativePlatform();
  const mobilePrimary = isNativeApk ? MOBILE_PRIMARY_APK : MOBILE_PRIMARY_WEB;

  const isNavItemVisible = (item: NavItem) => {
    if (item.apkOnly && !isNativeApk) return false;
    if (!item.moduleKey || user?.role === 'ADMIN' || !user?.allowedModules) return true;
    return user.allowedModules.includes(item.moduleKey);
  };

  useEffect(() => {
    apiFetch<UserProfile>('/me')
      .then((fresh) => {
        if (fresh?.id) setUser(fresh);
      })
      .catch(() => undefined);
  }, [setUser]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '?' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')
      ) {
        e.preventDefault();
        setShortcutsOpen(!shortcutsOpen);
      } else if (e.key === 'Escape' && shortcutsOpen) {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcutsOpen, setShortcutsOpen]);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<NotificationItem[]>('/notifications'),
    refetchInterval: 60000,
  });

  const dashboardCached = qc.getQueryData<DashboardCounts>(['dashboard-today', 'ALL']) ||
    qc.getQueryData<DashboardCounts>(['dashboard-today', 'PERSONAL']) ||
    qc.getQueryData<DashboardCounts>(['dashboard-today', 'PROFESSIONAL']);
  const counts = dashboardCached?.counts;

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const pageTitle = PAGE_TITLES[location.pathname] || 'Kendra';

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Ignore logout network error
    }
    logout();
    navigate('/login');
  };

  const toggleTheme = () => {
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 ${
          sidebarCollapsed ? 'md:w-[72px]' : 'md:w-64'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
          <Link to="/" className="flex items-center gap-3 min-w-0 group" title="Go to Dashboard">
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-bold text-base tracking-tight leading-tight group-hover:text-brand-600 transition-colors">
                  Kendra
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  Command Center · v{APP_VERSION}
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!sidebarCollapsed && (
                <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items
                  .filter(isNavItemVisible)
                  .map((item) => {
                  const Icon = item.icon;
                  const badge = item.badgeKey && counts ? counts[item.badgeKey] : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center ${
                          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                          isActive
                            ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                        }`
                      }
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && badge > 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
          {user?.role === 'ADMIN' && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <NavLink
                to="/admin/"
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold text-brand-700 dark:text-brand-200 bg-brand-50/70 dark:bg-brand-950/50 hover:bg-brand-100 dark:hover:bg-brand-900/50"
              >
                <Shield className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">Admin Console</span>}
              </NavLink>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{user?.name}</div>
              <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {user?.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Log out"
            aria-label="Log out"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 mx-auto md:mx-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 pb-20 md:pb-0 transition-all duration-200 ${
          sidebarCollapsed ? 'md:pl-[72px]' : 'md:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="md:hidden flex items-center gap-2" title="Go to Dashboard">
              <BrandLogo size={30} />
              <span className="font-bold text-base">Kendra</span>
            </Link>
            <div className="hidden md:flex items-center gap-3 min-w-0">
              <h2 className="font-semibold text-base text-slate-900 dark:text-slate-100 truncate">
                {pageTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open command palette (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Plus className="w-4 h-4" />
              <span>Quick Add</span>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden lg:inline-flex p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title="Toggle color theme"
              className="p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
              title={`Notifications (${unreadCount} unread)`}
              className="relative p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>

        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 md:px-8 py-4 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 max-w-7xl w-full mx-auto">
          <span>
            Kendra v{APP_VERSION} · General wellness &amp; personal productivity insights only — not medical,
            legal, or financial advice.
          </span>
          <NavLink
            to="/insights"
            className="text-brand-700 dark:text-brand-300 hover:underline font-medium"
          >
            Privacy & AI controls
          </NavLink>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-around py-1.5"
        aria-label="Mobile navigation"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 text-xs font-medium px-2 py-1 rounded-lg ${
                  isActive
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open all sections menu"
          className="flex flex-col items-center gap-0.5 text-xs font-medium px-2 py-1 text-slate-600 dark:text-slate-300"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-white dark:bg-slate-900 h-full p-4 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 font-bold"
                >
                  <BrandLogo size={28} />
                  <span>Kendra</span>
                  <span className="text-[11px] font-medium text-slate-500">v{APP_VERSION}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2">
                    {group.title}
                  </div>
                  {group.items
                    .filter(isNavItemVisible)
                    .map((item) => {
                      const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
              {user?.role === 'ADMIN' && (
                <NavLink
                  to="/admin/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-semibold text-brand-700 dark:text-brand-200 bg-brand-50 dark:bg-brand-950/60"
                >
                  <Shield className="w-4 h-4" />
                  <span>Admin Console</span>
                </NavLink>
              )}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-rose-600"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Notification Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="font-semibold flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand-600" />
                Notifications ({unreadCount} unread)
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllRead.mutate()}
                    className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-medium"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-300 text-center py-8">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border ${
                      n.readAt
                        ? 'border-slate-200 dark:border-slate-800 opacity-80'
                        : 'border-brand-200 bg-brand-50/40 dark:border-brand-800 dark:bg-brand-950/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-sm">{n.title}</div>
                      {!n.readAt && (
                        <button
                          type="button"
                          onClick={() => markRead.mutate(n.id)}
                          className="text-brand-600 hover:text-brand-700 p-1"
                          aria-label="Mark notification as read"
                          title="Mark read"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts"
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              {[
                ['Ctrl + K / Cmd + K', 'Open Command Palette'],
                ['?', 'Show / hide this shortcut sheet'],
                ['Esc', 'Close open dialog or drawer'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <QuickAddModal />
      <CommandPalette />
      <ToastBanner />
    </div>
  );
}
