import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { recalculateGoalProgress } from './goals.service';

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Computes current streak, best streak, and 30-day completion rate.
 * REST days do NOT break the streak (non-judgmental habit tracking per FR-HAB-02).
 */
export function computeHabitStats(
  logs: Array<{ logDate: Date; status: 'DONE' | 'REST' | 'SKIPPED' }>,
  createdAt?: Date
) {
  const map = new Map<string, 'DONE' | 'REST' | 'SKIPPED'>();
  for (const log of logs) {
    map.set(toDateStr(log.logDate), log.status);
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  let currentStreak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const key = toDateStr(d);
    const status = map.get(key);

    if (status === 'DONE') {
      currentStreak++;
    } else if (status === 'REST') {
      // Preserves streak without incrementing or resetting
      continue;
    } else if (i === 0) {
      // Today not logged yet — check yesterday before breaking
      continue;
    } else {
      break;
    }
  }

  // Compute best streak across sorted logs
  const sortedDates = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  let bestStreak = 0;
  let running = 0;
  let prevDate: Date | null = null;

  for (const [dateStr, status] of sortedDates) {
    const cur = new Date(`${dateStr}T00:00:00Z`);
    if (prevDate) {
      const diffDays = Math.round((cur.getTime() - prevDate.getTime()) / 86400000);
      if (diffDays > 1) {
        running = 0;
      }
    }
    if (status === 'DONE') {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (status === 'SKIPPED') {
      running = 0;
    }
    prevDate = cur;
  }

  // Completion rate over active window (up to 30 days, or days since habit creation)
  const createdDays = createdAt
    ? Math.max(1, Math.floor((today.getTime() - createdAt.getTime()) / 86400000) + 1)
    : 30;
  const windowDays = Math.min(30, Math.max(logs.length > 0 ? Math.min(30, logs.length + 1) : 1, createdDays));
  let done30 = 0;
  let rest30 = 0;
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const status = map.get(toDateStr(d));
    if (status === 'DONE') done30++;
    else if (status === 'REST') rest30++;
  }
  const denom = Math.max(1, windowDays - rest30);
  const completionRate = Math.min(100, Math.round((done30 / denom) * 100));

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    completionRate,
    todayStatus: map.get(toDateStr(today)) ?? null,
  };
}

export async function listHabits(userId: string) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 90);

  const habits = await prisma.habit.findMany({
    where: { userId, active: true },
    include: {
      goal: { select: { id: true, title: true } },
      logs: {
        where: { logDate: { gte: since } },
        orderBy: { logDate: 'desc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return habits.map((habit) => ({
    ...habit,
    stats: computeHabitStats(habit.logs, habit.createdAt),
  }));
}

export async function createHabit(
  userId: string,
  data: {
    title: string;
    frequency?: 'DAILY' | 'WEEKLY' | 'CUSTOM';
    customDays?: number[];
    reminderTime?: string | null;
    goalId?: string | null;
  }
) {
  if (data.goalId) {
    const goal = await prisma.goal.findFirst({ where: { id: data.goalId, userId } });
    if (!goal) throw new AppError(404, 'Linked goal not found');
  }

  const habit = await prisma.habit.create({
    data: {
      userId,
      title: data.title,
      frequency: data.frequency || 'DAILY',
      customDays: data.customDays ?? [],
      reminderTime: data.reminderTime || null,
      goalId: data.goalId || null,
    },
    include: { goal: { select: { id: true, title: true } }, logs: true },
  });

  return { ...habit, stats: computeHabitStats([]) };
}

export async function checkInHabit(
  userId: string,
  habitId: string,
  data: { date?: string; status: 'DONE' | 'REST' | 'SKIPPED' }
) {
  const habit = await prisma.habit.findFirst({ where: { id: habitId, userId } });
  if (!habit) throw new AppError(404, 'Habit not found');

  const logDate = data.date ? new Date(`${data.date.slice(0, 10)}T00:00:00Z`) : new Date();
  logDate.setUTCHours(0, 0, 0, 0);

  await prisma.habitLog.upsert({
    where: { habitId_logDate: { habitId, logDate } },
    update: { status: data.status },
    create: { habitId, logDate, status: data.status },
  });

  if (habit.goalId) {
    await recalculateGoalProgress(habit.goalId);
  }

  const logs = await prisma.habitLog.findMany({
    where: { habitId },
    orderBy: { logDate: 'desc' },
    take: 90,
  });

  return { habitId, stats: computeHabitStats(logs), logs };
}

export async function deleteHabit(userId: string, habitId: string) {
  const habit = await prisma.habit.findFirst({ where: { id: habitId, userId } });
  if (!habit) throw new AppError(404, 'Habit not found');
  await prisma.habit.delete({ where: { id: habitId } });
  if (habit.goalId) await recalculateGoalProgress(habit.goalId);
}
