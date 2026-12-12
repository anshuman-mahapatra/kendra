import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { getDevOutbox } from '../lib/mailer';
import { env } from '../config/env';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { authRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import * as authService from '../services/auth.service';
import { invalidateDashboardCache } from '../services/dashboard.service';
import { strongPasswordSchema } from '../config/password';

export const authRouter = Router();
export const meRouter = Router();

const registerSchema = z
  .object({
    email: z.string().email(),
    password: strongPasswordSchema,
    confirmPassword: z.string().optional(),
    name: z.string().min(1).max(120),
    dateOfBirth: z.string().nullable().optional(),
    timezone: z.string().optional(),
    currency: z.string().min(3).max(5).optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

const verifySchema = z.object({
  token: z.string().min(10),
});

const forgotSchema = z.object({
  email: z.string().email(),
});

const resetSchema = z.object({
  token: z.string().min(10),
  newPassword: strongPasswordSchema,
});

authRouter.post(
  '/register',
  authRateLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.registerUser(req.body);
    res.status(201).json({ success: true, data: result });
  })
);

authRouter.post(
  '/verify-email',
  authRateLimiter,
  validateBody(verifySchema),
  asyncHandler(async (req, res) => {
    const result = await authService.verifyEmailToken(req.body.token);
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.loginUser({ ...req.body, ip: req.ip });
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/refresh',
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.rotateRefreshToken(req.body.refreshToken);
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await authService.logoutUser(req.body?.refreshToken);
    res.json({ success: true, data: { loggedOut: true } });
  })
);

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateBody(forgotSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.requestPasswordReset(req.body.email);
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateBody(resetSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.resetPassword(req.body.token, req.body.newPassword);
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/change-password',
  requireAuth,
  authRateLimiter,
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: strongPasswordSchema,
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await authService.changePassword(
      req.user!.id,
      req.body.currentPassword,
      req.body.newPassword
    );
    res.json({ success: true, data: result });
  })
);

if (env.NODE_ENV !== 'production') {
  authRouter.get(
    '/dev-outbox',
    asyncHandler(async (req, res) => {
      const email = typeof req.query.email === 'string' ? req.query.email : undefined;
      res.json({ success: true, data: getDevOutbox(email) });
    })
  );
}

// /me profile routes
meRouter.use(requireAuth);

meRouter.get(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        currency: true,
        locale: true,
        emailVerifiedAt: true,
        dateOfBirth: true,
        role: true,
        isBlocked: true,
        allowedModules: true,
        createdAt: true,
        settings: true,
      },
    });
    res.json({
      success: true,
      data: user
        ? {
            ...user,
            dateOfBirth: user.dateOfBirth ? user.dateOfBirth.toISOString().slice(0, 10) : null,
          }
        : null,
    });
  })
);

const patchMeSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  dateOfBirth: z.string().nullable().optional(),
  timezone: z.string().optional(),
  currency: z.string().min(3).max(5).optional(),
  locale: z.string().optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  quietHoursStart: z.string().nullable().optional(),
  quietHoursEnd: z.string().nullable().optional(),
  notifyEmail: z.boolean().optional(),
  notifyPush: z.boolean().optional(),
  notifyInApp: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  lifeScoreWeights: z
    .object({
      health: z.number().min(0).max(100),
      money: z.number().min(0).max(100),
      focus: z.number().min(0).max(100),
      relationships: z.number().min(0).max(100),
      growth: z.number().min(0).max(100),
    })
    .optional(),
});

meRouter.patch(
  '/',
  validateBody(patchMeSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const {
      name,
      dateOfBirth,
      timezone,
      currency,
      locale,
      theme,
      quietHoursStart,
      quietHoursEnd,
      notifyEmail,
      notifyPush,
      notifyInApp,
      aiEnabled,
      lifeScoreWeights,
    } = req.body;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(dateOfBirth !== undefined
            ? { dateOfBirth: dateOfBirth ? new Date(`${dateOfBirth.slice(0, 10)}T00:00:00Z`) : null }
            : {}),
          ...(timezone !== undefined ? { timezone } : {}),
          ...(currency !== undefined ? { currency } : {}),
          ...(locale !== undefined ? { locale } : {}),
        },
      }),
      prisma.userSettings.upsert({
        where: { userId },
        update: {
          ...(theme !== undefined ? { theme } : {}),
          ...(quietHoursStart !== undefined ? { quietHoursStart } : {}),
          ...(quietHoursEnd !== undefined ? { quietHoursEnd } : {}),
          ...(notifyEmail !== undefined ? { notifyEmail } : {}),
          ...(notifyPush !== undefined ? { notifyPush } : {}),
          ...(notifyInApp !== undefined ? { notifyInApp } : {}),
          ...(aiEnabled !== undefined ? { aiEnabled } : {}),
          ...(lifeScoreWeights !== undefined ? { lifeScoreWeights } : {}),
        },
        create: {
          userId,
          theme: theme ?? 'system',
          quietHoursStart: quietHoursStart ?? '22:00',
          quietHoursEnd: quietHoursEnd ?? '07:00',
          notifyEmail: notifyEmail ?? true,
          notifyPush: notifyPush ?? true,
          notifyInApp: notifyInApp ?? true,
          aiEnabled: aiEnabled ?? false,
          lifeScoreWeights: lifeScoreWeights ?? authService.DEFAULT_LIFE_SCORE_WEIGHTS,
        },
      }),
    ]);

    const updated = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        currency: true,
        locale: true,
        emailVerifiedAt: true,
        dateOfBirth: true,
        role: true,
        isBlocked: true,
        allowedModules: true,
        settings: true,
      },
    });
    invalidateDashboardCache(userId);
    res.json({
      success: true,
      data: updated
        ? {
            ...updated,
            dateOfBirth: updated.dateOfBirth
              ? updated.dateOfBirth.toISOString().slice(0, 10)
              : null,
          }
        : null,
    });
  })
);

meRouter.get(
  '/export',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const data = await authService.exportUserData(req.user!.id);

    if (format === 'csv') {
      const lines = ['section,id,label,value,date'];
      for (const g of data.goals) {
        lines.push(`goal,"${g.id}","${g.title.replace(/"/g, '""')}","${g.progressPct}%",${g.createdAt.toISOString()}`);
      }
      for (const t of data.tasks) {
        lines.push(`task,"${t.id}","${t.title.replace(/"/g, '""')}","${t.status}",${t.createdAt.toISOString()}`);
      }
      for (const tx of data.transactions) {
        lines.push(`transaction,"${tx.id}","${tx.type}","${tx.amount}",${tx.txnDate.toISOString()}`);
      }
      for (const h of data.healthLogs) {
        lines.push(`health,"${h.id}","sleep=${h.sleepHours ?? ''} mood=${h.mood ?? ''}","energy=${h.energy ?? ''}",${h.logDate.toISOString()}`);
      }
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="kendra-export.csv"');
      res.send(lines.join('\n'));
      return;
    }

    res.setHeader('Content-Disposition', 'attachment; filename="kendra-export.json"');
    res.json({ success: true, data });
  })
);

meRouter.delete(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const result = await authService.deleteAccountPermanently(req.user!.id);
    res.json({ success: true, data: result });
  })
);
