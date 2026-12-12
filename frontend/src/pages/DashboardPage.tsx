import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  Check,
  Flame,
  Clock,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  CalendarClock,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatRelativeDate, formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface TaskSummary {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueAt: string | null;
  goal?: { id: string; title: string } | null;
}

interface HabitSummary {
  id: string;
  title: string;
  stats: { currentStreak: number; completionRate: number; todayStatus: 'DONE' | 'REST' | 'SKIPPED' | null };
}

interface ReminderSummary {
  id: string;
  title: string;
  amount: number | null;
  remindAt: string;
  refType: string;
}

interface DashboardData {
  date: string;
  topPriorities: TaskSummary[];
  topPriorityProgress: { done: number; total: number };
  dueTasks: TaskSummary[];
  habitsDue: HabitSummary[];
  upcomingReminders: ReminderSummary[];
  counts: { openTasks: number; dueHabits: number; expiringDocs: number; unreadNotifications: number };
  lifeScore: {
    overall: number;
    deltaVsLastWeek: number | null;
    weights: { health: number; money: number; focus: number; relationships: number; growth: number };
    domains: { health: number; money: number; focus: number; relationships: number; growth: number };
  };
  briefing: {
    greeting: string;
    risks: string[];
    suggestedAction: string;
    actionCta?: { text: string; ctaLabel: string; route: string };
    insights: Array<{ id: string; type: string; text: string }>;
  };
}

const DOMAIN_ROUTES: Record<string, string> = {
  health: '/health',
  money: '/finance',
  focus: '/tasks',
  relationships: '/journal',
  growth: '/goals',
};

export function DashboardPage() {
  const { user, showToast } = useAppStore();
  const qc = useQueryClient();
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-today'],
    queryFn: () => apiFetch<DashboardData>('/dashboard/today'),
  });

  const toggleTask = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'TODO' }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['dashboard-today'] });
      const prev = qc.getQueryData<DashboardData>(['dashboard-today']);
      if (prev && status === 'DONE') {
        const wasTop = prev.topPriorities.some((t) => t.id === id);
        qc.setQueryData<DashboardData>(['dashboard-today'], {
          ...prev,
          topPriorities: prev.topPriorities.filter((t) => t.id !== id),
          dueTasks: prev.dueTasks.filter((t) => t.id !== id),
          topPriorityProgress: wasTop
            ? { ...prev.topPriorityProgress, done: prev.topPriorityProgress.done + 1 }
            : prev.topPriorityProgress,
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(['dashboard-today'], ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['goals'] });
    },
  });

  const handleCompleteTask = (task: TaskSummary) => {
    toggleTask.mutate(
      { id: task.id, status: 'DONE' },
      {
        onSuccess: () => {
          showToast(`Completed "${task.title}"`, () => {
            toggleTask.mutate({ id: task.id, status: 'TODO' });
          });
        },
      }
    );
  };

  const checkInHabit = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'REST' | 'SKIPPED' }) =>
      apiFetch(`/habits/${id}/check-in`, { method: 'POST', body: JSON.stringify({ status }) }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['dashboard-today'] });
      const prev = qc.getQueryData<DashboardData>(['dashboard-today']);
      if (prev) {
        qc.setQueryData<DashboardData>(['dashboard-today'], {
          ...prev,
          habitsDue: prev.habitsDue.map((h) =>
            h.id === id
              ? {
                  ...h,
                  stats: {
                    ...h.stats,
                    todayStatus: status,
                    currentStreak:
                      status === 'DONE' && h.stats.todayStatus !== 'DONE'
                        ? h.stats.currentStreak + 1
                        : h.stats.currentStreak,
                  },
                }
              : h
          ),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(['dashboard-today'], ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
      qc.invalidateQueries({ queryKey: ['habits'] });
      qc.invalidateQueries({ queryKey: ['goals'] });
    },
  });

  const handleHabitCheckIn = (habit: HabitSummary, nextStatus: 'DONE' | 'REST') => {
    const prevStatus = habit.stats.todayStatus;
    checkInHabit.mutate(
      { id: habit.id, status: nextStatus },
      {
        onSuccess: () => {
          showToast(
            `${nextStatus === 'DONE' ? 'Checked in' : 'Logged rest day'} for "${habit.title}"`,
            () => {
              checkInHabit.mutate({
                id: habit.id,
                status: prevStatus === 'DONE' || prevStatus === 'REST' ? prevStatus : 'SKIPPED',
              });
            }
          );
        },
      }
    );
  };

  const completeReminder = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}/complete`, { method: 'POST' }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['dashboard-today'] });
      const prev = qc.getQueryData<DashboardData>(['dashboard-today']);
      if (prev) {
        qc.setQueryData<DashboardData>(['dashboard-today'], {
          ...prev,
          upcomingReminders: prev.upcomingReminders.filter((r) => r.id !== id),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(['dashboard-today'], ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['dashboard-today'] }),
  });

  const reopenReminder = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}/reopen`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboard-today'] }),
  });

  const handleMarkReminderPaid = (r: ReminderSummary) => {
    completeReminder.mutate(r.id, {
      onSuccess: () => {
        showToast(
          r.refType === 'BILL' ? `Marked "${r.title}" paid` : `Completed "${r.title}"`,
          () => reopenReminder.mutate(r.id)
        );
      },
    });
  };

  if (isLoading || !data) {
    return (
      <div className="space-y-5 animate-pulse" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  const domains = Object.entries(data.lifeScore.domains) as Array<
    [keyof DashboardData['lifeScore']['domains'], number]
  >;
  const lowestDomain = [...domains].sort((a, b) => a[1] - b[1])[0];
  const primaryRisk =
    data.briefing.risks[0] ||
    (lowestDomain && lowestDomain[1] < 55
      ? `${lowestDomain[0].charAt(0).toUpperCase() + lowestDomain[0].slice(1)} score is ${lowestDomain[1]}/100`
      : 'No urgent risks flagged today');

  const delta = data.lifeScore.deltaVsLastWeek;

  return (
    <div className="space-y-5">
      {/* Top Row: Compact Daily Briefing + Life Score */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Compact Briefing Card */}
        <section
          aria-label="Daily Briefing"
          className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white p-5 shadow-sm flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium bg-white/15 px-2.5 py-0.5 rounded-full mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Daily Briefing · {formatShortDate(data.date)}</span>
              </div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">
                {data.briefing.greeting}
              </h1>
            </div>

            {data.briefing.actionCta && (
              <Link
                to={data.briefing.actionCta.route}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-brand-700 hover:bg-indigo-50 text-xs font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>{data.briefing.actionCta.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          {/* 3-Item Briefing Strip (Top Priority, Key Risk, Next Action) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-indigo-100">
                Top Priority
              </div>
              <div className="text-sm font-medium mt-1 line-clamp-2">
                {data.topPriorities[0]?.title || 'No priority pinned yet'}
              </div>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Watchlist
              </div>
              <div className="text-sm font-medium mt-1 line-clamp-2">{primaryRisk}</div>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
                Suggested Action
              </div>
              <div className="text-sm font-medium mt-1 line-clamp-2">
                {data.briefing.suggestedAction}
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100">
            <span>{data.briefing.insights[0]?.text}</span>
            <Link
              to="/insights"
              className="inline-flex items-center gap-1 font-semibold text-white hover:underline shrink-0"
            >
              All insights <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* Life Score Card */}
        <section
          aria-label="Life Score"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-semibold text-base">Life Score</h2>
                <button
                  type="button"
                  onClick={() => setScoreInfoOpen((v) => !v)}
                  aria-label="How Life Score is calculated"
                  aria-expanded={scoreInfoOpen}
                  className="p-0.5 rounded text-slate-500 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Weighted index</span>
                {delta !== null ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-semibold ${
                      delta > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : delta < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {delta > 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : delta < 0 ? (
                      <TrendingDown className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                    {delta > 0 ? `+${delta}` : delta} vs last wk
                  </span>
                ) : (
                  <span className="text-slate-600 dark:text-slate-400">· Baseline</span>
                )}
              </div>
            </div>

            <div className="w-14 h-14 rounded-full bg-brand-50 dark:bg-brand-950 border-4 border-brand-600 flex items-center justify-center font-bold text-lg text-brand-700 dark:text-brand-200 shrink-0">
              {data.lifeScore.overall}
            </div>
          </div>

          {scoreInfoOpen && (
            <div className="mb-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
              Computed as the weighted average of Health ({data.lifeScore.weights.health}%), Money (
              {data.lifeScore.weights.money}%), Focus ({data.lifeScore.weights.focus}%),
              Relationships ({data.lifeScore.weights.relationships}%), and Growth (
              {data.lifeScore.weights.growth}%). Configurable in Settings.
            </div>
          )}

          <div className="space-y-2.5">
            {domains.map(([key, val]) => {
              const weight = data.lifeScore.weights[key];
              const isLow = val < 50;
              const barColor = isLow
                ? 'bg-amber-500'
                : val >= 75
                  ? 'bg-emerald-600'
                  : 'bg-brand-600';
              return (
                <div key={key}>
                  <div className="flex items-center justify-between text-xs mb-1 gap-2">
                    <span className="flex items-center gap-1.5 capitalize font-medium text-slate-700 dark:text-slate-200">
                      <span>{key}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        ({weight}%)
                      </span>
                      {isLow && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 font-semibold">
                          <AlertTriangle className="w-3 h-3" /> Low
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      {isLow && (
                        <Link
                          to={DOMAIN_ROUTES[key]}
                          className="text-brand-700 dark:text-brand-300 hover:underline font-medium"
                        >
                          Improve →
                        </Link>
                      )}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {val}/100
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${val}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Row: 3 Equal-Height Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Card 1: Top 3 Priorities & Open Tasks */}
        <section
          aria-label="Priorities and Tasks"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-base">Top Priorities</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200">
                  {data.topPriorityProgress.done}/{data.topPriorityProgress.total} done
                </span>
              </div>
              <Link
                to="/tasks"
                className="text-xs font-medium text-brand-700 dark:text-brand-300 hover:underline"
              >
                Manage
              </Link>
            </div>

            {data.topPriorities.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-1.5">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {data.topPriorityProgress.done > 0
                    ? 'All pinned priorities completed for today!'
                    : 'No priorities pinned today.'}
                </p>
                <Link
                  to="/tasks"
                  className="inline-block text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline"
                >
                  Star up to 3 priorities →
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {data.topPriorities.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-900"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{t.title}</div>
                      {t.goal && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                          Goal: {t.goal.title}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCompleteTask(t)}
                      aria-label={`Complete priority task "${t.title}"`}
                      title="Mark complete"
                      className="w-9 h-9 rounded-full border-2 border-brand-600 text-brand-600 hover:bg-brand-600 hover:text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Other Open Tasks ({data.dueTasks.length})
              </div>
              {data.dueTasks.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400 py-2">
                  No other open tasks right now.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {data.dueTasks.slice(0, 4).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="min-w-0">
                        <div className="text-sm truncate">{t.title}</div>
                        {t.dueAt && (
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            Due {formatShortDate(t.dueAt)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(t)}
                        aria-label={`Complete task "${t.title}"`}
                        title="Mark complete"
                        className="w-9 h-9 rounded-full border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-brand-600 hover:bg-brand-600 hover:text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Card 2: Habits Check-In */}
        <section
          aria-label="Habits Check-In"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Habits Check-In</h2>
              <Link
                to="/habits"
                className="text-xs font-medium text-brand-700 dark:text-brand-300 hover:underline"
              >
                Heatmap
              </Link>
            </div>

            {data.habitsDue.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  No active habits yet. Build steady routines without streak guilt.
                </p>
                <Link
                  to="/habits"
                  className="inline-block text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline"
                >
                  Create your first habit →
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {data.habitsDue.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{h.title}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 mt-0.5">
                        {h.stats.currentStreak > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                            <Flame className="w-3.5 h-3.5" /> {h.stats.currentStreak}d
                          </span>
                        ) : (
                          <span>No streak yet</span>
                        )}
                        <span>· {h.stats.completionRate}% rate</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleHabitCheckIn(h, 'DONE')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                          h.stats.todayStatus === 'DONE'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950'
                        }`}
                      >
                        {h.stats.todayStatus === 'DONE' ? 'Done' : 'Check in'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHabitCheckIn(h, 'REST')}
                        title="Log a rest day without breaking your streak"
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                          h.stats.todayStatus === 'REST'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950'
                        }`}
                      >
                        Rest
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Card 3: Actionable Reminders */}
        <section
          aria-label="Upcoming Reminders"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Upcoming Reminders</h2>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Next 7 days
              </span>
            </div>

            {data.upcomingReminders.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  All caught up — no reminders due in the next 7 days.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.upcomingReminders.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CalendarClock className="w-4 h-4 text-brand-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{r.title}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-1.5 mt-0.5">
                          {r.amount !== null && (
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatCurrency(r.amount, user?.currency, user?.locale)}
                            </span>
                          )}
                          <span>· {formatRelativeDate(r.remindAt)}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            ({formatShortDate(r.remindAt)})
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMarkReminderPaid(r)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-brand-500 text-xs font-medium text-slate-800 dark:text-slate-100 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      {r.refType === 'BILL' ? 'Mark paid' : 'Done'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
