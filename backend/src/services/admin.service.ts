import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { ALL_MODULE_KEYS, ModuleKey, normalizeAllowedModules } from '../config/modules';
import { deleteUserStorage } from '../lib/storage';
import { AppError } from '../middleware/errorHandler';
import { DEFAULT_LIFE_SCORE_WEIGHTS } from './auth.service';
import { invalidateDashboardCache } from './dashboard.service';

const DEFAULT_CATEGORIES: Array<{ name: string; type: 'INCOME' | 'EXPENSE' }> = [
  { name: 'Salary', type: 'INCOME' },
  { name: 'Freelance', type: 'INCOME' },
  { name: 'Investments', type: 'INCOME' },
  { name: 'Food & Dining', type: 'EXPENSE' },
  { name: 'Groceries', type: 'EXPENSE' },
  { name: 'Housing & Rent', type: 'EXPENSE' },
  { name: 'Transport', type: 'EXPENSE' },
  { name: 'Utilities & Bills', type: 'EXPENSE' },
  { name: 'Health & Fitness', type: 'EXPENSE' },
  { name: 'Entertainment', type: 'EXPENSE' },
  { name: 'Shopping', type: 'EXPENSE' },
];

export const EXPLORABLE_TABLES = [
  'users',
  'goals',
  'tasks',
  'habits',
  'transactions',
  'budgets',
  'healthLogs',
  'journalEntries',
  'reviews',
  'documents',
  'focusSessions',
  'inboxItems',
  'agendaEvents',
  'financialInstruments',
  'devOpsResources',
  'devOpsIncidents',
  'notifications',
  'reminders',
  'auditLogs',
] as const;

export type ExplorableTable = (typeof EXPLORABLE_TABLES)[number];

export async function getAdminOverview() {
  const dbStart = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - dbStart;

  const [
    users,
    admins,
    blockedUsers,
    goals,
    tasks,
    habits,
    habitLogs,
    accounts,
    transactions,
    budgets,
    healthLogs,
    journalEntries,
    reviews,
    documents,
    reminders,
    notifications,
    insights,
    focusSessions,
    inboxItems,
    agendaEvents,
    financialInstruments,
    devOpsResources,
    devOpsIncidents,
    devOpsCommands,
    auditLogs,
    recentLogsCount24h,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'ADMIN' } }),
    prisma.user.count({ where: { isBlocked: true } }),
    prisma.goal.count(),
    prisma.task.count({ where: { deletedAt: null } }),
    prisma.habit.count(),
    prisma.habitLog.count(),
    prisma.account.count(),
    prisma.transaction.count({ where: { deletedAt: null } }),
    prisma.budget.count(),
    prisma.healthLog.count(),
    prisma.journalEntry.count(),
    prisma.review.count(),
    prisma.document.count(),
    prisma.reminder.count(),
    prisma.notification.count(),
    prisma.insight.count(),
    prisma.focusSession.count(),
    prisma.inboxItem.count(),
    prisma.agendaEvent.count(),
    prisma.financialInstrument.count(),
    prisma.devOpsResource.count(),
    prisma.devOpsIncident.count(),
    prisma.devOpsCommand.count(),
    prisma.auditLog.count(),
    prisma.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 86400000) } } }),
  ]);

  return {
    system: {
      service: 'kendra-api',
      nodeEnv: env.NODE_ENV,
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
      dbLatencyMs,
      timestamp: new Date().toISOString(),
    },
    modules: [...ALL_MODULE_KEYS],
    counts: {
      users,
      admins,
      blockedUsers,
      goals,
      tasks,
      habits,
      habitLogs,
      accounts,
      transactions,
      budgets,
      healthLogs,
      journalEntries,
      reviews,
      documents,
      reminders,
      notifications,
      insights,
      focusSessions,
      inboxItems,
      agendaEvents,
      financialInstruments,
      devOpsResources,
      devOpsIncidents,
      devOpsCommands,
      auditLogs,
      recentLogsCount24h,
    },
  };
}

export async function listAdminUsers(filters: { q?: string; role?: string; status?: string }) {
  const where: Prisma.UserWhereInput = {};
  if (filters.q?.trim()) {
    const q = filters.q.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (filters.role === 'ADMIN' || filters.role === 'USER') {
    where.role = filters.role;
  }
  if (filters.status === 'blocked') {
    where.isBlocked = true;
  } else if (filters.status === 'active') {
    where.isBlocked = false;
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      email: true,
      name: true,
      timezone: true,
      currency: true,
      locale: true,
      role: true,
      isBlocked: true,
      blockedReason: true,
      allowedModules: true,
      emailVerifiedAt: true,
      lastActiveAt: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          goals: true,
          tasks: true,
          habits: true,
          transactions: true,
          healthLogs: true,
          journalEntries: true,
          focusSessions: true,
          auditLogs: true,
          devOpsResources: true,
        },
      },
    },
  });

  return users.map((u) => ({
    ...u,
    allowedModules: normalizeAllowedModules(u.allowedModules),
  }));
}

export async function createAdminUser(
  actorId: string,
  input: {
    email: string;
    password: string;
    name: string;
    role?: 'USER' | 'ADMIN';
    timezone?: string;
    currency?: string;
    locale?: string;
    verified?: boolean;
    allowedModules?: ModuleKey[] | null;
  }
) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const allowedJson =
    input.allowedModules && input.allowedModules.length < ALL_MODULE_KEYS.length
      ? input.allowedModules
      : Prisma.JsonNull;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        name: input.name.trim(),
        role: input.role ?? 'USER',
        timezone: input.timezone || 'Asia/Kolkata',
        currency: input.currency || 'INR',
        locale: input.locale || 'en-IN',
        emailVerifiedAt: input.verified === false ? null : new Date(),
        allowedModules: allowedJson,
      },
    });

    await tx.userSettings.create({
      data: {
        userId: user.id,
        lifeScoreWeights: DEFAULT_LIFE_SCORE_WEIGHTS,
      },
    });

    await tx.account.createMany({
      data: [
        { userId: user.id, name: 'Main Bank', type: 'BANK', openingBalance: 0 },
        { userId: user.id, name: 'Cash Wallet', type: 'CASH', openingBalance: 0 },
      ],
    });

    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({ userId: user.id, name: c.name, type: c.type })),
    });

    await tx.notification.create({
      data: {
        userId: user.id,
        type: 'SYSTEM',
        title: 'Welcome to Kendra Command Center',
        body: 'Your account was provisioned by an administrator. Start organizing priorities and habits anytime.',
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: 'ADMIN_USER_CREATED',
        metadata: { targetUserId: user.id, targetEmail: user.email, role: user.role },
      },
    });

    return user;
  });

  return {
    id: created.id,
    email: created.email,
    name: created.name,
    role: created.role,
    timezone: created.timezone,
    currency: created.currency,
    locale: created.locale,
    isBlocked: created.isBlocked,
    allowedModules: normalizeAllowedModules(created.allowedModules),
    emailVerifiedAt: created.emailVerifiedAt,
    createdAt: created.createdAt,
  };
}

export async function updateAdminUser(
  actorId: string,
  targetUserId: string,
  input: {
    name?: string;
    email?: string;
    timezone?: string;
    currency?: string;
    locale?: string;
    role?: 'USER' | 'ADMIN';
    verified?: boolean;
    allowedModules?: ModuleKey[] | null;
  }
) {
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new AppError(404, 'User not found');

  if (input.role === 'USER' && target.role === 'ADMIN') {
    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    if (adminCount <= 1) {
      throw new AppError(400, 'Cannot remove the last remaining administrator.');
    }
  }

  let normalizedEmail: string | undefined;
  if (input.email !== undefined) {
    normalizedEmail = input.email.trim().toLowerCase();
    if (normalizedEmail !== target.email) {
      const conflict = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (conflict) throw new AppError(409, 'Another account already uses this email');
    }
  }

  let allowedModulesUpdate: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined;
  if (input.allowedModules !== undefined) {
    if (
      input.allowedModules === null ||
      input.allowedModules.length === ALL_MODULE_KEYS.length
    ) {
      allowedModulesUpdate = Prisma.JsonNull;
    } else {
      allowedModulesUpdate = Array.from(new Set(input.allowedModules));
    }
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.verified !== undefined
        ? { emailVerifiedAt: input.verified ? target.emailVerifiedAt ?? new Date() : null }
        : {}),
      ...(allowedModulesUpdate !== undefined ? { allowedModules: allowedModulesUpdate } : {}),
    },
    select: {
      id: true,
      email: true,
      name: true,
      timezone: true,
      currency: true,
      locale: true,
      role: true,
      isBlocked: true,
      blockedReason: true,
      allowedModules: true,
      emailVerifiedAt: true,
      lastActiveAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'ADMIN_USER_UPDATED',
      metadata: {
        targetUserId,
        targetEmail: updated.email,
        fields: Object.keys(input),
      },
    },
  });

  invalidateDashboardCache(targetUserId);
  return {
    ...updated,
    allowedModules: normalizeAllowedModules(updated.allowedModules),
  };
}

export async function resetUserPassword(actorId: string, targetUserId: string, newPassword: string) {
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new AppError(404, 'User not found');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.notification.create({
      data: {
        userId: targetUserId,
        type: 'SYSTEM',
        title: 'Password Reset by Administrator',
        body: 'Your account password was reset by an administrator. Sign in with the new password and update it in Settings.',
      },
    }),
    prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'ADMIN_PASSWORD_RESET',
        metadata: { targetUserId, targetEmail: target.email },
      },
    }),
  ]);

  return { reset: true, userId: targetUserId };
}

export async function setUserBlocked(
  actorId: string,
  targetUserId: string,
  isBlocked: boolean,
  blockedReason?: string
) {
  if (actorId === targetUserId && isBlocked) {
    throw new AppError(400, 'You cannot block your own administrator account.');
  }

  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new AppError(404, 'User not found');

  await prisma.$transaction([
    prisma.user.update({
      where: { id: targetUserId },
      data: {
        isBlocked,
        blockedReason: isBlocked ? blockedReason?.trim() || 'Blocked by administrator' : null,
      },
    }),
    ...(isBlocked
      ? [
          prisma.refreshToken.updateMany({
            where: { userId: targetUserId, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ]
      : []),
    prisma.auditLog.create({
      data: {
        userId: actorId,
        action: isBlocked ? 'ADMIN_USER_BLOCKED' : 'ADMIN_USER_UNBLOCKED',
        metadata: { targetUserId, targetEmail: target.email, reason: blockedReason || null },
      },
    }),
  ]);

  return { userId: targetUserId, isBlocked };
}

export async function deleteUserByAdmin(actorId: string, targetUserId: string) {
  if (actorId === targetUserId) {
    throw new AppError(400, 'You cannot delete your own active administrator account.');
  }
  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new AppError(404, 'User not found');

  deleteUserStorage(targetUserId);
  await prisma.$transaction([
    prisma.user.delete({ where: { id: targetUserId } }),
    prisma.auditLog.create({
      data: {
        userId: actorId,
        action: 'ADMIN_USER_DELETED',
        metadata: { deletedUserId: targetUserId, deletedEmail: target.email },
      },
    }),
  ]);

  return { deleted: true, userId: targetUserId };
}

export async function listUsageLogs(filters: {
  userId?: string;
  action?: string;
  limit?: number;
}) {
  const take = Math.min(Math.max(filters.limit || 150, 1), 500);
  const where: Prisma.AuditLogWhereInput = {};
  if (filters.userId?.trim()) where.userId = filters.userId.trim();
  if (filters.action?.trim()) {
    where.action = { contains: filters.action.trim(), mode: 'insensitive' };
  }

  const [logs, actionGroups] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      take,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, isBlocked: true },
        },
      },
    }),
    prisma.auditLog.groupBy({
      by: ['action'],
      _count: { action: true },
      orderBy: { _count: { action: 'desc' } },
      take: 12,
    }),
  ]);

  return {
    logs,
    topActions: actionGroups.map((g) => ({ action: g.action, count: g._count.action })),
  };
}

export async function exploreDatabaseTable(table: ExplorableTable, q?: string, limit = 50) {
  const take = Math.min(Math.max(limit, 1), 100);
  const query = q?.trim().toLowerCase() || '';

  let rows: Array<Record<string, unknown>> = [];
  switch (table) {
    case 'users': {
      const list = await prisma.user.findMany({
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isBlocked: true,
          blockedReason: true,
          allowedModules: true,
          timezone: true,
          currency: true,
          lastActiveAt: true,
          createdAt: true,
        },
      });
      rows = list as unknown as Array<Record<string, unknown>>;
      break;
    }
    case 'goals':
      rows = (await prisma.goal.findMany({ take, orderBy: { createdAt: 'desc' } })) as unknown as Array<
        Record<string, unknown>
      >;
      break;
    case 'tasks':
      rows = (await prisma.task.findMany({ take, orderBy: { createdAt: 'desc' } })) as unknown as Array<
        Record<string, unknown>
      >;
      break;
    case 'habits':
      rows = (await prisma.habit.findMany({ take, orderBy: { createdAt: 'desc' } })) as unknown as Array<
        Record<string, unknown>
      >;
      break;
    case 'transactions':
      rows = (await prisma.transaction.findMany({
        take,
        orderBy: { txnDate: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'budgets':
      rows = (await prisma.budget.findMany({ take, orderBy: { createdAt: 'desc' } })) as unknown as Array<
        Record<string, unknown>
      >;
      break;
    case 'healthLogs':
      rows = (await prisma.healthLog.findMany({
        take,
        orderBy: { logDate: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'journalEntries': {
      const entries = await prisma.journalEntry.findMany({
        take,
        orderBy: { entryDate: 'desc' },
        select: {
          id: true,
          userId: true,
          entryDate: true,
          title: true,
          mood: true,
          tags: true,
          createdAt: true,
        },
      });
      // Strictly avoid decrypting private user journal content in Admin DB explorer
      rows = entries.map((e) => ({ ...e, content: '[AES-256-GCM Encrypted]' }));
      break;
    }
    case 'reviews':
      rows = (await prisma.review.findMany({
        take,
        orderBy: { weekStart: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'documents':
      rows = (await prisma.document.findMany({
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          userId: true,
          title: true,
          category: true,
          mimeType: true,
          sizeBytes: true,
          expiryDate: true,
          createdAt: true,
        },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'focusSessions':
      rows = (await prisma.focusSession.findMany({
        take,
        orderBy: { completedAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'inboxItems':
      rows = (await prisma.inboxItem.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'agendaEvents':
      rows = (await prisma.agendaEvent.findMany({
        take,
        orderBy: { eventDate: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'financialInstruments':
      rows = (await prisma.financialInstrument.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'devOpsResources':
      rows = (await prisma.devOpsResource.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'devOpsIncidents':
      rows = (await prisma.devOpsIncident.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'notifications':
      rows = (await prisma.notification.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'reminders':
      rows = (await prisma.reminder.findMany({
        take,
        orderBy: { remindAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
    case 'auditLogs':
      rows = (await prisma.auditLog.findMany({
        take,
        orderBy: { createdAt: 'desc' },
      })) as unknown as Array<Record<string, unknown>>;
      break;
  }

  if (query) {
    rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(query));
  }

  return { table, count: rows.length, rows };
}

export async function deleteDatabaseRecord(
  actorId: string,
  table: ExplorableTable,
  id: string
) {
  if (table === 'users' && id === actorId) {
    throw new AppError(400, 'Cannot delete your own active administrator account.');
  }

  switch (table) {
    case 'users':
      deleteUserStorage(id);
      await prisma.user.delete({ where: { id } });
      break;
    case 'goals':
      await prisma.goal.delete({ where: { id } });
      break;
    case 'tasks':
      await prisma.task.delete({ where: { id } });
      break;
    case 'habits':
      await prisma.habit.delete({ where: { id } });
      break;
    case 'transactions':
      await prisma.transaction.delete({ where: { id } });
      break;
    case 'budgets':
      await prisma.budget.delete({ where: { id } });
      break;
    case 'healthLogs':
      await prisma.healthLog.delete({ where: { id } });
      break;
    case 'journalEntries':
      await prisma.journalEntry.delete({ where: { id } });
      break;
    case 'reviews':
      await prisma.review.delete({ where: { id } });
      break;
    case 'documents':
      await prisma.document.delete({ where: { id } });
      break;
    case 'focusSessions':
      await prisma.focusSession.delete({ where: { id } });
      break;
    case 'inboxItems':
      await prisma.inboxItem.delete({ where: { id } });
      break;
    case 'agendaEvents':
      await prisma.agendaEvent.delete({ where: { id } });
      break;
    case 'financialInstruments':
      await prisma.financialInstrument.delete({ where: { id } });
      break;
    case 'devOpsResources':
      await prisma.devOpsResource.delete({ where: { id } });
      break;
    case 'devOpsIncidents':
      await prisma.devOpsIncident.delete({ where: { id } });
      break;
    case 'notifications':
      await prisma.notification.delete({ where: { id } });
      break;
    case 'reminders':
      await prisma.reminder.delete({ where: { id } });
      break;
    case 'auditLogs':
      await prisma.auditLog.delete({ where: { id } });
      break;
  }

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'ADMIN_DB_RECORD_DELETED',
      metadata: { table, recordId: id },
    },
  });

  return { deleted: true, table, id };
}

export async function broadcastNotification(
  actorId: string,
  input: { title: string; body: string; userId?: string }
) {
  let targetUserIds: string[] = [];
  if (input.userId) {
    targetUserIds = [input.userId];
  } else {
    const activeUsers = await prisma.user.findMany({
      where: { isBlocked: false },
      select: { id: true },
    });
    targetUserIds = activeUsers.map((u) => u.id);
  }

  if (targetUserIds.length > 0) {
    await prisma.notification.createMany({
      data: targetUserIds.map((uid) => ({
        userId: uid,
        type: 'SYSTEM',
        title: input.title.trim(),
        body: input.body.trim(),
      })),
    });
  }

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'ADMIN_BROADCAST_NOTIFICATION',
      metadata: { recipients: targetUserIds.length, title: input.title },
    },
  });

  return { sentCount: targetUserIds.length };
}
