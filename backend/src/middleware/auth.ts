import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../lib/jwt';
import { ModuleKey, normalizeAllowedModules, resolveModuleFromPath } from '../config/modules';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: 'USER' | 'ADMIN';
    allowedModules: ModuleKey[] | null;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  const token = header.slice(7);
  let payload: { sub: string; email: string };
  try {
    payload = verifyAccessToken(token);
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired access token' });
    return;
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        isBlocked: true,
        blockedReason: true,
        allowedModules: true,
      },
    });

    if (!dbUser) {
      res.status(401).json({ success: false, error: 'Account no longer exists' });
      return;
    }

    if (dbUser.isBlocked) {
      res.status(403).json({
        success: false,
        error: dbUser.blockedReason
          ? `Account blocked: ${dbUser.blockedReason}`
          : 'Your account has been blocked by an administrator.',
      });
      return;
    }

    const allowedModules = normalizeAllowedModules(dbUser.allowedModules);
    const subPath = (req.originalUrl || req.path || '').replace(/^\/api/, '').split('?')[0];
    const targetModule = resolveModuleFromPath(subPath);

    if (
      dbUser.role !== 'ADMIN' &&
      targetModule &&
      allowedModules !== null &&
      !allowedModules.includes(targetModule)
    ) {
      res.status(403).json({
        success: false,
        error: `Access to the "${targetModule}" module has been restricted by your administrator.`,
      });
      return;
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      allowedModules,
    };

    // Lightweight non-blocking usage tracking for Admin Usage Logs
    const isAdminRoute = subPath.startsWith('/admin');
    const isMutation = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    if (!isAdminRoute && (isMutation || subPath === '/dashboard/today' || subPath === '/insights/ask')) {
      const action = isMutation
        ? `${req.method}_${(targetModule || 'account').toUpperCase()}`
        : `VIEW_${(targetModule || 'dashboard').toUpperCase()}`;
      prisma.user
        .update({ where: { id: dbUser.id }, data: { lastActiveAt: new Date() } })
        .catch(() => undefined);
      prisma.auditLog
        .create({
          data: {
            userId: dbUser.id,
            action,
            ip: req.ip || null,
            metadata: { method: req.method, path: subPath, module: targetModule },
          },
        })
        .catch(() => undefined);
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'ADMIN') {
    res.status(403).json({ success: false, error: 'Administrator privileges required' });
    return;
  }
  next();
}
