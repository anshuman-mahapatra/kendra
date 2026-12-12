import { Router } from 'express';
import { z } from 'zod';
import { ALL_MODULE_KEYS } from '../config/modules';
import { AuthenticatedRequest, requireAdmin, requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { strongPasswordSchema } from '../config/password';
import * as adminService from '../services/admin.service';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const moduleKeyEnum = z.enum(ALL_MODULE_KEYS);

const createUserSchema = z.object({
  email: z.string().email(),
  password: strongPasswordSchema,
  name: z.string().min(1).max(120),
  role: z.enum(['USER', 'ADMIN']).optional(),
  timezone: z.string().optional(),
  currency: z.string().min(3).max(5).optional(),
  locale: z.string().optional(),
  verified: z.boolean().optional(),
  allowedModules: z.array(moduleKeyEnum).nullable().optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  timezone: z.string().optional(),
  currency: z.string().min(3).max(5).optional(),
  locale: z.string().optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  verified: z.boolean().optional(),
  allowedModules: z.array(moduleKeyEnum).nullable().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: strongPasswordSchema,
});

const blockSchema = z.object({
  isBlocked: z.boolean(),
  blockedReason: z.string().max(300).optional(),
});

const broadcastSchema = z.object({
  title: z.string().min(1).max(160),
  body: z.string().min(1).max(1000),
  userId: z.string().optional(),
});

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const data = await adminService.getAdminOverview();
    res.json({ success: true, data });
  })
);

adminRouter.get(
  '/users',
  asyncHandler(async (req, res) => {
    const data = await adminService.listAdminUsers({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    res.json({ success: true, data });
  })
);

adminRouter.post(
  '/users',
  validateBody(createUserSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.createAdminUser(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

adminRouter.patch(
  '/users/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.updateAdminUser(req.user!.id, String(req.params.id), req.body);
    res.json({ success: true, data });
  })
);

adminRouter.post(
  '/users/:id/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.resetUserPassword(
      req.user!.id,
      String(req.params.id),
      req.body.newPassword
    );
    res.json({ success: true, data });
  })
);

adminRouter.post(
  '/users/:id/block',
  validateBody(blockSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.setUserBlocked(
      req.user!.id,
      String(req.params.id),
      req.body.isBlocked,
      req.body.blockedReason
    );
    res.json({ success: true, data });
  })
);

adminRouter.delete(
  '/users/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.deleteUserByAdmin(req.user!.id, String(req.params.id));
    res.json({ success: true, data });
  })
);

adminRouter.get(
  '/logs',
  asyncHandler(async (req, res) => {
    const data = await adminService.listUsageLogs({
      userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined,
    });
    res.json({ success: true, data });
  })
);

adminRouter.get(
  '/db/:table',
  asyncHandler(async (req, res) => {
    const table = req.params.table as adminService.ExplorableTable;
    if (!adminService.EXPLORABLE_TABLES.includes(table)) {
      throw new AppError(400, `Unsupported database table: ${table}`);
    }
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const data = await adminService.exploreDatabaseTable(table, q, limit);
    res.json({ success: true, data });
  })
);

adminRouter.delete(
  '/db/:table/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const table = req.params.table as adminService.ExplorableTable;
    if (!adminService.EXPLORABLE_TABLES.includes(table)) {
      throw new AppError(400, `Unsupported database table: ${table}`);
    }
    const data = await adminService.deleteDatabaseRecord(req.user!.id, table, String(req.params.id));
    res.json({ success: true, data });
  })
);

adminRouter.post(
  '/notifications/broadcast',
  validateBody(broadcastSchema),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await adminService.broadcastNotification(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);
