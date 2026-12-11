import { prisma } from '../lib/prisma';

export function getWeekStartUTC(date = new Date()): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

export async function computeWeeklySummary(userId: string, weekStart: Date) {
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);

  const [tasksCompleted, totalTasksDue, habitLogs, transactions, healthLogs] = await Promise.all([
    prisma.task.count({
      where: {
        userId,
        deletedAt: null,
        status: 'DONE',
        completedAt: { gte: weekStart, lt: weekEnd },
      },
    }),
    prisma.task.count({
      where: {
        userId,
        deletedAt: null,
        dueAt: { gte: weekStart, lt: weekEnd },
      },
    }),
    prisma.habitLog.findMany({
      where: {
        habit: { userId },
        logDate: { gte: weekStart, lt: weekEnd },
      },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        txnDate: { gte: weekStart, lt: weekEnd },
      },
    }),
    prisma.healthLog.findMany({
      where: {
        userId,
        logDate: { gte: weekStart, lt: weekEnd },
      },
    }),
  ]);

  const doneHabits = habitLogs.filter((l) => l.status === 'DONE').length;
  const activeHabitLogs = habitLogs.filter((l) => l.status !== 'REST').length;
  const habitCompletionRate =
    activeHabitLogs > 0 ? Math.round((doneHabits / activeHabitLogs) * 100) : 0;

  let weeklyIncome = 0;
  let weeklySpending = 0;
  for (const t of transactions) {
    if (t.type === 'INCOME') weeklyIncome += Number(t.amount);
    else weeklySpending += Number(t.amount);
  }

  const sleepVals = healthLogs
    .map((h) => (h.sleepHours !== null ? Number(h.sleepHours) : null))
    .filter((v): v is number => v !== null);
  const moodVals = healthLogs.map((h) => h.mood).filter((v): v is number => v !== null);
  const energyVals = healthLogs.map((h) => h.energy).filter((v): v is number => v !== null);

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;

  return {
    weekStart: weekStart.toISOString().slice(0, 10),
    tasksCompleted,
    totalTasksDue,
    habitCheckIns: doneHabits,
    habitCompletionRate,
    weeklyIncome: Number(weeklyIncome.toFixed(2)),
    weeklySpending: Number(weeklySpending.toFixed(2)),
    avgSleepHours: avg(sleepVals),
    avgMood: avg(moodVals),
    avgEnergy: avg(energyVals),
  };
}

export async function getCurrentReview(userId: string) {
  const weekStart = getWeekStartUTC();
  const [summary, saved, history] = await Promise.all([
    computeWeeklySummary(userId, weekStart),
    prisma.review.findUnique({ where: { userId_weekStart: { userId, weekStart } } }),
    prisma.review.findMany({
      where: { userId },
      orderBy: { weekStart: 'desc' },
      take: 8,
    }),
  ]);

  return {
    weekStart: weekStart.toISOString().slice(0, 10),
    summary,
    saved,
    history,
  };
}

export async function saveWeeklyReview(
  userId: string,
  data: {
    weekStart?: string;
    reflections: { wins?: string; challenges?: string; lessons?: string };
    nextPriorities: string[];
  }
) {
  const weekStart = data.weekStart
    ? getWeekStartUTC(new Date(`${data.weekStart.slice(0, 10)}T00:00:00Z`))
    : getWeekStartUTC();

  const summary = await computeWeeklySummary(userId, weekStart);

  return prisma.review.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    update: {
      summaryJson: summary,
      reflections: data.reflections,
      nextPriorities: data.nextPriorities,
    },
    create: {
      userId,
      weekStart,
      summaryJson: summary,
      reflections: data.reflections,
      nextPriorities: data.nextPriorities,
    },
  });
}
