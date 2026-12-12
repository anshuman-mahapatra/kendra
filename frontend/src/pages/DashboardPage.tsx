import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import {
  Sparkles,
  Check,
  Flame,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  CalendarClock,
  Clock,
  Play,
  Plus,
  Briefcase,
  User,
  Calendar,
  Target,
  Wallet,
  BookLock,
  Inbox,
  Timer,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatRelativeDate, formatShortDate, todayISO } from '../lib/format';
import { useAppStore, WorkspaceScope } from '../store/useAppStore';
import { ReminderCalendarModal } from '../components/ReminderCalendarModal';

interface TaskSummary {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueAt: string | null;
  scheduledTime: string | null;
  estimatedMinutes: number | null;
  workspace: string;
  goal?: { id: string; title: string } | null;
}

interface HabitSummary {
  id: string;
  title: string;
  stats: {
    currentStreak: number;
    bestStreak: number;
    completionRate: number;
    todayStatus: 'DONE' | 'REST' | 'SKIPPED' | null;
    weeklyDoneCount: number;
    last7Days: Array<{ date: string; dayLabel: string; status: 'DONE' | 'REST' | 'SKIPPED' | null }>;
  };
}

interface ReminderSummary {
  id: string;
  title: string;
  amount: number | null;
  remindAt: string;
  refType: string;
}

interface UpNextItem {
  id: string;
  kind: 'EVENT' | 'TASK';
  time: string;
  endTime: string | null;
  title: string;
  workspace: string;
  category: string;
  taskId: string | null;
}

interface DashboardData {
  date: string;
  workspace: string;
  topPriorities: TaskSummary[];
  topPriorityProgress: { done: number; total: number };
  dueTasks: TaskSummary[];
  habitsDue: HabitSummary[];
  upcomingReminders: ReminderSummary[];
  sevenDayAgenda: Array<{ date: string; dayShort: string; dayNum: number; count: number }>;
  upNext: UpNextItem[];
  counts: {
    openTasks: number;
    dueHabits: number;
    expiringDocs: number;
    inboxUntriaged: number;
    openIncidents: number;
    todayFocusMinutes: number;
    unreadNotifications: number;
  };
  lifeScore: {
    overall: number;
    previousOverall: number | null;
    deltaVsLastWeek: number | null;
    weights: { health: number; money: number; focus: number; relationships: number; growth: number };
    domains: { health: number; money: number; focus: number; relationships: number; growth: number };
    domainDeltas: {
      health: number | null;
      money: number | null;
      focus: number | null;
      relationships: number | null;
      growth: number | null;
    };
    monthlyTrend: Array<{ label: string; score: number }>;
    lastUpdatedAt: string;
    dataCompleteness: {
      activeDomains: number;
      totalDomains: number;
      pct: number;
      missingDomains: string[];
      baselineDaysLogged: number;
      daysNeededForDelta: number;
    };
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

const PRIORITY_STYLE: Record<string, string> = {
  URGENT: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  HIGH: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  MEDIUM: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  LOW: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

export function DashboardPage() {
  const isNativeApk = Capacitor.isNativePlatform();
  const { user, activeWorkspace, setActiveWorkspace, showToast } = useAppStore();
  const qc = useQueryClient();
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);
  const [addingEvent, setAddingEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evTime, setEvTime] = useState('16:00');
  const [evWorkspace, setEvWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');

  // Upcoming Reminders interactive date filter, quick add for any date & multi-year calendar
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedRemDate, setSelectedRemDate] = useState<string | null>(null);
  const [addingRem, setAddingRem] = useState(false);
  const [remKind, setRemKind] = useState<'REMINDER' | 'TASK' | 'EVENT'>('REMINDER');
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(todayISO());
  const [remTime, setRemTime] = useState('09:30');
  const [remAmount, setRemAmount] = useState('');
  const [remPriority, setRemPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');

  const queryKey = ['dashboard-today', activeWorkspace];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => apiFetch<DashboardData>(`/dashboard/today?workspace=${activeWorkspace}`),
  });

  const toggleTask = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'TODO' }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<DashboardData>(queryKey);
      if (prev && status === 'DONE') {
        const wasTop = prev.topPriorities.some((t) => t.id === id);
        qc.setQueryData<DashboardData>(queryKey, {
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
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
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
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<DashboardData>(queryKey);
      if (prev) {
        qc.setQueryData<DashboardData>(queryKey, {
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
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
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
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<DashboardData>(queryKey);
      if (prev) {
        qc.setQueryData<DashboardData>(queryKey, {
          ...prev,
          upcomingReminders: prev.upcomingReminders.filter((r) => r.id !== id),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['dashboard-today'] }),
  });

  const reopenReminder = useMutation({
    mutationFn: (id: string) => apiFetch(`/reminders/${id}/reopen`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboard-today'] }),
  });

  const addAgendaEvent = useMutation({
    mutationFn: () =>
      apiFetch('/agenda-events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          eventDate: todayISO(),
          startTime: evTime,
          workspace: evWorkspace,
        }),
      }),
    onSuccess: () => {
      setEvTitle('');
      setAddingEvent(false);
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const addDatedEntry = useMutation({
    mutationFn: async () => {
      if (remKind === 'REMINDER') {
        return apiFetch('/reminders', {
          method: 'POST',
          body: JSON.stringify({
            title: remTitle,
            remindAt: `${remDate}T${remTime || '09:00'}:00.000Z`,
            refType: remAmount ? 'BILL' : 'CUSTOM',
            amount: remAmount ? Number(remAmount) : null,
            channel: 'BOTH',
          }),
        });
      }
      if (remKind === 'TASK') {
        return apiFetch('/tasks', {
          method: 'POST',
          body: JSON.stringify({
            title: remTitle,
            dueAt: `${remDate}T18:00:00.000Z`,
            scheduledTime: remTime || undefined,
            priority: remPriority,
            workspace: activeWorkspace === 'PROFESSIONAL' ? 'PROFESSIONAL' : 'PERSONAL',
          }),
        });
      }
      return apiFetch('/agenda-events', {
        method: 'POST',
        body: JSON.stringify({
          title: remTitle,
          eventDate: remDate,
          startTime: remTime || '09:30',
          workspace: activeWorkspace === 'PROFESSIONAL' ? 'PROFESSIONAL' : 'PERSONAL',
          category: 'Scheduled',
        }),
      });
    },
    onSuccess: () => {
      setRemTitle('');
      setRemAmount('');
      setAddingRem(false);
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
      qc.invalidateQueries({ queryKey: ['calendar-range'] });
      qc.invalidateQueries({ queryKey: ['tasks'] });
      showToast(`Scheduled for ${remDate}`);
    },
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
          <div className="lg:col-span-2 h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-40 rounded-2xl bg-slate-200 dark:bg-slate-800" />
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
      ? `${lowestDomain[0].charAt(0).toUpperCase() + lowestDomain[0].slice(1)} at ${lowestDomain[1]}/100`
      : 'No urgent risks flagged today');

  const topTask = data.topPriorities[0];
  const delta = data.lifeScore.deltaVsLastWeek;
  const completeness = data.lifeScore.dataCompleteness;

  return (
    <div className="space-y-5">
      {/* Top Row: Compact Briefing (~20% shorter) + Historical Life Score */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* A. Compact Daily Briefing */}
        <section
          aria-label="Daily Briefing"
          className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white px-5 py-4 shadow-sm flex flex-col justify-between gap-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-100">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Sparkles className="w-3.5 h-3.5" /> {formatShortDate(data.date)}
                </span>
                <span>·</span>
                <span>
                  Focus today: {Math.floor(data.counts.todayFocusMinutes / 60)}h{' '}
                  {data.counts.todayFocusMinutes % 60}m
                </span>
              </div>
              <h1 className="text-xl font-semibold tracking-tight mt-0.5">
                {data.briefing.greeting}
              </h1>
              <p className="text-xs text-indigo-100 mt-0.5">
                Today&apos;s focus: {data.briefing.suggestedAction}
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-white/15 p-1 rounded-xl">
              {(['ALL', 'PERSONAL', 'PROFESSIONAL'] as WorkspaceScope[]).map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => setActiveWorkspace(ws)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    activeWorkspace === ws
                      ? 'bg-white text-brand-700'
                      : 'text-indigo-100 hover:bg-white/10'
                  }`}
                >
                  {ws === 'ALL' ? 'All' : ws === 'PERSONAL' ? 'Personal' : 'Work'}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Compact Info Cards (Top Priority is clickable!) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Link
              to={topTask ? `/tasks?highlight=${topTask.id}` : '/tasks'}
              className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-3 py-2.5 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <div className="text-xs font-medium text-indigo-100 flex items-center justify-between">
                <span>Top Priority</span>
                <ArrowRight className="w-3 h-3" />
              </div>
              <div className="text-sm font-medium mt-0.5 line-clamp-1">
                {topTask?.title || 'Pin a priority'}
              </div>
            </Link>

            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5">
              <div className="text-xs font-medium text-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Watchlist
              </div>
              <div className="text-sm font-medium mt-0.5 line-clamp-1">{primaryRisk}</div>
            </div>

            <Link
              to={topTask ? `/focus?taskId=${topTask.id}` : data.briefing.actionCta?.route || '/focus'}
              className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-3 py-2.5 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <div className="text-xs font-medium text-emerald-200 flex items-center justify-between">
                <span>Focus Session</span>
                <Play className="w-3 h-3 fill-current" />
              </div>
              <div className="text-sm font-medium mt-0.5 line-clamp-1">
                {topTask ? 'Launch 25m Pomodoro' : data.briefing.actionCta?.ctaLabel || 'Open Focus'}
              </div>
            </Link>
          </div>

          <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100">
            <span>
              {data.briefing.insights[0]?.text ||
                'Add your goals, tasks, habits, or health logs to build your daily picture.'}
            </span>
            <Link
              to="/insights"
              className="inline-flex items-center gap-1 font-medium text-white hover:underline shrink-0"
            >
              All insights <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* B. Life Score Card with Historical Context & Informative Baseline */}
        <section
          aria-label="Life Score"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-semibold text-base">Life Score</h2>
                <button
                  type="button"
                  onClick={() => setScoreInfoOpen((v) => !v)}
                  aria-label="Explain Life Score and baseline"
                  aria-expanded={scoreInfoOpen}
                  className="p-0.5 rounded text-slate-500 hover:text-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {delta !== null ? (
                  <>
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
                    {data.lifeScore.previousOverall !== null && (
                      <span>(Prev: {data.lifeScore.previousOverall})</span>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setScoreInfoOpen((v) => !v)}
                    className="underline decoration-dotted text-brand-700 dark:text-brand-300 font-medium"
                  >
                    {completeness.activeDomains === 0
                      ? 'Not calculated yet (0/5 domains)'
                      : `Baseline (${completeness.baselineDaysLogged}/${completeness.daysNeededForDelta}d)`}
                  </button>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Updated {formatShortDate(data.lifeScore.lastUpdatedAt)} · {completeness.activeDomains}/
                {completeness.totalDomains} domains ({completeness.pct}% data)
              </div>
            </div>

            <div className="w-14 h-14 rounded-full bg-brand-50 dark:bg-brand-950 border-4 border-brand-600 flex items-center justify-center font-bold text-lg text-brand-700 dark:text-brand-200 shrink-0">
              {data.lifeScore.overall}
            </div>
          </div>

          {scoreInfoOpen && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
              <p>
                <strong>What Baseline means:</strong> During your first 7 days of tracking (
                {completeness.baselineDaysLogged}/7 days logged), Kendra establishes your starting
                benchmark before calculating week-over-week deltas.
              </p>
              <p>
                <strong>How to improve:</strong> Log daily sleep &amp; mood, complete Top 3
                priorities, check in on habits, stay within category budgets, and update goal
                milestones.
              </p>
              {completeness.missingDomains.length > 0 && (
                <p className="text-amber-700 dark:text-amber-300">
                  Missing data: {completeness.missingDomains.join(', ')}.
                </p>
              )}
            </div>
          )}

          {/* Monthly 4-week sparkline trend */}
          {data.lifeScore.monthlyTrend.length > 0 && (
            <div className="flex items-end justify-between gap-2 pt-1 pb-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs text-slate-600 dark:text-slate-300">4-wk trend</span>
              <div className="flex items-end gap-2">
                {data.lifeScore.monthlyTrend.map((pt) => (
                  <div key={pt.label} className="flex flex-col items-center gap-0.5">
                    <div
                      className="w-5 rounded-t bg-brand-500/80 dark:bg-brand-400/80"
                      style={{ height: `${Math.max(8, Math.round(pt.score * 0.28))}px` }}
                      title={`${pt.label}: ${pt.score}`}
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">{pt.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {domains.map(([key, val]) => {
              const weight = data.lifeScore.weights[key];
              const domDelta = data.lifeScore.domainDeltas[key];
              const isLow = completeness.activeDomains > 0 && val > 0 && val < 50;
              const barColor =
                val === 0
                  ? 'bg-slate-300 dark:bg-slate-700'
                  : isLow
                    ? 'bg-amber-500'
                    : val >= 75
                      ? 'bg-emerald-600'
                      : 'bg-brand-600';
              return (
                <div key={key}>
                  <div className="flex items-center justify-between text-xs mb-0.5 gap-2">
                    <span className="flex items-center gap-1.5 capitalize font-medium text-slate-700 dark:text-slate-200">
                      <span>{key}</span>
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        ({weight}%)
                      </span>
                      {domDelta !== null && domDelta !== 0 && (
                        <span
                          className={
                            domDelta > 0
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-rose-700 dark:text-rose-400 font-medium'
                          }
                        >
                          {domDelta > 0 ? `+${domDelta}` : domDelta}
                        </span>
                      )}
                      {isLow && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 font-medium">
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
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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

      {/* Simpler, Clean Mobile Quick Access Grid for APK (without Up Next / Top Priorities / Habits Check-In / Upcoming Reminders) */}
      {isNativeApk ? (
        <section aria-label="Quick Modules" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base">Command Center Modules</h2>
            <span className="text-xs text-slate-500">Tap to open</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                to: '/tasks',
                title: 'Tasks & Priorities',
                stat: `${data.counts.openTasks} open`,
                icon: Target,
                tone: 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-200 border-brand-200/80 dark:border-brand-800',
              },
              {
                to: '/habits',
                title: 'Habits',
                stat: `${data.counts.dueHabits} due today`,
                icon: Flame,
                tone: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-200 border-amber-200/80 dark:border-amber-800',
              },
              {
                to: '/focus',
                title: 'Focus Mode',
                stat: `${data.counts.todayFocusMinutes}m today`,
                icon: Timer,
                tone: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-200 border-emerald-200/80 dark:border-emerald-800',
              },
              {
                to: '/inbox',
                title: 'Life Inbox',
                stat: `${data.counts.inboxUntriaged} to triage`,
                icon: Inbox,
                tone: 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-200 border-sky-200/80 dark:border-sky-800',
              },
              {
                to: '/finance',
                title: 'Finance',
                stat: 'Budgets & SIPs',
                icon: Wallet,
                tone: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 border-indigo-200/80 dark:border-indigo-800',
              },
              {
                to: '/journal',
                title: 'Journal',
                stat: 'Encrypted Vault',
                icon: BookLock,
                tone: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-200 border-violet-200/80 dark:border-violet-800',
              },
            ].map((tile) => {
              const TileIcon = tile.icon;
              return (
                <Link
                  key={tile.to}
                  to={tile.to}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 hover:border-brand-400 transition-colors shadow-sm"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${tile.tone}`}>
                    <TileIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm">{tile.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tile.stat}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : (
        <>
          {/* D. Up Next Agenda Timeline (Personal & Professional Workspace Boundaries) */}
          <section
            aria-label="Up Next Schedule"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-base">Up Next Today</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Combined chronological agenda across Personal &amp; Work boundaries
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddingEvent((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" /> Add to Schedule
          </button>
        </div>

        {addingEvent && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addAgendaEvent.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <input
              required
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event or time-blocked task..."
              className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            />
            <input
              required
              type="time"
              value={evTime}
              onChange={(e) => setEvTime(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            />
            <select
              value={evWorkspace}
              onChange={(e) => setEvWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm"
            >
              <option value="PERSONAL">Personal</option>
              <option value="PROFESSIONAL">Work / Professional</option>
            </select>
            <button className="rounded-lg bg-brand-600 text-white text-xs font-medium px-3 py-1.5">
              Save Event
            </button>
          </form>
        )}

        {data.upNext.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-300 py-2">
            Nothing scheduled for this workspace today. Add an agenda item or set a time on a task.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {data.upNext.map((item) => {
              const isWork = item.workspace === 'PROFESSIONAL';
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {item.time}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        isWork
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                      }`}
                    >
                      {isWork ? <Briefcase className="w-3 h-3" /> : <User className="w-3 h-3" />}
                      {isWork ? 'Work' : 'Personal'}
                    </span>
                  </div>
                  <div className="text-sm font-medium line-clamp-2">{item.title}</div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{item.category}</span>
                    {item.taskId && (
                      <Link
                        to={`/focus?taskId=${item.taskId}`}
                        className="text-brand-700 dark:text-brand-300 hover:underline font-medium"
                      >
                        Focus →
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* C. Bottom Row: 3 Equal-Height Cards with Rich Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Card 1: Top Priorities & Open Tasks (with due time, priority, estimated duration) */}
        <section
          aria-label="Priorities and Tasks"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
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
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-medium truncate">{t.title}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                            PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.MEDIUM
                          }`}
                        >
                          {t.priority}
                        </span>
                        {t.scheduledTime && <span>· {t.scheduledTime}</span>}
                        {t.estimatedMinutes && <span>· {t.estimatedMinutes}m</span>}
                        {!t.scheduledTime && t.dueAt && <span>· {formatShortDate(t.dueAt)}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        to={`/focus?taskId=${t.id}`}
                        aria-label={`Start focus mode for "${t.title}"`}
                        title="Start Focus Mode"
                        className="w-8 h-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-brand-600 flex items-center justify-center"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleCompleteTask(t)}
                        aria-label={`Complete priority task "${t.title}"`}
                        title="Mark complete"
                        className="w-9 h-9 rounded-full border-2 border-brand-600 text-brand-600 hover:bg-brand-600 hover:text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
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
                        <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap gap-1.5">
                          <span>{t.priority}</span>
                          {t.scheduledTime && <span>· {t.scheduledTime}</span>}
                          {t.estimatedMinutes && <span>· {t.estimatedMinutes}m</span>}
                          {t.dueAt && <span>· {formatShortDate(t.dueAt)}</span>}
                        </div>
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

        {/* Card 2: Habits Check-In (with 7-day weekly calendar & streak history) */}
        <section
          aria-label="Habits Check-In"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Habits Check-In</h2>
              <Link
                to="/habits"
                className="text-xs font-medium text-brand-700 dark:text-brand-300 hover:underline"
              >
                Full Heatmap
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
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{h.title}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2 mt-0.5">
                          {h.stats.currentStreak > 0 ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                              <Flame className="w-3.5 h-3.5" /> {h.stats.currentStreak}d
                            </span>
                          ) : (
                            <span>No streak yet</span>
                          )}
                          <span>· Best: {h.stats.bestStreak}d</span>
                          <span>· {h.stats.weeklyDoneCount}/7 this wk</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleHabitCheckIn(h, 'DONE')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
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

                    {/* Small 7-day weekly calendar */}
                    <div className="grid grid-cols-7 gap-1 pt-1">
                      {h.stats.last7Days.map((d) => {
                        const cls =
                          d.status === 'DONE'
                            ? 'bg-emerald-500 text-white'
                            : d.status === 'REST'
                              ? 'bg-sky-500 text-white'
                              : d.status === 'SKIPPED'
                                ? 'bg-rose-300 text-rose-950'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
                        return (
                          <div
                            key={d.date}
                            title={`${d.date}: ${d.status || 'Pending'}`}
                            className={`py-1 rounded text-center text-[11px] font-medium ${cls}`}
                          >
                            {d.dayLabel}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Card 3: Upcoming Reminders with 7-Day Strip + Any-Date Add + Year / 3-Year Calendar */}
        <section
          aria-label="Upcoming Reminders"
          className="h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-base">Upcoming Reminders</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRemDate(selectedRemDate || todayISO());
                    setAddingRem((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-200 text-xs font-medium hover:bg-brand-100 dark:hover:bg-brand-900/60"
                >
                  <Calendar className="w-3.5 h-3.5" /> Calendar
                </button>
              </div>
            </div>

            {addingRem && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addDatedEntry.mutate();
                }}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
              >
                <div className="grid grid-cols-3 gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700">
                  {(['REMINDER', 'TASK', 'EVENT'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setRemKind(k)}
                      className={`py-1 rounded font-medium ${
                        remKind === k ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {k === 'REMINDER' ? 'Reminder' : k === 'TASK' ? 'Task' : 'Event'}
                    </button>
                  ))}
                </div>
                <input
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder={`New ${remKind.toLowerCase()} title...`}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="date"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2">
                  {remKind === 'REMINDER' && (
                    <input
                      type="number"
                      step="0.01"
                      value={remAmount}
                      onChange={(e) => setRemAmount(e.target.value)}
                      placeholder="Amount (optional)"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                  )}
                  {remKind === 'TASK' && (
                    <select
                      value={remPriority}
                      onChange={(e) =>
                        setRemPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT')
                      }
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={addDatedEntry.isPending}
                    className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold ml-auto"
                  >
                    {addDatedEntry.isPending ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            )}

            {/* Interactive 7-day mini agenda strip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {selectedRemDate ? `Showing ${selectedRemDate}` : 'Click a day to filter or view calendar'}
                </span>
                {selectedRemDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedRemDate(null)}
                    className="text-brand-600 dark:text-brand-300 hover:underline font-medium"
                  >
                    Show all 7d
                  </button>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {data.sevenDayAgenda.map((day, idx) => {
                  const isChosen = selectedRemDate === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() =>
                        setSelectedRemDate((prev) => (prev === day.date ? null : day.date))
                      }
                      className={`p-1.5 rounded-lg text-center border text-xs transition-colors ${
                        isChosen
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : day.count > 0
                            ? 'border-brand-300 bg-brand-50 dark:border-brand-700 dark:bg-brand-950/50'
                            : idx === 0
                              ? 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
                              : 'border-slate-200/70 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`text-[10px] ${
                          isChosen ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {day.dayShort}
                      </div>
                      <div className="font-semibold text-xs">{day.dayNum}</div>
                      <div className="h-1.5 mt-0.5 flex justify-center">
                        {day.count > 0 && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isChosen ? 'bg-white' : 'bg-brand-600'
                            }`}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {(() => {
              const visibleReminders = selectedRemDate
                ? data.upcomingReminders.filter((r) => r.remindAt.slice(0, 10) === selectedRemDate)
                : data.upcomingReminders;

              if (visibleReminders.length === 0) {
                return (
                  <div className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {selectedRemDate
                        ? `No reminders for ${selectedRemDate}.`
                        : 'No upcoming reminders due in the next 7 days.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(true)}
                      className="text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline"
                    >
                      Open Year / 3-Year Calendar →
                    </button>
                  </div>
                );
              }

              return (
                <div className="space-y-2.5">
                  {visibleReminders.map((r) => (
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
              );
            })()}
          </div>
        </section>
      </div>

      <ReminderCalendarModal
        open={calendarOpen}
        initialDate={selectedRemDate || todayISO()}
        onClose={() => setCalendarOpen(false)}
      />
        </>
      )}
    </div>
  );
}
