import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { encryptField } from '../lib/crypto';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { invalidateDashboardCache } from '../services/dashboard.service';

export const workspaceRouter = Router();
workspaceRouter.use(requireAuth);
workspaceRouter.use((req: AuthenticatedRequest, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.on('finish', () => {
      if (req.user?.id && res.statusCode < 400) {
        invalidateDashboardCache(req.user.id);
      }
    });
  }
  next();
});

const SECRET_PATTERNS = [
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN\s+[A-Z ]*PRIVATE KEY-----/,
  /(?:api_key|secret_key|access_token|password)\s*[:=]\s*\S+/i,
];

function assertNoSecrets(values: Array<string | null | undefined>) {
  for (const v of values) {
    if (!v) continue;
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(v)) {
        throw new AppError(
          400,
          'Security policy: Never store production credentials, private keys, or secrets in Kendra.'
        );
      }
    }
  }
}

// 1. Agenda Events (Up Next timeline)
workspaceRouter.get(
  '/agenda-events',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await prisma.agendaEvent.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }],
      take: 40,
    });
    res.json({ success: true, data });
  })
);

workspaceRouter.post(
  '/agenda-events',
  validateBody(
    z.object({
      title: z.string().min(1).max(200),
      eventDate: z.string(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().optional().nullable(),
      workspace: z.enum(['PERSONAL', 'PROFESSIONAL']).default('PERSONAL'),
      category: z.string().max(60).default('Meeting'),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const ev = await prisma.agendaEvent.create({
      data: {
        userId: req.user!.id,
        title: req.body.title,
        eventDate: new Date(`${req.body.eventDate.slice(0, 10)}T00:00:00Z`),
        startTime: req.body.startTime,
        endTime: req.body.endTime || null,
        workspace: req.body.workspace,
        category: req.body.category,
        notes: req.body.notes || null,
      },
    });
    res.status(201).json({ success: true, data: ev });
  })
);

workspaceRouter.delete(
  '/agenda-events/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.agendaEvent.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// 2. Focus Mode (Pomodoro & Daily Focus Hours)
workspaceRouter.get(
  '/focus-sessions',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const weekStart = new Date(todayStart);
    weekStart.setUTCDate(weekStart.getUTCDate() - 7);

    const sessions = await prisma.focusSession.findMany({
      where: { userId: req.user!.id },
      include: { task: { select: { id: true, title: true } } },
      orderBy: { completedAt: 'desc' },
      take: 30,
    });

    const todayMinutes = sessions
      .filter((s) => s.completedAt >= todayStart)
      .reduce((acc, s) => acc + s.durationMin, 0);
    const weekMinutes = sessions
      .filter((s) => s.completedAt >= weekStart)
      .reduce((acc, s) => acc + s.durationMin, 0);

    res.json({
      success: true,
      data: {
        sessions,
        todayFocusHours: Number((todayMinutes / 60).toFixed(2)),
        weekFocusHours: Number((weekMinutes / 60).toFixed(2)),
        todayMinutes,
      },
    });
  })
);

workspaceRouter.post(
  '/focus-sessions',
  validateBody(
    z.object({
      taskId: z.string().nullable().optional(),
      title: z.string().min(1).max(200),
      durationMin: z.number().int().min(1).max(240),
      mode: z.enum(['POMODORO', 'DEEP_WORK', 'BREAK']).default('POMODORO'),
      workspace: z.enum(['PERSONAL', 'PROFESSIONAL']).default('PERSONAL'),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const created = await prisma.focusSession.create({
      data: {
        userId: req.user!.id,
        taskId: req.body.taskId || null,
        title: req.body.title,
        durationMin: req.body.durationMin,
        mode: req.body.mode,
        workspace: req.body.workspace,
      },
    });
    res.status(201).json({ success: true, data: created });
  })
);

// 3. Life Inbox (Capture anything fast, categorize later)
workspaceRouter.get(
  '/inbox',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const items = await prisma.inboxItem.findMany({
      where: {
        userId: req.user!.id,
        ...(status ? { status } : {}),
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 60,
    });
    res.json({
      success: true,
      data: items.map((i) => ({ ...i, amount: i.amount !== null ? Number(i.amount) : null })),
    });
  })
);

workspaceRouter.post(
  '/inbox',
  validateBody(
    z.object({
      content: z.string().min(1).max(2000),
      kind: z.enum(['IDEA', 'TASK', 'LINK', 'EXPENSE', 'WORK_ISSUE', 'REMINDER']).default('IDEA'),
      workspace: z.enum(['PERSONAL', 'PROFESSIONAL']).default('PERSONAL'),
      url: z.string().max(500).nullable().optional(),
      amount: z.number().nonnegative().nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const item = await prisma.inboxItem.create({
      data: {
        userId: req.user!.id,
        content: req.body.content,
        kind: req.body.kind,
        workspace: req.body.workspace,
        url: req.body.url || null,
        amount: req.body.amount ?? null,
      },
    });
    res.status(201).json({ success: true, data: item });
  })
);

workspaceRouter.post(
  '/inbox/:id/convert',
  validateBody(
    z.object({
      target: z.enum(['TASK', 'REMINDER', 'JOURNAL', 'ARCHIVE']),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const item = await prisma.inboxItem.findFirst({
      where: { id: String(req.params.id), userId },
    });
    if (!item) throw new AppError(404, 'Inbox item not found');

    const target = req.body.target as 'TASK' | 'REMINDER' | 'JOURNAL' | 'ARCHIVE';
    if (target === 'TASK') {
      await prisma.task.create({
        data: {
          userId,
          title: item.content.slice(0, 220),
          workspace: item.workspace,
          dueAt: new Date(),
        },
      });
    } else if (target === 'REMINDER') {
      await prisma.reminder.create({
        data: {
          userId,
          title: item.content.slice(0, 190),
          amount: item.amount ?? null,
          refType: item.kind === 'EXPENSE' ? 'BILL' : 'CUSTOM',
          remindAt: new Date(Date.now() + 86400000),
        },
      });
    } else if (target === 'JOURNAL') {
      await prisma.journalEntry.create({
        data: {
          userId,
          entryDate: new Date(),
          title: 'Captured from Life Inbox',
          contentEncrypted: encryptField(item.content),
          tags: ['inbox'],
        },
      });
    }

    const updated = await prisma.inboxItem.update({
      where: { id: item.id },
      data: {
        status: target === 'ARCHIVE' ? 'ARCHIVED' : 'CONVERTED',
        convertedTo: target,
      },
    });
    res.json({ success: true, data: updated });
  })
);

workspaceRouter.post(
  '/inbox/:id/unarchive',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updated = await prisma.inboxItem.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { status: 'UNTRIAGED', convertedTo: null },
    });
    res.json({ success: true, data: updated });
  })
);

workspaceRouter.delete(
  '/inbox/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.inboxItem.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// 4. Financial Command Center (SIPs, EMIs, Recurring Bills, Net Worth)
workspaceRouter.get(
  '/finance/instruments',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const items = await prisma.financialInstrument.findMany({
      where: { userId: req.user!.id, active: true },
      orderBy: [{ kind: 'asc' }, { createdAt: 'desc' }],
    });

    const mapped = items.map((i) => ({ ...i, amount: Number(i.amount) }));
    const assets = mapped
      .filter((i) => i.kind === 'ASSET' || i.kind === 'SIP')
      .reduce((s, i) => s + i.amount, 0);
    const liabilities = mapped
      .filter((i) => i.kind === 'LIABILITY')
      .reduce((s, i) => s + i.amount, 0);
    const monthlySip = mapped.filter((i) => i.kind === 'SIP').reduce((s, i) => s + i.amount, 0);
    const monthlyEmi = mapped.filter((i) => i.kind === 'EMI').reduce((s, i) => s + i.amount, 0);
    const monthlyBills = mapped
      .filter((i) => i.kind === 'RECURRING_BILL')
      .reduce((s, i) => s + i.amount, 0);

    res.json({
      success: true,
      data: {
        items: mapped,
        totals: {
          assets: Number(assets.toFixed(2)),
          liabilities: Number(liabilities.toFixed(2)),
          netWorth: Number((assets - liabilities).toFixed(2)),
          monthlySip: Number(monthlySip.toFixed(2)),
          monthlyEmi: Number(monthlyEmi.toFixed(2)),
          monthlyBills: Number(monthlyBills.toFixed(2)),
        },
      },
    });
  })
);

workspaceRouter.post(
  '/finance/instruments',
  validateBody(
    z.object({
      name: z.string().min(1).max(160),
      kind: z.enum(['SIP', 'EMI', 'RECURRING_BILL', 'ASSET', 'LIABILITY']),
      amount: z.number().positive(),
      frequency: z.enum(['MONTHLY', 'QUARTERLY', 'YEARLY', 'ONE_TIME']).default('MONTHLY'),
      dueDay: z.number().int().min(1).max(31).nullable().optional(),
      category: z.string().max(80).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    let nextDueAt: Date | null = null;
    if (req.body.dueDay) {
      const now = new Date();
      nextDueAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), req.body.dueDay));
      if (nextDueAt < now) nextDueAt.setUTCMonth(nextDueAt.getUTCMonth() + 1);
    }

    const created = await prisma.financialInstrument.create({
      data: {
        userId,
        name: req.body.name,
        kind: req.body.kind,
        amount: req.body.amount.toFixed(2),
        frequency: req.body.frequency,
        dueDay: req.body.dueDay ?? null,
        category: req.body.category || null,
        nextDueAt,
      },
    });

    // Auto-create a reminder for recurring bills / EMIs
    if ((req.body.kind === 'RECURRING_BILL' || req.body.kind === 'EMI') && nextDueAt) {
      await prisma.reminder.create({
        data: {
          userId,
          refType: 'BILL',
          refId: created.id,
          title: `${req.body.name} (${req.body.kind})`,
          amount: req.body.amount.toFixed(2),
          remindAt: nextDueAt,
          channel: 'BOTH',
        },
      });
    }

    res.status(201).json({ success: true, data: created });
  })
);

workspaceRouter.delete(
  '/finance/instruments/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.financialInstrument.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

// 5. DevOps Control Center (Professional / Company-authorized read-only metadata ONLY)
workspaceRouter.get(
  '/devops/overview',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const [resources, incidents, commands] = await Promise.all([
      prisma.devOpsResource.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      prisma.devOpsIncident.findMany({
        where: { userId },
        include: { resource: { select: { id: true, name: true } } },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.devOpsCommand.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    ]);

    res.json({
      success: true,
      data: {
        boundaryNotice:
          'Professional Workspace — Company-authorized read-only metadata only. Never store production credentials, private keys, or API tokens.',
        resources,
        incidents,
        commands,
      },
    });
  })
);

workspaceRouter.post(
  '/devops/resources',
  validateBody(
    z.object({
      name: z.string().min(1).max(160),
      provider: z.enum(['AWS', 'VERCEL', 'LINUX', 'K8S', 'DB']).default('AWS'),
      resourceType: z.string().min(1).max(60).default('EC2'),
      environment: z.string().min(1).max(40).default('PRODUCTION'),
      regionOrHost: z.string().max(160).nullable().optional(),
      backupStatus: z.enum(['OK', 'PENDING', 'FAILED']).default('OK'),
      sslExpiresAt: z.string().nullable().optional(),
      status: z.enum(['HEALTHY', 'DEGRADED', 'MAINTENANCE']).default('HEALTHY'),
      notes: z.string().max(1000).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    assertNoSecrets([req.body.name, req.body.regionOrHost, req.body.notes]);
    const created = await prisma.devOpsResource.create({
      data: {
        userId: req.user!.id,
        name: req.body.name,
        provider: req.body.provider,
        resourceType: req.body.resourceType,
        environment: req.body.environment,
        regionOrHost: req.body.regionOrHost || null,
        backupStatus: req.body.backupStatus,
        lastBackupAt: req.body.backupStatus === 'OK' ? new Date() : null,
        sslExpiresAt: req.body.sslExpiresAt ? new Date(`${req.body.sslExpiresAt.slice(0, 10)}T00:00:00Z`) : null,
        status: req.body.status,
        notes: req.body.notes || null,
      },
    });
    res.status(201).json({ success: true, data: created });
  })
);

workspaceRouter.patch(
  '/devops/resources/:id',
  validateBody(
    z.object({
      backupStatus: z.enum(['OK', 'PENDING', 'FAILED']).optional(),
      status: z.enum(['HEALTHY', 'DEGRADED', 'MAINTENANCE']).optional(),
      environment: z.string().min(1).max(40).optional(),
      sslExpiresAt: z.string().nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    assertNoSecrets([req.body.notes]);
    const updated = await prisma.devOpsResource.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: {
        ...(req.body.backupStatus !== undefined
          ? {
              backupStatus: req.body.backupStatus,
              ...(req.body.backupStatus === 'OK' ? { lastBackupAt: new Date() } : {}),
            }
          : {}),
        ...(req.body.status !== undefined ? { status: req.body.status } : {}),
        ...(req.body.environment !== undefined ? { environment: req.body.environment } : {}),
        ...(req.body.sslExpiresAt !== undefined
          ? {
              sslExpiresAt: req.body.sslExpiresAt
                ? new Date(`${req.body.sslExpiresAt.slice(0, 10)}T00:00:00Z`)
                : null,
            }
          : {}),
        ...(req.body.notes !== undefined ? { notes: req.body.notes || null } : {}),
      },
    });
    res.json({ success: true, data: updated });
  })
);

workspaceRouter.post(
  '/inbox/:id/unarchive',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const updated = await prisma.inboxItem.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { status: 'UNTRIAGED', convertedTo: null },
    });
    res.json({ success: true, data: updated });
  })
);

workspaceRouter.delete(
  '/devops/resources/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.devOpsResource.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);

workspaceRouter.post(
  '/devops/incidents',
  validateBody(
    z.object({
      resourceId: z.string().nullable().optional(),
      title: z.string().min(1).max(200),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
      summary: z.string().max(1000).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    assertNoSecrets([req.body.title, req.body.summary]);
    const inc = await prisma.devOpsIncident.create({
      data: {
        userId: req.user!.id,
        resourceId: req.body.resourceId || null,
        title: req.body.title,
        severity: req.body.severity,
        summary: req.body.summary || null,
      },
    });
    res.status(201).json({ success: true, data: inc });
  })
);

workspaceRouter.patch(
  '/devops/incidents/:id',
  validateBody(
    z.object({
      status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED']).optional(),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
      summary: z.string().max(1000).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    assertNoSecrets([req.body.summary]);
    const updated = await prisma.devOpsIncident.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: {
        ...(req.body.status !== undefined
          ? {
              status: req.body.status,
              resolvedAt: req.body.status === 'RESOLVED' ? new Date() : null,
            }
          : {}),
        ...(req.body.severity !== undefined ? { severity: req.body.severity } : {}),
        ...(req.body.summary !== undefined ? { summary: req.body.summary || null } : {}),
      },
    });
    res.json({ success: true, data: updated });
  })
);

workspaceRouter.post(
  '/devops/commands',
  validateBody(
    z.object({
      title: z.string().min(1).max(160),
      category: z.string().max(60).default('Diagnostics'),
      command: z.string().min(1).max(1000),
      notes: z.string().max(500).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    assertNoSecrets([req.body.command, req.body.notes]);
    const cmd = await prisma.devOpsCommand.create({
      data: {
        userId: req.user!.id,
        title: req.body.title,
        category: req.body.category,
        command: req.body.command,
        notes: req.body.notes || null,
      },
    });
    res.status(201).json({ success: true, data: cmd });
  })
);

workspaceRouter.delete(
  '/devops/commands/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await prisma.devOpsCommand.deleteMany({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    res.json({ success: true, data: { deleted: true } });
  })
);
