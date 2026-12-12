import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { aiRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import * as dashboardService from '../services/dashboard.service';
import * as goalsService from '../services/goals.service';
import * as tasksService from '../services/tasks.service';
import * as habitsService from '../services/habits.service';
import * as reviewsService from '../services/reviews.service';
import * as insightsService from '../services/insights.service';
import { processDueReminders } from '../services/notifications.service';

export const coreRouter = Router();
coreRouter.use(requireAuth);
coreRouter.use((req: AuthenticatedRequest, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.on('finish', () => {
      if (req.user?.id && res.statusCode < 400) {
        dashboardService.invalidateDashboardCache(req.user.id);
      }
    });
  }
  next();
});

// Dashboard
coreRouter.get(
  '/dashboard/today',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const ws =
      typeof req.query.workspace === 'string' && req.query.workspace !== 'ALL'
        ? req.query.workspace
        : 'ALL';
    const data = await dashboardService.getDashboardToday(req.user!.id, ws);
    res.json({ success: true, data });
  })
);

coreRouter.get(
  '/dashboard/score',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await dashboardService.getLifeScore(req.user!.id);
    res.json({ success: true, data });
  })
);

// Goals
const goalSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  category: z.string().max(60).optional(),
  targetDate: z.string().nullable().optional(),
  targetAmount: z.number().nonnegative().nullable().optional(),
  currentAmount: z.number().nonnegative().nullable().optional(),
});

coreRouter.get(
  '/goals',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await goalsService.listGoals(req.user!.id);
    res.json({ success: true, data });
  })
);

coreRouter.post(
  '/goals',
  validateBody(goalSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await goalsService.createGoal(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

coreRouter.patch(
  '/goals/:id',
  validateBody(
    goalSchema.partial().extend({
      status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await goalsService.updateGoal(req.user!.id, String(req.params.id), req.body);
    res.json({ success: true, data });
  })
);

coreRouter.delete(
  '/goals/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await goalsService.deleteGoal(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);

coreRouter.post(
  '/goals/:id/milestones',
  validateBody(z.object({ title: z.string().min(1).max(200), dueDate: z.string().nullable().optional() })),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await goalsService.addMilestone(req.user!.id, String(req.params.id), req.body);
    res.status(201).json({ success: true, data });
  })
);

coreRouter.patch(
  '/milestones/:id',
  validateBody(z.object({ done: z.boolean() })),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await goalsService.toggleMilestone(req.user!.id, String(req.params.id), req.body.done);
    res.json({ success: true, data });
  })
);

// Tasks
const taskSchema = z.object({
  title: z.string().min(1).max(250),
  notes: z.string().max(4000).optional(),
  dueAt: z.string().nullable().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  goalId: z.string().nullable().optional(),
  parentTaskId: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  recurrenceRule: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).nullable().optional(),
  isTopPriority: z.boolean().optional(),
  workspace: z.enum(['PERSONAL', 'PROFESSIONAL']).optional(),
  estimatedMinutes: z.number().int().min(5).max(480).nullable().optional(),
  scheduledTime: z.string().max(10).nullable().optional(),
});

coreRouter.get(
  '/tasks',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await tasksService.listTasks(req.user!.id, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      priority: typeof req.query.priority === 'string' ? req.query.priority : undefined,
      goalId: typeof req.query.goalId === 'string' ? req.query.goalId : undefined,
      workspace: typeof req.query.workspace === 'string' ? req.query.workspace : undefined,
    });
    res.json({ success: true, data });
  })
);

coreRouter.post(
  '/tasks',
  validateBody(taskSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await tasksService.createTask(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

coreRouter.patch(
  '/tasks/:id',
  validateBody(taskSchema.partial().extend({ notes: z.string().max(4000).nullable().optional() })),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await tasksService.updateTask(req.user!.id, String(req.params.id), req.body);
    res.json({ success: true, data });
  })
);

coreRouter.delete(
  '/tasks/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await tasksService.deleteTask(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);

// Habits
const habitSchema = z.object({
  title: z.string().min(1).max(200),
  frequency: z.enum(['DAILY', 'WEEKLY', 'CUSTOM']).optional(),
  customDays: z.array(z.number().int().min(0).max(6)).optional(),
  reminderTime: z.string().nullable().optional(),
  goalId: z.string().nullable().optional(),
});

coreRouter.get(
  '/habits',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await habitsService.listHabits(req.user!.id);
    res.json({ success: true, data });
  })
);

coreRouter.post(
  '/habits',
  validateBody(habitSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await habitsService.createHabit(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

coreRouter.post(
  '/habits/:id/check-in',
  validateBody(
    z.object({
      date: z.string().optional(),
      status: z.enum(['DONE', 'REST', 'SKIPPED']).default('DONE'),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await habitsService.checkInHabit(req.user!.id, String(req.params.id), req.body);
    res.json({ success: true, data });
  })
);

coreRouter.delete(
  '/habits/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await habitsService.deleteHabit(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);

// Weekly Reviews
coreRouter.get(
  '/reviews/current',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await reviewsService.getCurrentReview(req.user!.id);
    res.json({ success: true, data });
  })
);

coreRouter.post(
  '/reviews',
  validateBody(
    z.object({
      weekStart: z.string().optional(),
      reflections: z.object({
        wins: z.string().optional(),
        challenges: z.string().optional(),
        lessons: z.string().optional(),
      }),
      nextPriorities: z.array(z.string()).max(5),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await reviewsService.saveWeeklyReview(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

// Insights & AI Assistant
coreRouter.get(
  '/insights',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await insightsService.generateRuleBasedInsights(req.user!.id);
    res.json({ success: true, data });
  })
);

coreRouter.post(
  '/ai/chat',
  aiRateLimiter,
  validateBody(z.object({ prompt: z.string().min(1).max(1000) })),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await insightsService.chatWithAssistant(req.user!.id, req.body.prompt);
    res.json({ success: true, data });
  })
);

// Notifications & Reminders
coreRouter.get(
  '/notifications',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    res.json({ success: true, data });
  })
);

coreRouter.patch(
  '/notifications/:id/read',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updated = await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { readAt: new Date() },
    });
    res.json({ success: true, data: updated });
  })
);

coreRouter.post(
  '/notifications/read-all',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ success: true, data: { marked: true } });
  })
);

coreRouter.get(
  '/reminders',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const data = await prisma.reminder.findMany({
      where: {
        userId: req.user!.id,
        ...(from || to
          ? {
              remindAt: {
                ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
              },
            }
          : {}),
      },
      orderBy: { remindAt: 'asc' },
      take: 500,
    });
    res.json({ success: true, data });
  })
);

coreRouter.get(
  '/calendar/range',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const now = new Date();
    const defaultStart = `${now.getUTCFullYear()}-01-01`;
    const defaultEnd = `${now.getUTCFullYear() + 3}-12-31`;
    const startStr = typeof req.query.start === 'string' ? req.query.start.slice(0, 10) : defaultStart;
    const endStr = typeof req.query.end === 'string' ? req.query.end.slice(0, 10) : defaultEnd;

    const startDate = new Date(`${startStr}T00:00:00Z`);
    const endDate = new Date(`${endStr}T23:59:59Z`);
    const userId = req.user!.id;

    const [reminders, tasks, agendaEvents] = await Promise.all([
      prisma.reminder.findMany({
        where: { userId, remindAt: { gte: startDate, lte: endDate } },
        orderBy: { remindAt: 'asc' },
      }),
      prisma.task.findMany({
        where: { userId, deletedAt: null, parentTaskId: null, dueAt: { gte: startDate, lte: endDate } },
        orderBy: { dueAt: 'asc' },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          dueAt: true,
          scheduledTime: true,
          estimatedMinutes: true,
          workspace: true,
        },
      }),
      prisma.agendaEvent.findMany({
        where: { userId, eventDate: { gte: startDate, lte: endDate } },
        orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }],
      }),
    ]);

    res.json({
      success: true,
      data: {
        start: startStr,
        end: endStr,
        reminders: reminders.map((r) => ({ ...r, amount: r.amount !== null ? Number(r.amount) : null })),
        tasks,
        agendaEvents,
      },
    });
  })
);

coreRouter.delete(
  '/reminders/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.reminder.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

coreRouter.post(
  '/reminders',
  validateBody(
    z.object({
      title: z.string().min(1).max(200),
      amount: z.number().nonnegative().nullable().optional(),
      remindAt: z.string(),
      refType: z.enum(['TASK', 'HABIT', 'DOCUMENT', 'BILL', 'CUSTOM']).default('CUSTOM'),
      channel: z.enum(['IN_APP', 'EMAIL', 'BOTH']).default('BOTH'),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const reminder = await prisma.reminder.create({
      data: {
        userId: req.user!.id,
        title: req.body.title,
        amount: req.body.amount ?? null,
        remindAt: new Date(req.body.remindAt),
        refType: req.body.refType,
        channel: req.body.channel,
      },
    });
    await processDueReminders();
    res.status(201).json({ success: true, data: reminder });
  })
);

coreRouter.post(
  '/reminders/:id/complete',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updated = await prisma.reminder.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { completedAt: new Date(), sentAt: new Date() },
    });
    res.json({ success: true, data: updated });
  })
);

coreRouter.post(
  '/reminders/:id/reopen',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updated = await prisma.reminder.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { completedAt: null },
    });
    res.json({ success: true, data: updated });
  })
);
