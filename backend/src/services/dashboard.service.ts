import { prisma } from '../lib/prisma';
import { DEFAULT_LIFE_SCORE_WEIGHTS } from './auth.service';
import { computeHabitStats } from './habits.service';
import { getDailyBriefing } from './insights.service';

// Short-lived per-user cache (30s) invalidated immediately on user mutations
const dashboardCache = new Map<string, { expiresAt: number; payload: unknown }>();

export function invalidateDashboardCache(userId: string): void {
  dashboardCache.delete(userId);
}

export async function getLifeScore(userId: string) {
  const now = new Date();
  const since14 = new Date(now);
  since14.setUTCDate(since14.getUTCDate() - 14);
  const since28 = new Date(now);
  since28.setUTCDate(since28.getUTCDate() - 28);

  const month = now.toISOString().slice(0, 7);
  const monthStart = new Date(`${month}-01T00:00:00Z`);

  const [settings, healthLogs28, tasks, goals, habits, budgets, monthExpenses, journalCount] =
    await Promise.all([
      prisma.userSettings.findUnique({ where: { userId } }),
      prisma.healthLog.findMany({ where: { userId, logDate: { gte: since28 } } }),
      prisma.task.findMany({ where: { userId, deletedAt: null, parentTaskId: null } }),
      prisma.goal.findMany({ where: { userId, status: { not: 'ARCHIVED' } } }),
      prisma.habit.findMany({
        where: { userId, active: true },
        include: { logs: { where: { logDate: { gte: since14 } } } },
      }),
      prisma.budget.findMany({ where: { userId, month } }),
      prisma.transaction.findMany({
        where: { userId, deletedAt: null, txnDate: { gte: monthStart } },
      }),
      prisma.journalEntry.count({
        where: { userId, entryDate: { gte: since14 } },
      }),
    ]);

  const healthLogs = healthLogs28.filter((l) => l.logDate >= since14);
  const prevHealthLogs = healthLogs28.filter((l) => l.logDate < since14);

  const calcHealthScore = (logs: typeof healthLogs) => {
    if (logs.length === 0) return 60;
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

  // 1. Health score (0-100)
  const healthScore = calcHealthScore(healthLogs);

  // 2. Money score (0-100)
  let moneyScore = 70;
  const income = monthExpenses
    .filter((t) => t.type === 'INCOME')
    .reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthExpenses
    .filter((t) => t.type === 'EXPENSE')
    .reduce((s, t) => s + Number(t.amount), 0);
  if (income > 0) {
    const savingsRatio = Math.max(0, (income - expense) / income);
    moneyScore = Math.min(100, Math.round(50 + savingsRatio * 50));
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

  // 3. Focus score (0-100): task completion + habit rate
  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const taskRatio = tasks.length > 0 ? (doneTasks / tasks.length) * 100 : 65;
  const habitAvg =
    habits.length > 0
      ? habits.reduce((s, h) => s + computeHabitStats(h.logs, h.createdAt).completionRate, 0) /
        habits.length
      : 65;
  const focusScore = Math.round((taskRatio + habitAvg) / 2);

  // 4. Relationships score (0-100)
  const relGoals = goals.filter((g) => g.category.toLowerCase().includes('relation'));
  const relScore =
    relGoals.length > 0
      ? Math.round(relGoals.reduce((s, g) => s + g.progressPct, 0) / relGoals.length)
      : Math.min(100, 60 + journalCount * 5);

  // 5. Growth score (0-100)
  const goalAvg =
    goals.length > 0
      ? Math.round(goals.reduce((s, g) => s + g.progressPct, 0) / goals.length)
      : 60;
  const growthScore = Math.min(100, Math.round(goalAvg * 0.8 + Math.min(20, journalCount * 4)));

  const rawWeights =
    (settings?.lifeScoreWeights as Record<string, number> | null) ?? DEFAULT_LIFE_SCORE_WEIGHTS;
  const weights = {
    health: Number(rawWeights.health ?? 25),
    money: Number(rawWeights.money ?? 20),
    focus: Number(rawWeights.focus ?? 25),
    relationships: Number(rawWeights.relationships ?? 15),
    growth: Number(rawWeights.growth ?? 15),
  };

  const totalWeight =
    weights.health + weights.money + weights.focus + weights.relationships + weights.growth || 100;

  const overall = Math.round(
    (healthScore * weights.health +
      moneyScore * weights.money +
      focusScore * weights.focus +
      relScore * weights.relationships +
      growthScore * weights.growth) /
      totalWeight
  );

  // Compare against last week's health/review baseline if available
  const lastWeekReview = await prisma.review.findFirst({
    where: { userId },
    orderBy: { weekStart: 'desc' },
  });

  let deltaVsLastWeek: number | null = null;
  if (prevHealthLogs.length > 0) {
    const prevHealth = calcHealthScore(prevHealthLogs);
    const prevOverall = Math.round(
      (prevHealth * weights.health +
        moneyScore * weights.money +
        focusScore * weights.focus +
        relScore * weights.relationships +
        growthScore * weights.growth) /
        totalWeight
    );
    deltaVsLastWeek = overall - prevOverall;
  } else if (lastWeekReview) {
    deltaVsLastWeek = 0;
  }

  return {
    overall,
    deltaVsLastWeek,
    weights,
    domains: {
      health: healthScore,
      money: moneyScore,
      focus: focusScore,
      relationships: relScore,
      growth: growthScore,
    },
  };
}

export async function getDashboardToday(userId: string) {
  const cached = dashboardCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const nextWeek = new Date(todayStart);
  nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
  const in30Days = new Date(todayStart);
  in30Days.setUTCDate(in30Days.getUTCDate() + 30);

  const [
    allTopPriorities,
    dueTasks,
    openTasksCount,
    habits,
    upcomingReminders,
    unreadNotifications,
    expiringDocsCount,
    lifeScore,
    briefing,
  ] = await Promise.all([
    prisma.task.findMany({
      where: { userId, deletedAt: null, isTopPriority: true, parentTaskId: null },
      include: { goal: { select: { id: true, title: true } } },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
      take: 3,
    }),
    // Exclude top priorities so they never appear duplicated below
    prisma.task.findMany({
      where: {
        userId,
        deletedAt: null,
        parentTaskId: null,
        isTopPriority: false,
        status: { not: 'DONE' },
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
      take: 6,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.document.count({
      where: { userId, expiryDate: { gte: todayStart, lte: in30Days } },
    }),
    getLifeScore(userId),
    getDailyBriefing(userId),
  ]);

  const activeTopPriorities = allTopPriorities.filter((t) => t.status !== 'DONE');
  const completedTopCount = allTopPriorities.filter((t) => t.status === 'DONE').length;

  const habitsWithStats = habits.map((h) => ({
    ...h,
    stats: computeHabitStats(h.logs, h.createdAt),
  }));
  const dueHabitsToday = habitsWithStats.filter((h) => !h.stats.todayStatus).length;

  const payload = {
    date: todayStart.toISOString().slice(0, 10),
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
    unreadNotifications,
    counts: {
      openTasks: openTasksCount,
      dueHabits: dueHabitsToday,
      expiringDocs: expiringDocsCount,
      unreadNotifications,
    },
    lifeScore,
    briefing,
  };

  dashboardCache.set(userId, {
    expiresAt: Date.now() + 30_000,
    payload,
  });

  return payload;
}
