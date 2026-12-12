import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import * as financeService from '../services/finance.service';
import * as healthService from '../services/health.service';
import * as journalService from '../services/journal.service';
import * as documentsService from '../services/documents.service';
import { invalidateDashboardCache } from '../services/dashboard.service';

export const modulesRouter = Router();
modulesRouter.use(requireAuth);
modulesRouter.use((req: AuthenticatedRequest, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.on('finish', () => {
      if (req.user?.id && res.statusCode < 400) {
        invalidateDashboardCache(req.user.id);
      }
    });
  }
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new AppError(400, 'Only PDF, PNG, JPEG, and WEBP files are allowed'));
  },
});

// Finance
modulesRouter.get(
  '/accounts',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.listAccounts(req.user!.id);
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/accounts',
  validateBody(
    z.object({
      name: z.string().min(1).max(100),
      type: z.enum(['CASH', 'BANK', 'CARD', 'WALLET']),
      openingBalance: z.number().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.createAccount(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.get(
  '/categories',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.listCategories(req.user!.id);
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/categories',
  validateBody(z.object({ name: z.string().min(1).max(80), type: z.enum(['INCOME', 'EXPENSE']) })),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.createCategory(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.get(
  '/transactions',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.listTransactions(req.user!.id, {
      month: typeof req.query.month === 'string' ? req.query.month : undefined,
      type:
        req.query.type === 'INCOME' || req.query.type === 'EXPENSE' ? req.query.type : undefined,
      categoryId: typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined,
    });
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/transactions',
  validateBody(
    z.object({
      accountId: z.string().min(1),
      categoryId: z.string().min(1),
      amount: z.number().positive(),
      type: z.enum(['INCOME', 'EXPENSE']),
      txnDate: z.string(),
      notes: z.string().max(1000).optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.createTransaction(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.delete(
  '/transactions/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await financeService.deleteTransaction(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);

modulesRouter.get(
  '/budgets',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const month =
      typeof req.query.month === 'string'
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
    const data = await financeService.listBudgets(req.user!.id, month);
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/budgets',
  validateBody(
    z.object({
      categoryId: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      limitAmount: z.number().positive(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await financeService.upsertBudget(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.get(
  '/finance/summary',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const month =
      typeof req.query.month === 'string'
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
    const data = await financeService.getFinanceSummary(req.user!.id, month);
    res.json({ success: true, data });
  })
);

// Health
modulesRouter.get(
  '/health-logs',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const days = Number(req.query.days) || 30;
    const data = await healthService.listHealthLogs(req.user!.id, days);
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/health-logs',
  validateBody(
    z.object({
      logDate: z.string(),
      sleepHours: z.number().min(0).max(24).nullable().optional(),
      mood: z.number().int().min(1).max(5).nullable().optional(),
      energy: z.number().int().min(1).max(5).nullable().optional(),
      exerciseMin: z.number().int().min(0).max(1440).nullable().optional(),
      waterMl: z.number().int().min(0).max(20000).nullable().optional(),
      weight: z.number().min(1).max(500).nullable().optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await healthService.upsertHealthLog(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.get(
  '/health/trends',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const range = req.query.range === '30d' ? '30d' : '7d';
    const data = await healthService.getHealthTrends(req.user!.id, range);
    res.json({ success: true, data });
  })
);

// Journal (encrypted at rest)
modulesRouter.get(
  '/journal',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await journalService.listJournalEntries(req.user!.id, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      mood: typeof req.query.mood === 'string' ? req.query.mood : undefined,
      tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
      date: typeof req.query.date === 'string' ? req.query.date : undefined,
    });
    res.json({ success: true, data });
  })
);

modulesRouter.get(
  '/journal/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await journalService.getJournalEntry(req.user!.id, String(req.params.id));
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/journal',
  validateBody(
    z.object({
      entryDate: z.string().optional(),
      title: z.string().max(200).optional(),
      prompt: z.string().max(300).optional(),
      content: z.string().min(1).max(20000),
      mood: z.string().max(40).optional(),
      tags: z.array(z.string()).optional(),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await journalService.createJournalEntry(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  })
);

modulesRouter.delete(
  '/journal/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await journalService.deleteJournalEntry(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);

// Document Vault
modulesRouter.get(
  '/documents',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const data = await documentsService.listDocuments(req.user!.id);
    res.json({ success: true, data });
  })
);

modulesRouter.post(
  '/documents',
  upload.single('file'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.file) {
      throw new AppError(400, 'File is required (PDF, PNG, JPEG, or WEBP)');
    }
    const parsed = z
      .object({
        title: z.string().min(1).max(200),
        category: z.string().min(1).max(80),
        documentNumber: z.string().max(100).optional(),
        expiryDate: z.string().nullable().optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      throw new AppError(400, 'Invalid document metadata', parsed.error.flatten().fieldErrors);
    }

    const doc = await documentsService.createDocument(req.user!.id, req.file, parsed.data);
    res.status(201).json({ success: true, data: doc });
  })
);

modulesRouter.get(
  '/documents/:id/download',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { doc, fullPath } = await documentsService.getDocumentDownload(req.user!.id, String(req.params.id));
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.title}"`);
    res.sendFile(fullPath);
  })
);

modulesRouter.delete(
  '/documents/:id',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    await documentsService.deleteDocument(req.user!.id, String(req.params.id));
    res.json({ success: true, data: { deleted: true } });
  })
);
