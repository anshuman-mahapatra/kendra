import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2, Mail } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE, apiFetch } from '../lib/api';
import { useAppStore, ThemeMode } from '../store/useAppStore';

interface MeResponse {
  id: string;
  email: string;
  name: string;
  timezone: string;
  currency: string;
  locale: string;
  emailVerifiedAt: string | null;
  settings: {
    theme: ThemeMode;
    quietHoursStart: string | null;
    quietHoursEnd: string | null;
    notifyEmail: boolean;
    notifyPush: boolean;
    notifyInApp: boolean;
    aiEnabled: boolean;
    lifeScoreWeights: {
      health: number;
      money: number;
      focus: number;
      relationships: number;
      growth: number;
    };
  };
}

export function SettingsPage() {
  const { accessToken, setUser, setTheme, logout } = useAppStore();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/me'),
  });

  const { data: outbox = [] } = useQuery({
    queryKey: ['dev-outbox', me?.email],
    queryFn: () =>
      apiFetch<Array<{ id: string; to: string; subject: string; text: string; sentAt: string }>>(
        `/auth/dev-outbox?email=${encodeURIComponent(me?.email || '')}`
      ),
    enabled: Boolean(me?.email),
  });

  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [themeVal, setThemeVal] = useState<ThemeMode>('system');
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [saved, setSaved] = useState(false);

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ changed: boolean; accessToken: string; refreshToken: string }>(
        '/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      ),
    onSuccess: (res) => {
      useAppStore.getState().setTokens(res.accessToken, res.refreshToken);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwErr('');
      setPwMsg('Password updated cleanly! Other sessions were signed out.');
    },
    onError: (e: Error) => {
      setPwMsg('');
      setPwErr(e.message);
    },
  });

  useEffect(() => {
    if (me) {
      setName(me.name);
      setCurrency(me.currency);
      setTimezone(me.timezone);
      setThemeVal(me.settings?.theme || 'system');
      setQuietStart(me.settings?.quietHoursStart || '22:00');
      setQuietEnd(me.settings?.quietHoursEnd || '07:00');
      setNotifyEmail(me.settings?.notifyEmail ?? true);
    }
  }, [me]);

  const updateProfile = useMutation({
    mutationFn: () =>
      apiFetch<MeResponse>('/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          currency,
          timezone,
          theme: themeVal,
          quietHoursStart: quietStart,
          quietHoursEnd: quietEnd,
          notifyEmail,
        }),
      }),
    onSuccess: (updated) => {
      setUser({
        id: updated.id,
        email: updated.email,
        name: updated.name,
        timezone: updated.timezone,
        currency: updated.currency,
        locale: updated.locale,
        emailVerifiedAt: updated.emailVerifiedAt,
      });
      setTheme(themeVal);
      setSaved(true);
      qc.invalidateQueries();
    },
  });

  const exportData = async (format: 'json' | 'csv') => {
    const res = await fetch(`${API_BASE}/me/export?format=${format}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kendra-export.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const deleteAccount = async () => {
    if (!window.confirm('Permanently delete your account and all Kendra data? This cannot be undone.')) {
      return;
    }
    await apiFetch('/me', { method: 'DELETE' });
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">Profile, Privacy & Settings</h1>
        <p className="text-sm text-slate-500">
          Manage currency, quiet hours, notifications, data export, and account deletion.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateProfile.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Full Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Timezone</label>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Theme</label>
            <select
              value={themeVal}
              onChange={(e) => setThemeVal(e.target.value as ThemeMode)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Quiet Hours Start</label>
            <input
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Quiet Hours End</label>
            <input
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={notifyEmail}
            onChange={(e) => setNotifyEmail(e.target.checked)}
          />
          Receive email notifications (respecting quiet hours)
        </label>

        {saved && <p className="text-xs text-emerald-600">Settings saved!</p>}

        <button className="px-5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">
          Save Settings
        </button>
      </form>

      {/* Change Password */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (newPassword !== confirmPassword) {
            setPwErr('New passwords do not match');
            return;
          }
          changePasswordMutation.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <h2 className="font-semibold">Change Password</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            required
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <input
            required
            minLength={8}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <input
            required
            minLength={8}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        {pwMsg && <p className="text-xs text-emerald-600 font-medium">{pwMsg}</p>}
        {pwErr && <p className="text-xs text-rose-600 font-medium">{pwErr}</p>}
        <button
          type="submit"
          disabled={changePasswordMutation.isPending}
          className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-brand-600 text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {changePasswordMutation.isPending ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* Data Export & Deletion (FR-AUTH-06) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="font-semibold">Privacy & Data Control</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => exportData('json')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" /> Export All Data (JSON)
          </button>
          <button
            onClick={() => exportData('csv')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" /> Export Summary (CSV)
          </button>
          <button
            onClick={deleteAccount}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium ml-auto"
          >
            <Trash2 className="w-4 h-4" /> Delete Account
          </button>
        </div>
      </div>

      {/* Local Dev Outbox */}
      {outbox.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h2 className="font-semibold flex items-center gap-2">
            <Mail className="w-4 h-4 text-brand-600" /> Local Email Outbox (Dev Mode)
          </h2>
          {outbox.map((mail) => (
            <div key={mail.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <div className="font-semibold">{mail.subject}</div>
              <div className="text-slate-500">{mail.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
