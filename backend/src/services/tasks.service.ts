import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { recalculateGoalProgress } from './goals.service';

function getNextRecurrenceDate(base: Date, rule: string): Date {
  const next = new Date(base);
  if (rule === 'DAILY') next.setDate(next.getDate() + 1);
  else if (rule === 'WEEKLY') next.setDate(next.getDate() + 7);
  else if (rule === 'MONTHLY') next.setMonth(next.getMonth() + 1);
  return next;
}

export async function listTasks(
  userId: string,
  filters?: { status?: string; priority?: string; goalId?: string; workspace?: string }
) {
  return prisma.task.findMany({
    where: {
      userId,
      deletedAt: null,
      parentTaskId: null,
      ...(filters?.status ? { status: filters.status as 'TODO' | 'IN_PROGRESS' | 'DONE' } : {}),
      ...(filters?.priority
        ? { priority: filters.priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' }
        : {}),
      ...(filters?.goalId ? { goalId: filters.goalId } : {}),
      ...(filters?.workspace && filters.workspace !== 'ALL'
        ? { workspace: filters.workspace }
        : {}),
    },
    include: {
      goal: { select: { id: true, title: true } },
      subtasks: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
    },
    orderBy: [{ isTopPriority: 'desc' }, { status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function createTask(
  userId: string,
  data: {
    title: string;
    notes?: string;
    dueAt?: string | null;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
    goalId?: string | null;
    parentTaskId?: string | null;
    tags?: string[];
    recurrenceRule?: string | null;
    isTopPriority?: boolean;
    workspace?: 'PERSONAL' | 'PROFESSIONAL';
    estimatedMinutes?: number | null;
    scheduledTime?: string | null;
  }
) {
  if (data.goalId) {
    const goal = await prisma.goal.findFirst({ where: { id: data.goalId, userId } });
    if (!goal) throw new AppError(404, 'Linked goal not found');
  }

  if (data.isTopPriority) {
    const topCount = await prisma.task.count({
      where: { userId, deletedAt: null, isTopPriority: true, status: { not: 'DONE' } },
    });
    if (topCount >= 3) {
      throw new AppError(400, 'You can mark at most 3 active daily priorities');
    }
  }

  const task = await prisma.task.create({
    data: {
      userId,
      title: data.title,
      notes: data.notes,
      dueAt: data.dueAt ? new Date(data.dueAt) : null,
      priority: data.priority || 'MEDIUM',
      status: data.status || 'TODO',
      goalId: data.goalId || null,
      parentTaskId: data.parentTaskId || null,
      tags: data.tags ?? [],
      recurrenceRule: data.recurrenceRule || null,
      isTopPriority: Boolean(data.isTopPriority),
      workspace: data.workspace || 'PERSONAL',
      estimatedMinutes: data.estimatedMinutes ?? null,
      scheduledTime: data.scheduledTime || null,
      completedAt: data.status === 'DONE' ? new Date() : null,
    },
    include: {
      goal: { select: { id: true, title: true } },
      subtasks: true,
    },
  });

  if (task.goalId) {
    await recalculateGoalProgress(task.goalId);
  }

  return task;
}

export async function updateTask(
  userId: string,
  taskId: string,
  data: {
    title?: string;
    notes?: string | null;
    dueAt?: string | null;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
    goalId?: string | null;
    tags?: string[];
    recurrenceRule?: string | null;
    isTopPriority?: boolean;
    workspace?: 'PERSONAL' | 'PROFESSIONAL';
    estimatedMinutes?: number | null;
    scheduledTime?: string | null;
  }
) {
  const existing = await prisma.task.findFirst({ where: { id: taskId, userId, deletedAt: null } });
  if (!existing) throw new AppError(404, 'Task not found');

  if (data.isTopPriority === true && !existing.isTopPriority) {
    const topCount = await prisma.task.count({
      where: { userId, deletedAt: null, isTopPriority: true, status: { not: 'DONE' } },
    });
    if (topCount >= 3) {
      throw new AppError(400, 'You can mark at most 3 active daily priorities');
    }
  }

  const becomingDone = data.status === 'DONE' && existing.status !== 'DONE';

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.dueAt !== undefined ? { dueAt: data.dueAt ? new Date(data.dueAt) : null } : {}),
      ...(data.priority !== undefined ? { priority: data.priority } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.goalId !== undefined ? { goalId: data.goalId } : {}),
      ...(data.tags !== undefined ? { tags: data.tags } : {}),
      ...(data.recurrenceRule !== undefined ? { recurrenceRule: data.recurrenceRule } : {}),
      ...(data.isTopPriority !== undefined ? { isTopPriority: data.isTopPriority } : {}),
      ...(data.workspace !== undefined ? { workspace: data.workspace } : {}),
      ...(data.estimatedMinutes !== undefined ? { estimatedMinutes: data.estimatedMinutes } : {}),
      ...(data.scheduledTime !== undefined ? { scheduledTime: data.scheduledTime } : {}),
      ...(data.status !== undefined
        ? { completedAt: data.status === 'DONE' ? new Date() : null }
        : {}),
    },
    include: {
      goal: { select: { id: true, title: true } },
      subtasks: { where: { deletedAt: null } },
    },
  });

  // Spawn next occurrence if recurring task was just completed
  if (becomingDone && existing.recurrenceRule && existing.recurrenceRule !== 'NONE') {
    const baseDate = existing.dueAt || new Date();
    await prisma.task.create({
      data: {
        userId,
        goalId: existing.goalId,
        title: existing.title,
        notes: existing.notes,
        dueAt: getNextRecurrenceDate(baseDate, existing.recurrenceRule),
        priority: existing.priority,
        status: 'TODO',
        tags: existing.tags ?? [],
        recurrenceRule: existing.recurrenceRule,
      },
    });
  }

  if (existing.goalId) await recalculateGoalProgress(existing.goalId);
  if (data.goalId && data.goalId !== existing.goalId) {
    await recalculateGoalProgress(data.goalId);
  }

  return updated;
}

export async function deleteTask(userId: string, taskId: string) {
  const existing = await prisma.task.findFirst({ where: { id: taskId, userId, deletedAt: null } });
  if (!existing) throw new AppError(404, 'Task not found');

  await prisma.task.update({
    where: { id: taskId },
    data: { deletedAt: new Date() },
  });

  if (existing.goalId) {
    await recalculateGoalProgress(existing.goalId);
  }
}
