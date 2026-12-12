import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Shield,
  Users,
  Database,
  Activity,
  KeyRound,
  UserPlus,
  Ban,
  CheckCircle2,
  Edit3,
  Trash2,
  Search,
  Lock,
  Bell,
  LogOut,
  ArrowLeft,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmPasswordInput, PasswordInput } from '../components/PasswordInput';
import { evaluatePassword } from '../lib/password';
import { apiFetch } from '../lib/api';
import { useAppStore, UserProfile } from '../store/useAppStore';

const ALL_MODULES: Array<{ key: string; label: string }> = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'inbox', label: 'Life Inbox' },
  { key: 'focus', label: 'Focus Mode' },
  { key: 'goals', label: 'Goals' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'habits', label: 'Habits' },
  { key: 'finance', label: 'Finance' },
  { key: 'health', label: 'Health' },
  { key: 'journal', label: 'Journal' },
  { key: 'review', label: 'Weekly Review' },
  { key: 'insights', label: 'AI Assistant' },
  { key: 'devops', label: 'DevOps Center' },
  { key: 'documents', label: 'Documents' },
];

const TABLES = [
  'users',
  'goals',
  'tasks',
  'habits',
  'transactions',
  'budgets',
  'healthLogs',
  'journalEntries',
  'reviews',
  'documents',
  'focusSessions',
  'inboxItems',
  'agendaEvents',
  'financialInstruments',
  'devOpsResources',
  'devOpsIncidents',
  'notifications',
  'reminders',
  'auditLogs',
] as const;

type AdminTab = 'overview' | 'users' | 'logs' | 'security';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  timezone: string;
  currency: string;
  locale: string;
  role: 'USER' | 'ADMIN';
  isBlocked: boolean;
  blockedReason: string | null;
  allowedModules: string[] | null;
  emailVerifiedAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  _count: {
    goals: number;
    tasks: number;
    habits: number;
    transactions: number;
    healthLogs: number;
    journalEntries: number;
    focusSessions: number;
    auditLogs: number;
    devOpsResources: number;
  };
}

interface AdminOverview {
  system: {
    service: string;
    nodeEnv: string;
    nodeVersion: string;
    uptimeSec: number;
    dbLatencyMs: number;
    timestamp: string;
  };
  counts: Record<string, number>;
}

interface AuditLogRow {
  id: string;
  userId: string | null;
  action: string;
  ip: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  user: { id: string; name: string; email: string; role: string; isBlocked: boolean } | null;
}

function AdminLoginGate() {
  const { user, accessToken, setAuth, logout } = useAppStore();
  const [email, setEmail] = useState('admin@kendra.app');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ user: UserProfile; accessToken: string; refreshToken: string }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );
      if (res.user.role !== 'ADMIN') {
        setError('This account does not have administrator privileges (role is USER).');
        return;
      }
      setAuth(res.user, res.accessToken, res.refreshToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 font-sans">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size={36} />
            <div>
              <h1 className="font-bold text-xl tracking-tight">Kendra Admin</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Application, User & Database Control
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200 text-xs font-semibold">
            <Shield className="w-3.5 h-3.5" /> Admin
          </span>
        </div>

        {accessToken && user && user.role !== 'ADMIN' && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>
              Signed in as <strong>{user.email}</strong> (standard user). Sign in with an admin account below.
            </span>
            <button
              type="button"
              onClick={logout}
              className="px-2.5 py-1 rounded-lg bg-amber-200/70 dark:bg-amber-900 font-semibold shrink-0"
            >
              Sign out
            </button>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block mb-1">
              Administrator Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <PasswordInput
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="Enter administrator password"
          />

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm disabled:opacity-60"
          >
            {busy ? 'Signing in...' : 'Sign In to Admin Console'}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <Link to="/" className="inline-flex items-center gap-1 hover:text-brand-600">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Kendra
          </Link>
          <Link to="/login" className="hover:text-brand-600">
            User Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { user, accessToken, setTokens, logout } = useAppStore();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [tab, setTab] = useState<AdminTab>('users');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [logUserFilter, setLogUserFilter] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('');

  // DB explorer state
  const [selectedTable, setSelectedTable] = useState<string>('users');
  const [dbSearch, setDbSearch] = useState('');

  // Broadcast state
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState('');

  // Modals: Create User, Edit User + Modules, Reset Password
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newConfirmPassword, setNewConfirmPassword] = useState('');
  const [newRole, setNewRole] = useState<'USER' | 'ADMIN'>('USER');
  const [newModules, setNewModules] = useState<string[]>(ALL_MODULES.map((m) => m.key));

  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTimezone, setEditTimezone] = useState('');
  const [editCurrency, setEditCurrency] = useState('INR');
  const [editRole, setEditRole] = useState<'USER' | 'ADMIN'>('USER');
  const [editVerified, setEditVerified] = useState(true);
  const [editModules, setEditModules] = useState<string[]>([]);

  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');

  // Admin own password change
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  // Quick Create Admin inside Security tab
  const [admName, setAdmName] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admPassword, setAdmPassword] = useState('');
  const [admConfirmPassword, setAdmConfirmPassword] = useState('');

  const isAdmin = Boolean(accessToken && user?.role === 'ADMIN');

  const flash = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiFetch<AdminOverview>('/admin/overview'),
    enabled: isAdmin,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch, roleFilter, statusFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (userSearch) p.set('q', userSearch);
      if (roleFilter) p.set('role', roleFilter);
      if (statusFilter) p.set('status', statusFilter);
      return apiFetch<AdminUserRow[]>(`/admin/users?${p.toString()}`);
    },
    enabled: isAdmin,
  });

  const logsQuery = useQuery({
    queryKey: ['admin-logs', logUserFilter, logActionFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (logUserFilter) p.set('userId', logUserFilter);
      if (logActionFilter) p.set('action', logActionFilter);
      p.set('limit', '150');
      return apiFetch<{ logs: AuditLogRow[]; topActions: Array<{ action: string; count: number }> }>(
        `/admin/logs?${p.toString()}`
      );
    },
    enabled: isAdmin && tab === 'logs',
  });

  const dbQuery = useQuery({
    queryKey: ['admin-db', selectedTable, dbSearch],
    queryFn: () => {
      const p = new URLSearchParams();
      if (dbSearch) p.set('q', dbSearch);
      p.set('limit', '50');
      return apiFetch<{ table: string; count: number; rows: Array<Record<string, unknown>> }>(
        `/admin/db/${selectedTable}?${p.toString()}`
      );
    },
    enabled: isAdmin && tab === 'overview',
  });

  const createUserMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      email: string;
      password: string;
      role: 'USER' | 'ADMIN';
      allowedModules: string[] | null;
    }) =>
      apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewConfirmPassword('');
      setNewRole('USER');
      setNewModules(ALL_MODULES.map((m) => m.key));
      setAdmName('');
      setAdmEmail('');
      setAdmPassword('');
      setAdmConfirmPassword('');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      flash('ok', 'Account created successfully.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Failed to create user'),
  });

  const updateUserMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/users/${editingUser!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          timezone: editTimezone,
          currency: editCurrency,
          role: editRole,
          verified: editVerified,
          allowedModules:
            editModules.length === ALL_MODULES.length ? null : editModules,
        }),
      }),
    onSuccess: () => {
      setEditingUser(null);
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      flash('ok', 'User profile and module access updated.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Update failed'),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/users/${resetTarget!.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPwd }),
      }),
    onSuccess: () => {
      setResetTarget(null);
      setResetPwd('');
      setResetConfirmPwd('');
      qc.invalidateQueries({ queryKey: ['admin-logs'] });
      flash('ok', 'User password reset and active refresh tokens revoked.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Reset failed'),
  });

  const blockMutation = useMutation({
    mutationFn: ({ id, isBlocked, reason }: { id: string; isBlocked: boolean; reason?: string }) =>
      apiFetch(`/admin/users/${id}/block`, {
        method: 'POST',
        body: JSON.stringify({ isBlocked, blockedReason: reason }),
      }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      flash('ok', vars.isBlocked ? 'User blocked.' : 'User unblocked.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Action failed'),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      flash('ok', 'User permanently removed.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Delete failed'),
  });

  const deleteDbRecordMutation = useMutation({
    mutationFn: ({ table, id }: { table: string; id: string }) =>
      apiFetch(`/admin/db/${table}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-db'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      flash('ok', 'Record removed.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Failed to delete record'),
  });

  const broadcastMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: broadcastTitle,
          body: broadcastBody,
          userId: broadcastTarget || undefined,
        }),
      }),
    onSuccess: () => {
      setBroadcastTitle('');
      setBroadcastBody('');
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      flash('ok', 'System notification sent.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Broadcast failed'),
  });

  const changeOwnPasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ accessToken: string; refreshToken: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPw, newPassword: nextPw }),
      }),
    onSuccess: (res) => {
      setTokens(res.accessToken, res.refreshToken);
      setCurPw('');
      setNextPw('');
      setConfirmPw('');
      flash('ok', 'Administrator password updated.');
    },
    onError: (err) => flash('err', err instanceof Error ? err.message : 'Password change failed'),
  });

  const dbColumns = useMemo(() => {
    const first = dbQuery.data?.rows?.[0];
    return first ? Object.keys(first).slice(0, 7) : [];
  }, [dbQuery.data]);

  if (!isAdmin) {
    return <AdminLoginGate />;
  }

  const openEditModal = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditTimezone(u.timezone);
    setEditCurrency(u.currency);
    setEditRole(u.role);
    setEditVerified(Boolean(u.emailVerifiedAt));
    setEditModules(u.allowedModules ?? ALL_MODULES.map((m) => m.key));
  };

  const toggleModule = (list: string[], setList: (v: string[]) => void, key: string) => {
    setList(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  };

  const overview = overviewQuery.data;
  const users = usersQuery.data ?? [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size={32} />
            <div>
              <div className="font-bold text-base tracking-tight flex items-center gap-2">
                Kendra Admin
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200">
                  ADMIN
                </span>
              </div>
              <div className="text-xs text-slate-500 hidden sm:block">{user?.email}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> App
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/admin/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex gap-1 overflow-x-auto border-t border-slate-100 dark:border-slate-800/80 py-1.5">
          {[
            { id: 'users' as const, label: 'Users & Access', icon: Users },
            { id: 'overview' as const, label: 'Database & System', icon: Database },
            { id: 'logs' as const, label: 'Usage Logs', icon: Activity },
            { id: 'security' as const, label: 'Admin Security', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium shrink-0 transition-colors ${
                  active
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 md:px-8 py-6 space-y-6">
        {notice && (
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium border ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Top Stats Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Total Users</div>
            <div className="text-2xl font-bold mt-1">{overview?.counts.users ?? '—'}</div>
            <div className="text-xs text-slate-500 mt-1">
              {overview?.counts.admins ?? 0} admins · {overview?.counts.blockedUsers ?? 0} blocked
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Postgres Health</div>
            <div className="text-2xl font-bold mt-1 text-emerald-600">
              {overview ? `${overview.system.dbLatencyMs} ms` : '—'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {overview?.system.nodeVersion} · {overview?.system.nodeEnv}
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Workspace Records</div>
            <div className="text-2xl font-bold mt-1">
              {overview
                ? (overview.counts.tasks || 0) +
                  (overview.counts.habits || 0) +
                  (overview.counts.goals || 0) +
                  (overview.counts.transactions || 0) +
                  (overview.counts.journalEntries || 0)
                : '—'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {overview?.counts.tasks ?? 0} tasks · {overview?.counts.transactions ?? 0} txns ·{' '}
              {overview?.counts.journalEntries ?? 0} journals
            </div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">24h Usage Events</div>
            <div className="text-2xl font-bold mt-1">{overview?.counts.recentLogsCount24h ?? '—'}</div>
            <div className="text-xs text-slate-500 mt-1">
              {overview?.counts.auditLogs ?? 0} total audit entries
            </div>
          </div>
        </div>

        {/* TAB 1: USERS & ACCESS */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">All Roles</option>
                  <option value="ADMIN">Admins</option>
                  <option value="USER">Standard Users</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">All Status</option>
                  <option value="active">Active</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                <UserPlus className="w-4 h-4" /> Create User / Admin
              </button>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role & Status</th>
                      <th className="py-3 px-4">Allowed Modules</th>
                      <th className="py-3 px-4">Activity & Records</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {users.map((u) => {
                      const modLabel =
                        u.role === 'ADMIN'
                          ? 'Full Admin Access'
                          : u.allowedModules === null
                          ? 'All 13 modules'
                          : `${u.allowedModules.length} / ${ALL_MODULES.length} modules`;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                            <div className="text-xs text-slate-500">{u.email}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {u.currency} · {u.timezone}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  u.role === 'ADMIN'
                                    ? 'bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-200'
                                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {u.role}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  u.isBlocked
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                                }`}
                              >
                                {u.isBlocked ? 'Blocked' : 'Active'}
                              </span>
                            </div>
                            {u.blockedReason && (
                              <div className="text-[11px] text-rose-500">{u.blockedReason}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="text-xs font-medium">{modLabel}</div>
                            {u.allowedModules && u.role !== 'ADMIN' && (
                              <div className="text-[11px] text-slate-500 max-w-[200px] truncate mt-0.5">
                                {u.allowedModules.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            <div>
                              {u._count.tasks} tasks · {u._count.habits} habits · {u._count.transactions} txns
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {u._count.auditLogs} logs ·{' '}
                              {u.lastActiveAt
                                ? `Active ${new Date(u.lastActiveAt).toLocaleDateString()}`
                                : 'Never signed in'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Edit / Modules
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(u);
                                  setResetPwd('');
                                  setResetConfirmPwd('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> Reset PW
                              </button>
                              <button
                                type="button"
                                disabled={u.id === user?.id}
                                onClick={() => {
                                  if (u.isBlocked) {
                                    blockMutation.mutate({ id: u.id, isBlocked: false });
                                  } else {
                                    const reason = window.prompt(
                                      `Block ${u.email}? Optional reason:`,
                                      'Access suspended by administrator'
                                    );
                                    if (reason !== null) {
                                      blockMutation.mutate({ id: u.id, isBlocked: true, reason });
                                    }
                                  }
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-40 ${
                                  u.isBlocked
                                    ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300'
                                    : 'border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {u.isBlocked ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Unblock
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" /> Block
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setLogUserFilter(u.id);
                                  setTab('logs');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Activity className="w-3.5 h-3.5" /> Logs
                              </button>
                              <button
                                type="button"
                                disabled={u.id === user?.id}
                                onClick={() => {
                                  if (window.confirm(`Permanently delete ${u.email} and all their records?`)) {
                                    deleteUserMutation.mutate(u.id);
                                  }
                                }}
                                title="Delete user"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-40"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                          No matching users found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: DATABASE & SYSTEM */}
        {tab === 'overview' && (
          <section className="space-y-6">
            {/* Table Counts Grid */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Database className="w-4 h-4 text-brand-600" /> Database Collections
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {TABLES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTable(t)}
                    className={`text-left rounded-xl p-3 border transition-colors ${
                      selectedTable === t
                        ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-500'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-[11px] font-medium text-slate-500 truncate">{t}</div>
                    <div className="text-lg font-bold mt-0.5">{overview?.counts[t] ?? '—'}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Table Data Explorer */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-base">
                    Table Explorer: <code>{selectedTable}</code>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sensitive fields (password hashes & encrypted journal ciphertexts) remain protected.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={dbSearch}
                    onChange={(e) => setDbSearch(e.target.value)}
                    placeholder="Filter rows..."
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => dbQuery.refetch()}
                    className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Refresh table"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      {dbColumns.map((col) => (
                        <th key={col} className="py-2.5 px-3 font-semibold">
                          {col}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(dbQuery.data?.rows ?? []).map((row) => {
                      const rowId = String(row.id || '');
                      return (
                        <tr key={rowId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          {dbColumns.map((col) => {
                            const val = row[col];
                            const formatted =
                              val === null || val === undefined
                                ? '—'
                                : typeof val === 'object'
                                ? JSON.stringify(val)
                                : String(val);
                            return (
                              <td key={col} className="py-2.5 px-3 max-w-[220px] truncate font-mono text-[11px]">
                                {formatted}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              disabled={selectedTable === 'users' && rowId === user?.id}
                              onClick={() => {
                                if (window.confirm(`Delete ${selectedTable} record ${rowId}?`)) {
                                  deleteDbRecordMutation.mutate({ table: selectedTable, id: rowId });
                                }
                              }}
                              className="text-rose-600 hover:underline font-medium disabled:opacity-30"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {(dbQuery.data?.rows ?? []).length === 0 && (
                      <tr>
                        <td colSpan={Math.max(1, dbColumns.length + 1)} className="py-6 text-center text-slate-500">
                          No rows found in {selectedTable}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* System Notification Broadcast */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                broadcastMutation.mutate();
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand-600" /> Send System Notification
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="Notification title..."
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">All Active Users</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={broadcastMutation.isPending}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {broadcastMutation.isPending ? 'Sending...' : 'Send Notification'}
                </button>
              </div>
              <textarea
                required
                rows={2}
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                placeholder="Message body..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </form>
          </section>
        )}

        {/* TAB 3: USAGE LOGS */}
        {tab === 'logs' && (
          <section className="space-y-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={logUserFilter}
                  onChange={(e) => setLogUserFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">All Users</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
                <input
                  value={logActionFilter}
                  onChange={(e) => setLogActionFilter(e.target.value)}
                  placeholder="Filter action (e.g. LOGIN, TASKS, FINANCE)..."
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => logsQuery.refetch()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-4 h-4" /> Refresh
                </button>
              </div>

              {(logsQuery.data?.topActions ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {logsQuery.data!.topActions.map((a) => (
                    <button
                      key={a.action}
                      type="button"
                      onClick={() => setLogActionFilter(logActionFilter === a.action ? '' : a.action)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                        logActionFilter === a.action
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {a.action} ({a.count})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Details / Metadata</th>
                      <th className="py-3 px-4">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(logsQuery.data?.logs ?? []).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4">
                          {log.user ? (
                            <div>
                              <span className="font-medium text-slate-900 dark:text-white">{log.user.name}</span>{' '}
                              <span className="text-slate-500">({log.user.email})</span>
                            </div>
                          ) : (
                            <span className="text-slate-400">System / Deleted user</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-brand-700 dark:text-brand-300">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 max-w-xs truncate">
                          {log.metadata ? JSON.stringify(log.metadata) : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{log.ip || '—'}</td>
                      </tr>
                    ))}
                    {(logsQuery.data?.logs ?? []).length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No usage logs matching the current filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: ADMIN SECURITY (CHANGE OWN PASSWORD & CREATE ADMIN) */}
        {tab === 'security' && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const ev = evaluatePassword(nextPw);
                if (!ev.isValid) {
                  flash('err', ev.firstError || 'Password does not meet requirements.');
                  return;
                }
                if (nextPw !== confirmPw) {
                  flash('err', 'New passwords do not match.');
                  return;
                }
                changeOwnPasswordMutation.mutate();
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-brand-600" /> Change Your Admin Password
              </h2>
              <p className="text-xs text-slate-500">
                Updates password for <strong>{user?.email}</strong> and rotates active session tokens.
              </p>
              <div className="space-y-3">
                <PasswordInput
                  label="Current Password"
                  value={curPw}
                  onChange={setCurPw}
                  placeholder="Current password"
                />
                <PasswordInput
                  label="New Password (8–16 chars)"
                  value={nextPw}
                  onChange={setNextPw}
                  showRules
                  placeholder="8–16 chars with upper, lower, number & sign"
                />
                <ConfirmPasswordInput
                  password={nextPw}
                  confirmValue={confirmPw}
                  onChange={setConfirmPw}
                  label="Confirm New Password"
                />
              </div>
              <button
                type="submit"
                disabled={changeOwnPasswordMutation.isPending}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {changeOwnPasswordMutation.isPending ? 'Updating...' : 'Update Admin Password'}
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const ev = evaluatePassword(admPassword);
                if (!ev.isValid) {
                  flash('err', ev.firstError || 'Password does not meet complexity rules.');
                  return;
                }
                if (admPassword !== admConfirmPassword) {
                  flash('err', 'Passwords do not match.');
                  return;
                }
                createUserMutation.mutate({
                  name: admName,
                  email: admEmail,
                  password: admPassword,
                  role: 'ADMIN',
                  allowedModules: null,
                });
              }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <h2 className="font-semibold text-base flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-brand-600" /> Create Another Admin User
              </h2>
              <p className="text-xs text-slate-500">
                Provision a new administrator with full access to <code>/admin/</code> and database management.
              </p>
              <div className="space-y-3">
                <input
                  required
                  value={admName}
                  onChange={(e) => setAdmName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  value={admEmail}
                  onChange={(e) => setAdmEmail(e.target.value)}
                  placeholder="Admin email"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
                <PasswordInput
                  label="Initial Password (8–16 chars)"
                  value={admPassword}
                  onChange={setAdmPassword}
                  showRules
                  placeholder="8–16 chars with upper, lower, number & sign"
                />
                <ConfirmPasswordInput
                  password={admPassword}
                  confirmValue={admConfirmPassword}
                  onChange={setAdmConfirmPassword}
                  label="Confirm Password"
                />
              </div>
              <button
                type="submit"
                disabled={createUserMutation.isPending}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-brand-600 text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {createUserMutation.isPending ? 'Creating...' : 'Create Admin Account'}
              </button>
            </form>
          </section>
        )}
      </main>

      {/* MODAL: Create User / Admin */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const ev = evaluatePassword(newPassword);
              if (!ev.isValid) {
                flash('err', ev.firstError || 'Password does not meet complexity rules.');
                return;
              }
              if (newPassword !== newConfirmPassword) {
                flash('err', 'Passwords do not match.');
                return;
              }
              createUserMutation.mutate({
                name: newName,
                email: newEmail,
                password: newPassword,
                role: newRole,
                allowedModules:
                  newRole === 'ADMIN' || newModules.length === ALL_MODULES.length
                    ? null
                    : newModules,
              });
            }}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h3 className="font-bold text-lg">Create User / Admin</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full name"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email address"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'USER' | 'ADMIN')}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="USER">Standard User</option>
                <option value="ADMIN">Administrator</option>
              </select>
              <div className="sm:col-span-2">
                <PasswordInput
                  label="Password (8–16 chars)"
                  value={newPassword}
                  onChange={setNewPassword}
                  showRules
                  placeholder="8–16 chars with upper, lower, number & sign"
                />
              </div>
              <div className="sm:col-span-2">
                <ConfirmPasswordInput
                  password={newPassword}
                  confirmValue={newConfirmPassword}
                  onChange={setNewConfirmPassword}
                  label="Confirm Password"
                />
              </div>
            </div>

            {newRole === 'USER' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>Module Access</span>
                  <button
                    type="button"
                    onClick={() => setNewModules(ALL_MODULES.map((m) => m.key))}
                    className="text-brand-600 hover:underline"
                  >
                    Allow all
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_MODULES.map((m) => (
                    <label
                      key={m.key}
                      className="flex items-center gap-2 text-xs p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={newModules.includes(m.key)}
                        onChange={() => toggleModule(newModules, setNewModules, m.key)}
                      />
                      <span>{m.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createUserMutation.isPending}
                className="px-5 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                {createUserMutation.isPending ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Edit User & Module Access */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditingUser(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              updateUserMutation.mutate();
            }}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Sliders className="w-4 h-4 text-brand-600" /> Edit Details & Module Permissions
              </h3>
              <span className="text-xs text-slate-500">{editingUser.email}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Full Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Timezone</label>
                <input
                  value={editTimezone}
                  onChange={(e) => setEditTimezone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Currency</label>
                <select
                  value={editCurrency}
                  onChange={(e) => setEditCurrency(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as 'USER' | 'ADMIN')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="USER">Standard User</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editVerified}
                    onChange={(e) => setEditVerified(e.target.checked)}
                  />
                  Email Verified
                </label>
              </div>
            </div>

            {editRole === 'USER' && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>Allowed Modules ({editModules.length}/{ALL_MODULES.length})</span>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setEditModules(ALL_MODULES.map((m) => m.key))}
                      className="text-brand-600 hover:underline"
                    >
                      Allow All
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModules(['dashboard'])}
                      className="text-slate-500 hover:underline"
                    >
                      Dashboard Only
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_MODULES.map((m) => (
                    <label
                      key={m.key}
                      className="flex items-center gap-2 text-xs p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editModules.includes(m.key)}
                        onChange={() => toggleModule(editModules, setEditModules, m.key)}
                      />
                      <span>{m.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updateUserMutation.isPending}
                className="px-5 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                {updateUserMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Reset User Password */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setResetTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const ev = evaluatePassword(resetPwd);
              if (!ev.isValid) {
                flash('err', ev.firstError || 'Password does not meet complexity rules.');
                return;
              }
              if (resetPwd !== resetConfirmPwd) {
                flash('err', 'Passwords do not match.');
                return;
              }
              resetPasswordMutation.mutate();
            }}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-bold text-lg">Reset User Password</h3>
            <p className="text-xs text-slate-500">
              Set a new password for <strong>{resetTarget.name}</strong> ({resetTarget.email}). Existing active refresh sessions will be revoked immediately.
            </p>
            <PasswordInput
              label="New Password (8–16 chars)"
              value={resetPwd}
              onChange={setResetPwd}
              showRules
              placeholder="8–16 chars with upper, lower, number & sign"
            />
            <ConfirmPasswordInput
              password={resetPwd}
              confirmValue={resetConfirmPwd}
              onChange={setResetConfirmPwd}
              label="Confirm New Password"
            />
            <div className="flex justify-between items-center pt-1">
              <button
                type="button"
                onClick={() => {
                  const gen = `Kendra#${Math.floor(10 + Math.random() * 89)}aZ`;
                  setResetPwd(gen);
                  setResetConfirmPwd(gen);
                }}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                Generate Strong Password
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="px-5 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
                >
                  {resetPasswordMutation.isPending ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
