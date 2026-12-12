import request from 'supertest';
import { createApp } from '../src/app';
import { decryptField, encryptField, hashToken } from '../src/lib/crypto';
import { computeHabitStats } from '../src/services/habits.service';
import { isWithinQuietHours } from '../src/services/notifications.service';
import { resolveModuleFromPath } from '../src/config/modules';
import { strongPasswordSchema } from '../src/config/password';

describe('Security & Crypto utilities', () => {
  it('encrypts and decrypts journal entries at rest using AES-256-GCM', () => {
    const secret = 'Private reflection: slept 8 hours and stayed under budget.';
    const encrypted = encryptField(secret);
    expect(encrypted).not.toContain(secret);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptField(encrypted)).toBe(secret);
  });

  it('produces deterministic SHA-256 hashes for tokens', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abcd'));
  });
});

describe('Habit streak logic (non-judgmental rest days)', () => {
  it('preserves streak across REST days without breaking or inflating count', () => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const day = (offset: number) => {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - offset);
      return d;
    };

    const stats = computeHabitStats([
      { logDate: day(0), status: 'DONE' },
      { logDate: day(1), status: 'REST' },
      { logDate: day(2), status: 'DONE' },
      { logDate: day(3), status: 'DONE' },
    ]);

    expect(stats.currentStreak).toBe(3);
    expect(stats.bestStreak).toBe(3);
  });

  it('breaks streak on SKIPPED day', () => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const day = (offset: number) => {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - offset);
      return d;
    };

    const stats = computeHabitStats([
      { logDate: day(0), status: 'DONE' },
      { logDate: day(1), status: 'SKIPPED' },
      { logDate: day(2), status: 'DONE' },
    ]);

    expect(stats.currentStreak).toBe(1);
  });

  it('computes accurate completion rate based on habit age rather than always dividing by 30', () => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const createdAt = new Date(today);
    createdAt.setUTCDate(today.getUTCDate() - 5); // 6-day-old habit
    const day = (offset: number) => {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - offset);
      return d;
    };

    const stats = computeHabitStats(
      [
        { logDate: day(1), status: 'DONE' },
        { logDate: day(2), status: 'DONE' },
        { logDate: day(3), status: 'DONE' },
        { logDate: day(4), status: 'DONE' },
        { logDate: day(5), status: 'DONE' },
      ],
      createdAt
    );

    expect(stats.completionRate).toBe(83);
  });
});

describe('Quiet hours logic', () => {
  it('handles overnight quiet hours (22:00 to 07:00)', () => {
    const lateNight = new Date('2026-12-12T23:30:00');
    const earlyMorning = new Date('2026-12-12T06:15:00');
    const afternoon = new Date('2026-12-12T14:00:00');

    expect(isWithinQuietHours(lateNight, '22:00', '07:00')).toBe(true);
    expect(isWithinQuietHours(earlyMorning, '22:00', '07:00')).toBe(true);
    expect(isWithinQuietHours(afternoon, '22:00', '07:00')).toBe(false);
  });
});

describe('API Authentication & Health endpoint', () => {
  const app = createApp();

  it('returns 200 on /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await request(app).get('/api/dashboard/today');
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated access to /api/admin routes', async () => {
    const res = await request(app).get('/api/admin/overview');
    expect(res.status).toBe(401);
  });

  it('maps API paths cleanly to module access keys', () => {
    expect(resolveModuleFromPath('/finance/summary')).toBe('finance');
    expect(resolveModuleFromPath('/devops/resources')).toBe('devops');
    expect(resolveModuleFromPath('/journal')).toBe('journal');
    expect(resolveModuleFromPath('/me/export')).toBeNull();
  });

  it('enforces strong 8-16 char passwords with upper, lower, digit, and symbol', () => {
    expect(strongPasswordSchema.safeParse('Abcdef1!').success).toBe(true);
    expect(strongPasswordSchema.safeParse('Abc1!').success).toBe(false); // too short (<8)
    expect(strongPasswordSchema.safeParse('Abcdefgh12345678!').success).toBe(false); // too long (>16)
    expect(strongPasswordSchema.safeParse('abcdef1!').success).toBe(false); // missing uppercase
    expect(strongPasswordSchema.safeParse('ABCDEF1!').success).toBe(false); // missing lowercase
    expect(strongPasswordSchema.safeParse('Abcdefgh!').success).toBe(false); // missing number
    expect(strongPasswordSchema.safeParse('Abcdef12').success).toBe(false); // missing symbol
  });
});
