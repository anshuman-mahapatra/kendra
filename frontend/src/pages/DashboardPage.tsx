import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import {
  Sparkles,
  Flame,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  CalendarClock,
  Play,
  Target,
  Wallet,
  BookLock,
  Inbox,
  Timer,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate, getTimeGreeting } from '../lib/format';
import { useAppStore, WorkspaceScope } from '../store/useAppStore';
import { DailyCommandSections, DashboardData } from '../components/DailyCommandSections';

const DOMAIN_ROUTES: Record<string, string> = {
  health: '/health',
  money: '/finance',
  focus: '/tasks',
  relationships: '/journal',
  growth: '/goals',
};

export function DashboardPage() {
  const isNativeApk = Capacitor.isNativePlatform();
  const { activeWorkspace, setActiveWorkspace, user } = useAppStore();
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const queryKey = ['dashboard-today', activeWorkspace];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => apiFetch<DashboardData>(`/dashboard/today?workspace=${activeWorkspace}`),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-5 animate-pulse" aria-label="Loading dashboard">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-40 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const domains = Object.entries(data.lifeScore.domains) as Array<
    [keyof DashboardData['lifeScore']['domains'], number]
  >;
  const lowestDomain = [...domains].sort((a, b) => a[1] - b[1])[0];
  const primaryRisk =
    data.briefing.risks[0] ||
    (lowestDomain && lowestDomain[1] > 0 && lowestDomain[1] < 55
      ? `${lowestDomain[0].charAt(0).toUpperCase() + lowestDomain[0].slice(1)} at ${lowestDomain[1]}/100`
      : 'No urgent risks flagged today');

  const topTask = data.topPriorities[0];
  const delta = data.lifeScore.deltaVsLastWeek;
  const completeness = data.lifeScore.dataCompleteness;
  const greetingText = getTimeGreeting(user?.name, now);

  const workspaceSwitch = (
    <div className="inline-flex rounded-lg bg-white/15 p-0.5 text-xs">
      {(['ALL', 'PERSONAL', 'PROFESSIONAL'] as WorkspaceScope[]).map((ws) => (
        <button
          key={ws}
          type="button"
          onClick={() => setActiveWorkspace(ws)}
          className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
            activeWorkspace === ws
              ? 'bg-white text-brand-700 shadow-sm'
              : 'text-indigo-100 hover:text-white'
          }`}
        >
          {ws === 'ALL' ? 'All' : ws === 'PERSONAL' ? 'Personal' : 'Work'}
        </button>
      ))}
    </div>
  );

  const domainBars = domains.map(([key, val]) => {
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
      <div
        key={key}
        className={
          isNativeApk
            ? ''
            : 'p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800'
        }
      >
        <div className="flex items-center justify-between text-xs mb-1 gap-2">
          <span className="flex items-center gap-1.5 capitalize font-medium text-slate-700 dark:text-slate-200">
            <span>{key}</span>
            <span className="text-slate-500 dark:text-slate-400 font-normal">({weight}%)</span>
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
            <span className="font-semibold text-slate-900 dark:text-slate-100">{val}/100</span>
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${val}%` }}
          />
        </div>
      </div>
    );
  });

  const lifeScoreHeader = (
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
  );

  const scoreExplanationBlock = scoreInfoOpen && (
    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
      <p>
        <strong>What Baseline means:</strong> During your first 7 days of tracking (
        {completeness.baselineDaysLogged}/7 days logged), Kendra establishes your starting benchmark
        before calculating week-over-week deltas.
      </p>
      <p>
        <strong>How to improve:</strong> Log daily sleep &amp; mood, complete Top 3 priorities,
        check in on habits, stay within category budgets, and update goal milestones.
      </p>
      {completeness.missingDomains.length > 0 && (
        <p className="text-amber-700 dark:text-amber-300">
          Missing data: {completeness.missingDomains.join(', ')}.
        </p>
      )}
    </div>
  );

  const trendBlock = data.lifeScore.monthlyTrend.length > 0 && (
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
  );

  return (
    <div className="space-y-5">
      {isNativeApk ? (
        /* APK v1.5.5 Layout: Compact Blue Briefing + Side-by-side Life Score */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <section
            aria-label="Daily Briefing"
            className="lg:col-span-2 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white px-4 py-3.5 shadow-sm flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-100">
                <Sparkles className="w-3.5 h-3.5" /> {formatShortDate(now)}
              </span>
              {workspaceSwitch}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight">{greetingText}</h1>

              <Link
                to="/insights"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                All Insights <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>

          <section
            aria-label="Life Score"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-3"
          >
            {lifeScoreHeader}
            {scoreExplanationBlock}
            {trendBlock}
            <div className="space-y-2">{domainBars}</div>
          </section>
        </div>
      ) : (
        /* Web Layout: Full-Width Blue Board + Full-Width Life Score Below */
        <div className="space-y-5">
          <section
            aria-label="Daily Briefing"
            className="w-full rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 text-white px-6 py-5 shadow-sm flex flex-col justify-between gap-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-100">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Sparkles className="w-3.5 h-3.5" /> {formatShortDate(now)}
                  </span>
                  <span>·</span>
                  <span>
                    Focus today: {Math.floor(data.counts.todayFocusMinutes / 60)}h{' '}
                    {data.counts.todayFocusMinutes % 60}m
                  </span>
                </div>
                <h1 className="text-2xl font-semibold tracking-tight mt-0.5">{greetingText}</h1>
                <p className="text-xs text-indigo-100 mt-0.5">
                  Today&apos;s focus: {data.briefing.suggestedAction}
                </p>
              </div>

              <Link
                to="/review"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/15 px-3.5 py-2 text-xs font-medium text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Weekly Review <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Link
                to={topTask ? `/tasks?highlight=${topTask.id}` : '/tasks'}
                className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-4 py-3 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <div className="text-xs font-medium text-indigo-100 flex items-center justify-between">
                  <span>Top Priority</span>
                  <ArrowRight className="w-3 h-3" />
                </div>
                <div className="text-sm font-medium mt-0.5 line-clamp-1">
                  {topTask?.title || 'Pin a priority'}
                </div>
              </Link>

              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                <div className="text-xs font-medium text-amber-200 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Watchlist
                </div>
                <div className="text-sm font-medium mt-0.5 line-clamp-1">{primaryRisk}</div>
              </div>

              <Link
                to={topTask ? `/focus?taskId=${topTask.id}` : data.briefing.actionCta?.route || '/focus'}
                className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-4 py-3 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
                to="/review"
                className="inline-flex items-center gap-1 font-medium text-white hover:underline shrink-0"
              >
                Weekly Review <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>

          <section
            aria-label="Life Score"
            className="w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-3">
                {lifeScoreHeader}
                {scoreExplanationBlock}
                {trendBlock}
              </div>
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {domainBars}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* APK shows clean Quick Modules grid (reinstating Up Next, Priorities, Habits, Reminders on /planner & dedicated pages) */}
      {isNativeApk ? (
        <section aria-label="Quick Modules" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base">Command Center Modules</h2>
            <span className="text-xs text-slate-500">Tap to open</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                to: '/planner',
                title: 'Planner & Reminders',
                stat: `${data.upcomingReminders.length} reminders · ${data.upNext.length} agenda`,
                icon: CalendarClock,
                tone: 'bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-200 border-brand-200/80 dark:border-brand-800',
              },
              {
                to: '/tasks',
                title: 'Tasks & Priorities',
                stat: `${data.counts.openTasks} open`,
                icon: Target,
                tone: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 border-indigo-200/80 dark:border-indigo-800',
              },
              {
                to: '/habits',
                title: 'Habits Check-In',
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
                tone: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-200 border-cyan-200/80 dark:border-cyan-800',
              },
              {
                to: '/journal',
                title: 'Journal',
                stat: 'Encrypted Vault',
                icon: BookLock,
                tone: 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-200 border-violet-200/80 dark:border-violet-800',
              },
              {
                to: '/insights',
                title: 'AI Insights',
                stat: 'Trends & Assistant',
                icon: Sparkles,
                tone: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-200 border-purple-200/80 dark:border-purple-800',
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
        <DailyCommandSections data={data} queryKey={queryKey} />
      )}
    </div>
  );
}
