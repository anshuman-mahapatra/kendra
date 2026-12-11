import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, CheckCircle2, Flame, Clock, AlertTriangle, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';

interface DashboardData {
  date: string;
  topPriorities: Array<{ id: string; title: string; priority: string; goal?: { title: string } | null }>;
  dueTasks: Array<{ id: string; title: string; priority: string; status: string; dueAt: string | null }>;
  habitsDue: Array<{
    id: string;
    title: string;
    stats: { currentStreak: number; completionRate: number; todayStatus: string | null };
  }>;
  upcomingReminders: Array<{ id: string; title: string; remindAt: string; refType: string }>;
  lifeScore: {
    overall: number;
    domains: { health: number; money: number; focus: number; relationships: number; growth: number };
  };
  briefing: {
    greeting: string;
    risks: string[];
    suggestedAction: string;
    insights: Array<{ id: string; type: string; text: string }>;
    wellnessNotice: string;
  };
}

export function DashboardPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-today'],
    queryFn: () => apiFetch<DashboardData>('/dashboard/today'),
  });

  const completeTask = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'DONE' }) }),
    onSuccess: () => qc.invalidateQueries(),
  });

  const checkInHabit = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'REST' }) =>
      apiFetch(`/habits/${id}/check-in`, { method: 'POST', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries(),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-64 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  const domains = Object.entries(data.lifeScore.domains);

  return (
    <div className="space-y-6">
      {/* Daily Briefing + Life Score Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium bg-white/15 px-2.5 py-1 rounded-full mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Daily Briefing · {formatShortDate(data.date)}
            </div>
            <h1 className="text-2xl font-bold">{data.briefing.greeting}</h1>
            <p className="mt-2 text-indigo-100 text-sm">{data.briefing.suggestedAction}</p>

            {data.briefing.risks.length > 0 && (
              <div className="mt-4 space-y-1.5">
                {data.briefing.risks.map((risk, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 text-xs bg-amber-400/20 border border-amber-300/30 rounded-lg px-3 py-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-200" />
                    <span>{risk}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100">
            <span>{data.briefing.insights[0]?.text}</span>
            <Link to="/insights" className="inline-flex items-center gap-1 font-semibold text-white hover:underline">
              All insights <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Life Score Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-base">Life Score</h2>
              <p className="text-xs text-slate-500">5-domain weighted index</p>
            </div>
            <div className="w-14 h-14 rounded-full bg-brand-50 dark:bg-brand-950 border-4 border-brand-600 flex items-center justify-center font-bold text-lg text-brand-700 dark:text-brand-200">
              {data.lifeScore.overall}
            </div>
          </div>

          <div className="space-y-2.5">
            {domains.map(([key, val]) => (
              <div key={key}>
                <div className="flex justify-between text-xs mb-1 capitalize">
                  <span className="text-slate-600 dark:text-slate-400">{key}</span>
                  <span className="font-semibold">{val}/100</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all"
                    style={{ width: `${val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main 3 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top 3 Priorities & Open Tasks */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Today's Top 3 Priorities</h2>
            <Link to="/tasks" className="text-xs text-brand-600 hover:underline">
              Manage
            </Link>
          </div>

          {data.topPriorities.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              No top priorities pinned. Star up to 3 tasks in Tasks to focus your day.
            </p>
          ) : (
            <div className="space-y-2">
              {data.topPriorities.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-brand-50/50 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-900"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{t.title}</div>
                    {t.goal && <div className="text-[11px] text-slate-500">Goal: {t.goal.title}</div>}
                  </div>
                  <button
                    onClick={() => completeTask.mutate(t.id)}
                    className="p-1.5 rounded-lg text-brand-600 hover:bg-brand-100 dark:hover:bg-brand-900"
                    title="Complete task"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-500 mb-2">Due / Open Tasks ({data.dueTasks.length})</div>
            <div className="space-y-1.5">
              {data.dueTasks.slice(0, 4).map((t) => (
                <div key={t.id} className="flex items-center justify-between text-sm py-1">
                  <span className="truncate pr-2">{t.title}</span>
                  <button
                    onClick={() => completeTask.mutate(t.id)}
                    className="text-xs px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Done
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Habits Due Today */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Habits Check-In</h2>
            <Link to="/habits" className="text-xs text-brand-600 hover:underline">
              Heatmap
            </Link>
          </div>

          {data.habitsDue.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No habits yet. Create one in Habits.</p>
          ) : (
            <div className="space-y-3">
              {data.habitsDue.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{h.title}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Flame className="w-3.5 h-3.5" /> {h.stats.currentStreak}d
                      </span>
                      <span>{h.stats.completionRate}% rate</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => checkInHabit.mutate({ id: h.id, status: 'DONE' })}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                        h.stats.todayStatus === 'DONE'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50'
                      }`}
                    >
                      {h.stats.todayStatus === 'DONE' ? 'Done' : 'Check in'}
                    </button>
                    <button
                      onClick={() => checkInHabit.mutate({ id: h.id, status: 'REST' })}
                      className={`px-2 py-1 rounded-lg text-xs ${
                        h.stats.todayStatus === 'REST'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                      title="Rest day (keeps streak)"
                    >
                      Rest
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Reminders & Cross-Domain Snapshot */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Upcoming Reminders</h2>
            <Link to="/review" className="text-xs text-brand-600 hover:underline">
              Weekly Review
            </Link>
          </div>

          {data.upcomingReminders.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No upcoming reminders in the next 7 days.</p>
          ) : (
            <div className="space-y-2.5">
              {data.upcomingReminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                >
                  <Clock className="w-4 h-4 text-brand-600 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{r.title}</div>
                    <div className="text-xs text-slate-500">
                      {r.refType} · {formatShortDate(r.remindAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
            {data.briefing.wellnessNotice}
          </div>
        </div>
      </div>
    </div>
  );
}
