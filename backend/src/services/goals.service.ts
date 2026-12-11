import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

export async function recalculateGoalProgress(goalId: string): Promise<number> {
  const goal = await prisma.goal.findUnique({
    where: { id: goalId },
    include: {
      milestones: true,
      tasks: { where: { deletedAt: null, parentTaskId: null } },
      habits: {
        where: { active: true },
        include: {
          logs: {
            where: {
              logDate: { gte: new Date(Date.now() - 14 * 86400 * 1000) },
            },
          },
        },
      },
    },
  });

  if (!goal) return 0;

  const components: number[] = [];

  if (goal.milestones.length > 0) {
    const doneCount = goal.milestones.filter((m) => m.done).length;
    components.push((doneCount / goal.milestones.length) * 100);
  }

  if (goal.tasks.length > 0) {
    const doneTasks = goal.tasks.filter((t) => t.status === 'DONE').length;
    components.push((doneTasks / goal.tasks.length) * 100);
  }

  if (goal.habits.length > 0) {
    const habitRates = goal.habits.map((h) => {
      const doneOrRest = h.logs.filter((l) => l.status === 'DONE' || l.status === 'REST').length;
      return Math.min(100, (doneOrRest / 14) * 100);
    });
    components.push(habitRates.reduce((a, b) => a + b, 0) / habitRates.length);
  }

  if (goal.targetAmount && Number(goal.targetAmount) > 0) {
    const current = Number(goal.currentAmount ?? 0);
    components.push(Math.min(100, (current / Number(goal.targetAmount)) * 100));
  }

  const progressPct =
    components.length > 0
      ? Math.round(components.reduce((a, b) => a + b, 0) / components.length)
      : goal.progressPct;

  const nextStatus =
    goal.status === 'ARCHIVED' ? 'ARCHIVED' : progressPct >= 100 ? 'COMPLETED' : 'ACTIVE';

  await prisma.goal.update({
    where: { id: goalId },
    data: { progressPct, status: nextStatus },
  });

  return progressPct;
}

export async function listGoals(userId: string) {
  return prisma.goal.findMany({
    where: { userId },
    include: {
      milestones: { orderBy: { createdAt: 'asc' } },
      _count: { select: { tasks: true, habits: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function createGoal(
  userId: string,
  data: {
    title: string;
    description?: string;
    category?: string;
    targetDate?: string | null;
    targetAmount?: number | null;
    currentAmount?: number | null;
  }
) {
  const goal = await prisma.goal.create({
    data: {
      userId,
      title: data.title,
      description: data.description,
      category: data.category || 'Growth',
      targetDate: data.targetDate ? new Date(data.targetDate) : null,
      targetAmount: data.targetAmount ?? null,
      currentAmount: data.currentAmount ?? 0,
    },
    include: { milestones: true },
  });

  if (data.targetAmount && data.targetAmount > 0) {
    await recalculateGoalProgress(goal.id);
    return prisma.goal.findUnique({ where: { id: goal.id }, include: { milestones: true } });
  }
  return goal;
}

export async function updateGoal(
  userId: string,
  goalId: string,
  data: {
    title?: string;
    description?: string;
    category?: string;
    targetDate?: string | null;
    targetAmount?: number | null;
    currentAmount?: number | null;
    status?: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  }
) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) throw new AppError(404, 'Goal not found');

  const updated = await prisma.goal.update({
    where: { id: goalId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.targetDate !== undefined
        ? { targetDate: data.targetDate ? new Date(data.targetDate) : null }
        : {}),
      ...(data.targetAmount !== undefined ? { targetAmount: data.targetAmount } : {}),
      ...(data.currentAmount !== undefined ? { currentAmount: data.currentAmount } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    },
    include: { milestones: true },
  });

  await recalculateGoalProgress(goalId);
  return prisma.goal.findUnique({ where: { id: updated.id }, include: { milestones: true } });
}

export async function deleteGoal(userId: string, goalId: string) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) throw new AppError(404, 'Goal not found');
  await prisma.goal.delete({ where: { id: goalId } });
}

export async function addMilestone(
  userId: string,
  goalId: string,
  data: { title: string; dueDate?: string | null }
) {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!goal) throw new AppError(404, 'Goal not found');

  const milestone = await prisma.milestone.create({
    data: {
      goalId,
      title: data.title,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
    },
  });
  await recalculateGoalProgress(goalId);
  return milestone;
}

export async function toggleMilestone(userId: string, milestoneId: string, done: boolean) {
  const milestone = await prisma.milestone.findUnique({
    where: { id: milestoneId },
    include: { goal: true },
  });
  if (!milestone || milestone.goal.userId !== userId) {
    throw new AppError(404, 'Milestone not found');
  }
  const updated = await prisma.milestone.update({
    where: { id: milestoneId },
    data: { done },
  });
  await recalculateGoalProgress(milestone.goalId);
  return updated;
}
