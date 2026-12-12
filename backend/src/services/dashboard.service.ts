import { prisma } from '../lib/prisma';
import { DEFAULT_LIFE_SCORE_WEIGHTS } from './auth.service';
import { computeHabitStats } from './habits.service';
import { getDailyBriefing } from './insights.service';

// Short-lived per-user+workspace cache (30s) invalidated immediately on user mutations
const dashboardCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function invalidateDashboardCache(userId: string): void {
  for (const key of dashboardCache.keys()) {
    if (key.startsWith(`${userId}:`)) {
      dashboardCache.delete(key);
    }
  }
}

export async function getLifeScore(userId: string) {
  const now = new Date();
  const since7 = new Date(now);
  since7.setUTCDate(since7.getUTCDate() - 7);
  const since14 = new Date(now);
  since14.setUTCDate(since14.getUTCDate() - 14);
  const since28 = new Date(now);
  since28.setUTCDate(since28.getUTCDate() - 28);

  const month = now.toISOString().slice(0, 7);
  const monthStart = new Date(`${month}-01T00:00:00Z`);

  const [
    settings,
    healthLogs28,
    tasks,
    goals,
    habits,
    budgets,
    monthExpenses,
    journalCount,
    focusCount,
  ] = await Promise.all([
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.healthLog.findMany({ where: { userId, logDate: { gte: since28 } } }),
    prisma.task.findMany({ where: { userId, deletedAt: null, parentTaskId: null } }),
    prisma.goal.findMany({ where: { userId, status: { not: 'ARCHIVED' } } }),
    prisma.habit.findMany({
      where: { userId, active: true },
      include: { logs: { where: { logDate: { gte: since28 } } } },
    }),
    prisma.budget.findMany({ where: { userId, month } }),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, txnDate: { gte: monthStart } },
    }),
    prisma.journalEntry.count({
      where: { userId, entryDate: { gte: since14 } },
    }),
    prisma.focusSession.count({
      where: { userId, completedAt: { gte: since7 } },
    }),
  ]);

  const calcHealthScore = (logs: typeof healthLogs28) => {
    if (logs.length === 0) return 0;
    const sleepLogs = logs.filter((l) => l.sleepHours !== null);
    const avgSleep = sleepLogs.length
      ? sleepLogs.reduce((s, l) => s + Number(l.sleepHours), 0) / sleepLogs.length
      : 7;
    const moodLogs = logs.filter((l) => l.mood !== null);
    const avgMood = moodLogs.length
      ? moodLogs.reduce((s, l) => s + (l.mood ?? 3), 0) / moodLogs.length
      : 3.5;
    const sleepPts = Math.min(50, Math.round((avgSleep / 7.5) * 50));
    const moodPts = Math.min(50, Math.round((avgMood / 5) * 50));
    return Math.min(100, sleepPts + moodPts);
  };

  const healthRecent = healthLogs28.filter((l) => l.logDate >= since7);
  const healthPrev = healthLogs28.filter((l) => l.logDate >= since14 && l.logDate < since7);
  const healthScore = calcHealthScore(healthRecent.length > 0 ? healthRecent : healthLogs28);
  const prevHealthScore = calcHealthScore(healthPrev);

  // 2. Money score (0-100)
  const hasMoneyData = monthExpenses.length > 0 || budgets.length > 0;
  let moneyScore = hasMoneyData ? 70 : 0;
  const income = monthExpenses
    .filter((t) => t.type === 'INCOME')
    .reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthExpenses
    .filter((t) => t.type === 'EXPENSE')
    .reduce((s, t) => s + Number(t.amount), 0);
  if (income > 0) {
    const savingsRatio = Math.max(0, (income - expense) / income);
    moneyScore = Math.min(100, Math.round(50 + savingsRatio * 50));
  } else if (expense > 0 && budgets.length === 0) {
    moneyScore = 60;
  }
  if (budgets.length > 0) {
    let overCount = 0;
    for (const b of budgets) {
      const catSpent = monthExpenses
        .filter((t) => t.type === 'EXPENSE' && t.categoryId === b.categoryId)
        .reduce((s, t) => s + Number(t.amount), 0);
      if (catSpent > Number(b.limitAmount)) overCount++;
    }
    moneyScore = Math.max(20, moneyScore - overCount * 15);
  }

  // 3. Focus score (0-100): task completion + habit rate + focus sessions bonus
  const hasFocusData = tasks.length > 0 || habits.length > 0 || focusCount > 0;
  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const taskRatio = tasks.length > 0 ? (doneTasks / tasks.length) * 100 : habits.length > 0 ? 60 : 0;
  const habitAvg =
    habits.length > 0
      ? habits.reduce((s, h) => s + computeHabitStats(h.logs, h.createdAt).completionRate, 0) /
        habits.length
      : tasks.length > 0
        ? taskRatio
        : 0;
  const focusBonus = Math.min(10, focusCount * 2);
  const focusScore = hasFocusData
    ? Math.min(100, Math.round((taskRatio + habitAvg) / 2 + focusBonus))
    : 0;

  // Previous week focus estimate from prior week habit logs
  const prevHabitLogsCount = habits.reduce(
    (s, h) =>
      s + h.logs.filter((l) => l.logDate >= since14 && l.logDate < since7 && l.status === 'DONE').length,
    0
  );
  const prevFocusScore =
    habits.length > 0
      ? Math.round((taskRatio + Math.min(100, (prevHabitLogsCount / (habits.length * 7)) * 100)) / 2)
      : focusScore;

  // 4. Relationships score (0-100)
  const relGoals = goals.filter((g) => g.category.toLowerCase().includes('relation'));
  const relScore =
    relGoals.length > 0
      ? Math.round(relGoals.reduce((s, g) => s + g.progressPct, 0) / relGoals.length)
      : journalCount > 0
        ? Math.min(100, 60 + journalCount * 5)
        : 0;

  // 5. Growth score (0-100)
  const hasGrowthData = goals.length > 0 || journalCount > 0;
  const goalAvg =
    goals.length > 0 ? Math.round(goals.reduce((s, g) => s + g.progressPct, 0) / goals.length) : 50;
  const growthScore = hasGrowthData
    ? Math.min(100, Math.round(goalAvg * 0.8 + Math.min(20, journalCount * 4)))
    : 0;

  const rawWeights =
    (settings?.lifeScoreWeights as Record<string, number> | null) ?? DEFAULT_LIFE_SCORE_WEIGHTS;
  const weights = {
    health: Number(rawWeights.health ?? 25),
    money: Number(rawWeights.money ?? 20),
    focus: Number(rawWeights.focus ?? 25),
    relationships: Number(rawWeights.relationships ?? 15),
    growth: Number(rawWeights.growth ?? 15),
  };

  const domainActive = {
    health: healthLogs28.length > 0,
    money: hasMoneyData,
    focus: hasFocusData,
    relationships: relGoals.length > 0 || journalCount > 0,
    growth: hasGrowthData,
  };

  const computeWeighted = (d: {
    health: number;
    money: number;
    focus: number;
    relationships: number;
    growth: number;
  }) => {
    let activeWeight = 0;
    let weightedSum = 0;
    (Object.keys(domainActive) as Array<keyof typeof domainActive>).forEach((k) => {
      if (domainActive[k]) {
        activeWeight += weights[k];
        weightedSum += d[k] * weights[k];
      }
    });
    if (activeWeight === 0) return 0;
    return Math.round(weightedSum / activeWeight);
  };

  const domains = {
    health: healthScore,
    money: moneyScore,
    focus: focusScore,
    relationships: relScore,
    growth: growthScore,
  };
  const overall = computeWeighted(domains);

  const hasPriorHistory = healthPrev.length > 0 || prevHabitLogsCount > 0;
  const previousOverall = hasPriorHistory
    ? computeWeighted({
        health: healthPrev.length > 0 ? prevHealthScore : healthScore,
        money: moneyScore,
        focus: prevFocusScore,
        relationships: relScore,
        growth: growthScore,
      })
    : null;

  const deltaVsLastWeek = previousOverall !== null ? overall - previousOverall : null;

  const domainDeltas = {
    health: healthPrev.length > 0 ? healthScore - prevHealthScore : null,
    money: null as number | null,
    focus: prevHabitLogsCount > 0 ? focusScore - prevFocusScore : null,
    relationships: null as number | null,
    growth: null as number | null,
  };

  // Monthly 4-week score trend (using weekly health+habit slices)
  const monthlyTrend = [3, 2, 1, 0].map((weeksAgo) => {
    if (weeksAgo === 0) return { label: 'This wk', score: overall };
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - (weeksAgo + 1) * 7);
    const end = new Date(now);
    end.setUTCDate(end.getUTCDate() - weeksAgo * 7);

    const hSlice = healthLogs28.filter((l) => l.logDate >= start && l.logDate < end);
    const habSlice = habits.reduce(
      (s, h) =>
        s +
        h.logs.filter((l) => l.logDate >= start && l.logDate < end && l.status === 'DONE').length,
      0
    );
    if (hSlice.length === 0 && habSlice === 0) {
      return {
        label: weeksAgo === 1 ? 'Last wk' : `${weeksAgo}w ago`,
        score: previousOverall ?? Math.max(45, overall - weeksAgo * 2),
      };
    }
    const wkHealth = hSlice.length > 0 ? calcHealthScore(hSlice) : healthScore;
    const wkFocus =
      habits.length > 0
        ? Math.round((taskRatio + Math.min(100, (habSlice / (habits.length * 7)) * 100)) / 2)
        : focusScore;
    return {
      label: weeksAgo === 1 ? 'Last wk' : `${weeksAgo}w ago`,
      score: computeWeighted({
        health: wkHealth,
        money: moneyScore,
        focus: wkFocus,
        relationships: relScore,
        growth: growthScore,
      }),
    };
  });

  // Data completeness indicator (how many of the 5 life domains have real logged data)
  const missingDomains: string[] = [];
  if (healthLogs28.length === 0) missingDomains.push('Health logs');
  if (!hasMoneyData) missingDomains.push('Finance transactions');
  if (!hasFocusData) missingDomains.push('Tasks & Habits');
  if (!domainActive.relationships) missingDomains.push('Journal / Relationships');
  if (!hasGrowthData) missingDomains.push('Goals');

  const activeDomains = 5 - missingDomains.length;
  const uniqueDaysLogged = new Set(
    healthLogs28.map((l) => l.logDate.toISOString().slice(0, 10))
  ).size;

  const finalTrend =
    activeDomains === 0 ? [] : monthlyTrend;

  return {
    overall,
    previousOverall,
    deltaVsLastWeek,
    weights,
    domains,
    domainDeltas,
    monthlyTrend: finalTrend,
    lastUpdatedAt: now.toISOString(),
    dataCompleteness: {
      activeDomains,
      totalDomains: 5,
      pct: Math.round((activeDomains / 5) * 100),
      missingDomains,
      baselineDaysLogged: uniqueDaysLogged,
      daysNeededForDelta: 7,
    },
  };
}

function buildHabitLast7Days(
  logs: Array<{ logDate: Date; status: 'DONE' | 'REST' | 'SKIPPED' }>
) {
  const map = new Map(logs.map((l) => [l.logDate.toISOString().slice(0, 10), l.status]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' });
    days.push({
      date: iso,
      dayLabel,
      status: map.get(iso) ?? null,
    });
  }
  const weeklyDoneCount = days.filter((d) => d.status === 'DONE').length;
  return { last7Days: days, weeklyDoneCount };
}

export async function getDashboardToday(userId: string, workspace = 'ALL') {
  const cacheKey = `${userId}:${workspace}`;
  const cached = dashboardCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setUTCDate(tomorrowStart.getUTCDate() + 1);
  const nextWeek = new Date(todayStart);
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  const in30Days = new Date(todayStart);
  in30Days.setUTCDate(in30Days.getUTCDate() + 30);

  const wsFilter = workspace !== 'ALL' ? { workspace } : {};

  const [
    allTopPriorities,
    dueTasks,
    openTasksCount,
    habits,
    upcomingReminders,
    unreadNotifications,
    expiringDocsCount,
    inboxUntriaged,
    openIncidents,
    todayFocusSessions,
    agendaEventsToday,
    scheduledTasksToday,
    lifeScore,
    briefing,
  ] = await Promise.all([
    prisma.task.findMany({
      where: { userId, deletedAt: null, isTopPriority: true, parentTaskId: null, ...wsFilter },
      include: { goal: { select: { id: true, title: true } } },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
      take: 3,
    }),
    prisma.task.findMany({
      where: {
        userId,
        deletedAt: null,
        parentTaskId: null,
        isTopPriority: false,
        status: { not: 'DONE' },
        ...wsFilter,
      },
      include: { goal: { select: { id: true, title: true } } },
      orderBy: [{ dueAt: 'asc' }, { priority: 'desc' }],
      take: 8,
    }),
    prisma.task.count({
      where: { userId, deletedAt: null, parentTaskId: null, status: { not: 'DONE' } },
    }),
    prisma.habit.findMany({
      where: { userId, active: true },
      include: {
        logs: {
          where: { logDate: { gte: new Date(Date.now() - 35 * 86400000) } },
          orderBy: { logDate: 'desc' },
        },
      },
    }),
    prisma.reminder.findMany({
      where: { userId, completedAt: null, remindAt: { lte: nextWeek } },
      orderBy: { remindAt: 'asc' },
      take: 10,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.document.count({
      where: { userId, expiryDate: { gte: todayStart, lte: in30Days } },
    }),
    prisma.inboxItem.count({
      where: { userId, status: 'UNTRIAGED' },
    }),
    prisma.devOpsIncident.count({
      where: { userId, status: { not: 'RESOLVED' } },
    }),
    prisma.focusSession.findMany({
      where: { userId, completedAt: { gte: todayStart } },
      select: { durationMin: true },
    }),
    prisma.agendaEvent.findMany({
      where: { userId, eventDate: { gte: todayStart, lt: tomorrowStart }, ...wsFilter },
      orderBy: { startTime: 'asc' },
    }),
    prisma.task.findMany({
      where: {
        userId,
        deletedAt: null,
        status: { not: 'DONE' },
        scheduledTime: { not: null },
        ...wsFilter,
      },
      select: { id: true, title: true, scheduledTime: true, estimatedMinutes: true, workspace: true, priority: true },
    }),
    getLifeScore(userId),
    getDailyBriefing(userId),
  ]);

  const activeTopPriorities = allTopPriorities.filter((t) => t.status !== 'DONE');
  const completedTopCount = allTopPriorities.filter((t) => t.status === 'DONE').length;

  const habitsWithStats = habits.map((h) => {
    const weekly = buildHabitLast7Days(h.logs);
    return {
      ...h,
      stats: {
        ...computeHabitStats(h.logs, h.createdAt),
        weeklyDoneCount: weekly.weeklyDoneCount,
        last7Days: weekly.last7Days,
      },
    };
  });
  const dueHabitsToday = habitsWithStats.filter((h) => !h.stats.todayStatus).length;

  // Chronological Up Next timeline combining agenda events and scheduled tasks
  const upNext = [
    ...agendaEventsToday.map((ev) => ({
      id: ev.id,
      kind: 'EVENT' as const,
      time: ev.startTime,
      endTime: ev.endTime,
      title: ev.title,
      workspace: ev.workspace,
      category: ev.category,
      taskId: null as string | null,
    })),
    ...scheduledTasksToday.map((t) => ({
      id: `task-${t.id}`,
      kind: 'TASK' as const,
      time: t.scheduledTime || '09:00',
      endTime: null as string | null,
      title: t.title,
      workspace: t.workspace,
      category: t.estimatedMinutes ? `${t.estimatedMinutes}m` : t.priority,
      taskId: t.id,
    })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  // 7-day mini agenda strip for Reminders card
  const sevenDayAgenda = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(todayStart);
    d.setUTCDate(todayStart.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const dayReminders = upcomingReminders.filter(
      (r) => r.remindAt.toISOString().slice(0, 10) === iso
    );
    return {
      date: iso,
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      dayNum: d.getUTCDate(),
      count: dayReminders.length,
    };
  });

  const todayFocusMinutes = todayFocusSessions.reduce((s, f) => s + f.durationMin, 0);

  const payload = {
    date: todayStart.toISOString().slice(0, 10),
    workspace,
    topPriorities: activeTopPriorities,
    topPriorityProgress: {
      done: completedTopCount,
      total: Math.max(3, allTopPriorities.length),
    },
    dueTasks,
    habitsDue: habitsWithStats,
    upcomingReminders: upcomingReminders.map((r) => ({
      ...r,
      amount: r.amount !== null ? Number(r.amount) : null,
    })),
    sevenDayAgenda,
    upNext,
    unreadNotifications,
    counts: {
      openTasks: openTasksCount,
      dueHabits: dueHabitsToday,
      expiringDocs: expiringDocsCount,
      inboxUntriaged,
      openIncidents,
      todayFocusMinutes,
      unreadNotifications,
    },
    lifeScore,
    briefing,
  };

  dashboardCache.set(cacheKey, {
    expiresAt: Date.now() + 30_000,
    payload,
  });

  return payload;
}
