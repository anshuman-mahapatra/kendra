import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { decryptField, generateOpaqueToken, hashToken } from '../lib/crypto';
import { normalizeAllowedModules } from '../config/modules';
import { signAccessToken } from '../lib/jwt';
import { sendEmail } from '../lib/mailer';
import { deleteUserStorage } from '../lib/storage';
import { AppError } from '../middleware/errorHandler';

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

export const DEFAULT_LIFE_SCORE_WEIGHTS = {
  health: 25,
  money: 20,
  focus: 25,
  relationships: 15,
  growth: 15,
};

async function issueTokens(userId: string, email: string) {
  const accessToken = signAccessToken({ sub: userId, email });
  const rawRefresh = generateOpaqueToken(40);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(rawRefresh),
      expiresAt,
    },
  });

  return { accessToken, refreshToken: rawRefresh };
}

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  timezone?: string;
  currency?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email,
        passwordHash,
        name: input.name.trim(),
        timezone: input.timezone || 'Asia/Kolkata',
        currency: input.currency || 'INR',
      },
    });

    await tx.userSettings.create({
      data: {
        userId: created.id,
        lifeScoreWeights: DEFAULT_LIFE_SCORE_WEIGHTS,
      },
    });

    await tx.account.createMany({
      data: [
        { userId: created.id, name: 'Main Bank', type: 'BANK', openingBalance: 0 },
        { userId: created.id, name: 'Cash Wallet', type: 'CASH', openingBalance: 0 },
      ],
    });

    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({
        userId: created.id,
        name: c.name,
        type: c.type,
      })),
    });

    return created;
  });

  const verifyRaw = generateOpaqueToken(24);
  await prisma.verificationToken.create({
    data: {
      userId: user.id,
      type: 'EMAIL_VERIFY',
      tokenHash: hashToken(verifyRaw),
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    },
  });

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${verifyRaw}`;
  await sendEmail({
    to: user.email,
    subject: 'Verify your Kendra account',
    text: `Welcome to Kendra, ${user.name}! Verify your email here: ${verifyUrl}`,
    html: `<p>Welcome to <strong>Kendra</strong>, ${user.name}!</p><p><a href="${verifyUrl}">Verify your email address</a></p><p>Token: <code>${verifyRaw}</code></p>`,
  });

  await prisma.auditLog.create({
    data: { userId: user.id, action: 'USER_REGISTERED' },
  });

  await prisma.notification.create({
    data: {
      userId: user.id,
      type: 'SYSTEM',
      title: 'Welcome to Kendra Command Center',
      body: 'Your Personal Command Center is ready. Capture top priorities, track habits, and explore your 5-domain Life Score.',
    },
  });

  const tokens = await issueTokens(user.id, user.email);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      currency: user.currency,
      locale: user.locale,
      emailVerifiedAt: user.emailVerifiedAt,
      role: user.role,
      isBlocked: user.isBlocked,
      allowedModules: normalizeAllowedModules(user.allowedModules),
    },
    verificationTokenDev: env.NODE_ENV !== 'production' ? verifyRaw : undefined,
    ...tokens,
  };
}

export async function verifyEmailToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.verificationToken.findUnique({ where: { tokenHash } });
  if (!record || record.type !== 'EMAIL_VERIFY' || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, 'Invalid or expired verification token');
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    }),
    prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { userId: record.userId, action: 'EMAIL_VERIFIED' },
    }),
  ]);

  return { verified: true };
}

export async function loginUser(input: { email: string; password: string; ip?: string }) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AppError(401, 'Invalid email or password');
  }

  if (user.isBlocked) {
    await prisma.auditLog.create({
      data: { userId: user.id, action: 'LOGIN_BLOCKED', ip: input.ip },
    });
    throw new AppError(
      403,
      user.blockedReason
        ? `Account blocked: ${user.blockedReason}`
        : 'Your account has been blocked by an administrator.'
    );
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    await prisma.auditLog.create({
      data: { userId: user.id, action: 'LOGIN_FAILED', ip: input.ip },
    });
    throw new AppError(401, 'Invalid email or password');
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { userId: user.id, action: 'LOGIN_SUCCESS', ip: input.ip },
    }),
  ]);

  const tokens = await issueTokens(user.id, user.email);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      currency: user.currency,
      locale: user.locale,
      emailVerifiedAt: user.emailVerifiedAt,
      role: user.role,
      isBlocked: user.isBlocked,
      allowedModules: normalizeAllowedModules(user.allowedModules),
    },
    ...tokens,
  };
}

export async function rotateRefreshToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw new AppError(401, 'Invalid or expired refresh token');
  }
  if (existing.user.isBlocked) {
    throw new AppError(403, 'Account has been blocked by an administrator.');
  }

  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  return issueTokens(existing.userId, existing.user.email);
}

export async function logoutUser(rawRefreshToken?: string) {
  if (!rawRefreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return { sent: true };
  }

  const rawToken = generateOpaqueToken(24);
  await prisma.verificationToken.create({
    data: {
      userId: user.id,
      type: 'PASSWORD_RESET',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 3600 * 1000),
    },
  });

  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  await sendEmail({
    to: user.email,
    subject: 'Reset your Kendra password',
    text: `Reset your password within 1 hour: ${resetUrl}`,
    html: `<p>Click to reset your Kendra password (expires in 1 hour):</p><p><a href="${resetUrl}">Reset Password</a></p><p>Token: <code>${rawToken}</code></p>`,
  });

  return {
    sent: true,
    resetTokenDev: env.NODE_ENV !== 'production' ? rawToken : undefined,
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.verificationToken.findUnique({ where: { tokenHash } });
  if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt || record.expiresAt < new Date()) {
    throw new AppError(400, 'Invalid or expired reset token');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    // Revoke all refresh tokens on password change per BRD Section 14
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { userId: record.userId, action: 'PASSWORD_RESET' },
    }),
  ]);

  return { reset: true };
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(404, 'User not found');

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(400, 'Current password is incorrect');
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'New password must be different from your current password');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { userId, action: 'PASSWORD_CHANGED' },
    }),
  ]);

  const tokens = await issueTokens(user.id, user.email);
  return { changed: true, ...tokens };
}

export async function exportUserData(userId: string) {
  const [
    user,
    settings,
    goals,
    tasks,
    habits,
    accounts,
    categories,
    transactions,
    budgets,
    healthLogs,
    journalEntries,
    reviews,
    documents,
    reminders,
    notifications,
    insights,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        currency: true,
        locale: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    }),
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.goal.findMany({ where: { userId }, include: { milestones: true } }),
    prisma.task.findMany({ where: { userId, deletedAt: null } }),
    prisma.habit.findMany({ where: { userId }, include: { logs: true } }),
    prisma.account.findMany({ where: { userId } }),
    prisma.category.findMany({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId, deletedAt: null } }),
    prisma.budget.findMany({ where: { userId } }),
    prisma.healthLog.findMany({ where: { userId } }),
    prisma.journalEntry.findMany({ where: { userId } }),
    prisma.review.findMany({ where: { userId } }),
    prisma.document.findMany({ where: { userId } }),
    prisma.reminder.findMany({ where: { userId } }),
    prisma.notification.findMany({ where: { userId } }),
    prisma.insight.findMany({ where: { userId } }),
  ]);

  const decryptedJournal = journalEntries.map((entry) => {
    let content = '';
    try {
      content = decryptField(entry.contentEncrypted);
    } catch {
      content = '[Unable to decrypt]';
    }
    return {
      id: entry.id,
      entryDate: entry.entryDate,
      title: entry.title,
      prompt: entry.prompt,
      content,
      mood: entry.mood,
      tags: entry.tags,
      createdAt: entry.createdAt,
    };
  });

  await prisma.auditLog.create({
    data: { userId, action: 'DATA_EXPORTED' },
  });

  return {
    exportedAt: new Date().toISOString(),
    user,
    settings,
    goals,
    tasks,
    habits,
    accounts,
    categories,
    transactions,
    budgets,
    healthLogs,
    journalEntries: decryptedJournal,
    reviews,
    documents,
    reminders,
    notifications,
    insights,
  };
}

export async function deleteAccountPermanently(userId: string) {
  deleteUserStorage(userId);
  await prisma.user.delete({ where: { id: userId } });
  return { deleted: true };
}
