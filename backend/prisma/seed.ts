import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { encryptField } from '../src/lib/crypto';
import { DEFAULT_LIFE_SCORE_WEIGHTS } from '../src/services/auth.service';

const prisma = new PrismaClient();

async function main() {
  const demoEmail = 'meera@lifeos.app';
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (existing) {
    console.log('Demo user already exists:', demoEmail);
    return;
  }

  const passwordHash = await bcrypt.hash('LifeOS@2026', 12);
  const user = await prisma.user.create({
    data: {
      email: demoEmail,
      passwordHash,
      name: 'Meera Sharma',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      locale: 'en-IN',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.userSettings.create({
    data: {
      userId: user.id,
      theme: 'light',
      quietHoursStart: '22:30',
      quietHoursEnd: '07:00',
      aiEnabled: true,
      lifeScoreWeights: DEFAULT_LIFE_SCORE_WEIGHTS,
    },
  });

  const [bankAcc, cashAcc] = await Promise.all([
    prisma.account.create({
      data: { userId: user.id, name: 'HDFC Savings', type: 'BANK', openingBalance: 85000 },
    }),
    prisma.account.create({
      data: { userId: user.id, name: 'UPI Wallet', type: 'WALLET', openingBalance: 4500 },
    }),
  ]);

  const categories = await Promise.all([
    prisma.category.create({ data: { userId: user.id, name: 'Salary', type: 'INCOME' } }),
    prisma.category.create({ data: { userId: user.id, name: 'Groceries', type: 'EXPENSE' } }),
    prisma.category.create({ data: { userId: user.id, name: 'Food & Dining', type: 'EXPENSE' } }),
    prisma.category.create({ data: { userId: user.id, name: 'Housing & Rent', type: 'EXPENSE' } }),
    prisma.category.create({ data: { userId: user.id, name: 'Health & Fitness', type: 'EXPENSE' } }),
    prisma.category.create({ data: { userId: user.id, name: 'Transport', type: 'EXPENSE' } }),
  ]);

  const [salaryCat, groceryCat, diningCat, rentCat, fitnessCat] = categories;

  const goal1 = await prisma.goal.create({
    data: {
      userId: user.id,
      title: 'Run a 10K & Build Morning Energy',
      description: 'Consistent morning workouts, 7.5h sleep, and clean nutrition.',
      category: 'Health',
      targetDate: new Date(Date.now() + 45 * 86400000),
      progressPct: 50,
    },
  });

  const goal2 = await prisma.goal.create({
    data: {
      userId: user.id,
      title: 'Emergency Fund Milestone',
      description: 'Save INR 1,50,000 in liquid reserves.',
      category: 'Money',
      targetAmount: 150000,
      currentAmount: 90000,
      targetDate: new Date(Date.now() + 90 * 86400000),
      progressPct: 60,
    },
  });

  await prisma.milestone.createMany({
    data: [
      { goalId: goal1.id, title: 'Complete 5K comfortably', done: true },
      { goalId: goal1.id, title: 'Run 8K tempo session', done: false },
      { goalId: goal2.id, title: 'Reach INR 75,000', done: true },
      { goalId: goal2.id, title: 'Reach INR 1,50,000', done: false },
    ],
  });

  const today = new Date();
  await prisma.task.createMany({
    data: [
      {
        userId: user.id,
        goalId: goal1.id,
        title: '30-min morning tempo run',
        priority: 'HIGH',
        status: 'DONE',
        isTopPriority: false,
        completedAt: today,
        dueAt: today,
      },
      {
        userId: user.id,
        goalId: goal2.id,
        title: 'Review monthly SIP & transfer savings',
        priority: 'URGENT',
        status: 'TODO',
        isTopPriority: true,
        workspace: 'PERSONAL',
        estimatedMinutes: 25,
        scheduledTime: '19:00',
        dueAt: today,
      },
      {
        userId: user.id,
        title: 'Prepare Q4 product roadmap slides',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        isTopPriority: true,
        workspace: 'PROFESSIONAL',
        estimatedMinutes: 60,
        scheduledTime: '15:00',
        dueAt: today,
      },
      {
        userId: user.id,
        title: 'Book annual dental checkup',
        priority: 'MEDIUM',
        status: 'TODO',
        isTopPriority: true,
        workspace: 'PERSONAL',
        estimatedMinutes: 15,
        dueAt: new Date(Date.now() + 86400000),
      },
      {
        userId: user.id,
        title: 'Audit staging SSL renewal & backup alerts',
        priority: 'HIGH',
        status: 'TODO',
        isTopPriority: false,
        workspace: 'PROFESSIONAL',
        estimatedMinutes: 30,
        scheduledTime: '14:30',
        dueAt: today,
      },
    ],
  });

  const habit1 = await prisma.habit.create({
    data: {
      userId: user.id,
      goalId: goal1.id,
      title: 'Morning Walk / Run (20m)',
      frequency: 'DAILY',
      reminderTime: '07:00',
    },
  });

  const habit2 = await prisma.habit.create({
    data: {
      userId: user.id,
      title: 'Read 15 pages before sleep',
      frequency: 'DAILY',
      reminderTime: '21:30',
    },
  });

  for (let i = 1; i <= 6; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    d.setUTCHours(0, 0, 0, 0);
    await prisma.habitLog.create({
      data: {
        habitId: habit1.id,
        logDate: d,
        status: i === 3 ? 'REST' : 'DONE',
      },
    });
    await prisma.habitLog.create({
      data: {
        habitId: habit2.id,
        logDate: d,
        status: i === 4 ? 'SKIPPED' : 'DONE',
      },
    });
  }

  const month = today.toISOString().slice(0, 7);
  await prisma.budget.createMany({
    data: [
      { userId: user.id, categoryId: groceryCat.id, month, limitAmount: 8000 },
      { userId: user.id, categoryId: diningCat.id, month, limitAmount: 4500 },
      { userId: user.id, categoryId: fitnessCat.id, month, limitAmount: 3000 },
    ],
  });

  await prisma.transaction.createMany({
    data: [
      {
        userId: user.id,
        accountId: bankAcc.id,
        categoryId: salaryCat.id,
        amount: 95000,
        type: 'INCOME',
        txnDate: new Date(`${month}-01T00:00:00Z`),
        notes: 'Monthly salary credit',
      },
      {
        userId: user.id,
        accountId: bankAcc.id,
        categoryId: rentCat.id,
        amount: 24000,
        type: 'EXPENSE',
        txnDate: new Date(`${month}-03T00:00:00Z`),
        notes: 'Apartment rent',
      },
      {
        userId: user.id,
        accountId: cashAcc.id,
        categoryId: groceryCat.id,
        amount: 3250,
        type: 'EXPENSE',
        txnDate: new Date(`${month}-05T00:00:00Z`),
        notes: 'Weekly groceries',
      },
      {
        userId: user.id,
        accountId: cashAcc.id,
        categoryId: diningCat.id,
        amount: 1450,
        type: 'EXPENSE',
        txnDate: new Date(`${month}-08T00:00:00Z`),
        notes: 'Team lunch',
      },
    ],
  });

  for (let i = 0; i < 5; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    d.setUTCHours(0, 0, 0, 0);
    await prisma.healthLog.create({
      data: {
        userId: user.id,
        logDate: d,
        sleepHours: i % 2 === 0 ? 7.6 : 6.8,
        mood: i === 0 ? 4 : 4,
        energy: i % 2 === 0 ? 4 : 3,
        exerciseMin: i % 2 === 0 ? 35 : 20,
        waterMl: 2400,
        weight: 62.4,
      },
    });
  }

  await prisma.journalEntry.create({
    data: {
      userId: user.id,
      entryDate: today,
      title: 'Mid-week clarity check',
      prompt: 'What gave you energy today?',
      contentEncrypted: encryptField(
        'Morning run cleared my head before work. Keeping evening screens off after 10 PM noticeably improved sleep quality.'
      ),
      mood: 'Energized',
      tags: ['energy', 'focus'],
    },
  });

  await prisma.reminder.create({
    data: {
      userId: user.id,
      refType: 'BILL',
      title: 'Electricity & Broadband bill',
      amount: 2450,
      remindAt: new Date(Date.now() + 2 * 86400000),
      channel: 'BOTH',
    },
  });

  await prisma.notification.create({
    data: {
      userId: user.id,
      type: 'SYSTEM',
      title: 'Welcome to Kendra Command Center',
      body: 'Your workspace is ready. Review your Life Score, check in on habits, and track priorities in one place.',
    },
  });

  // Up Next Agenda Events
  const todayDate = new Date(today.toISOString().slice(0, 10) + 'T00:00:00Z');
  await prisma.agendaEvent.createMany({
    data: [
      { userId: user.id, title: 'Review pending office tickets', eventDate: todayDate, startTime: '09:30', workspace: 'PROFESSIONAL', category: 'Work' },
      { userId: user.id, title: 'Team standup & sprint sync', eventDate: todayDate, startTime: '11:00', workspace: 'PROFESSIONAL', category: 'Meeting' },
      { userId: user.id, title: 'AWS infrastructure review', eventDate: todayDate, startTime: '14:00', workspace: 'PROFESSIONAL', category: 'DevOps' },
      { userId: user.id, title: 'Personal learning session', eventDate: todayDate, startTime: '18:30', workspace: 'PERSONAL', category: 'Learning' },
    ],
  });

  // Focus Sessions
  await prisma.focusSession.createMany({
    data: [
      { userId: user.id, title: 'Deep work: API latency audit', durationMin: 50, mode: 'DEEP_WORK', workspace: 'PROFESSIONAL', completedAt: new Date(Date.now() - 2 * 3600000) },
      { userId: user.id, title: 'Morning reading & reflection', durationMin: 25, mode: 'POMODORO', workspace: 'PERSONAL', completedAt: new Date(Date.now() - 86400000) },
    ],
  });

  // Life Inbox
  await prisma.inboxItem.createMany({
    data: [
      { userId: user.id, content: 'Read article on PostgreSQL connection pooling patterns', kind: 'LINK', workspace: 'PROFESSIONAL', url: 'https://vercel.com/docs/storage' },
      { userId: user.id, content: 'Renew annual term insurance next month', kind: 'REMINDER', workspace: 'PERSONAL', amount: 14500 },
      { userId: user.id, content: 'Idea: Weekend 10K pacing playlist', kind: 'IDEA', workspace: 'PERSONAL' },
    ],
  });

  // Financial Instruments (SIPs, EMIs, Net Worth)
  await prisma.financialInstrument.createMany({
    data: [
      { userId: user.id, name: 'Nifty 50 Index SIP', kind: 'SIP', amount: 15000, frequency: 'MONTHLY', dueDay: 5, category: 'Investments' },
      { userId: user.id, name: 'Home Appliances EMI', kind: 'EMI', amount: 4200, frequency: 'MONTHLY', dueDay: 10, category: 'EMI' },
      { userId: user.id, name: 'Mutual Fund & Emergency Corpus', kind: 'ASSET', amount: 340000, frequency: 'ONE_TIME', category: 'Assets' },
      { userId: user.id, name: 'Remaining Loan Principal', kind: 'LIABILITY', amount: 48000, frequency: 'ONE_TIME', category: 'Liabilities' },
    ],
  });

  // DevOps Control Center (read-only metadata)
  const rds = await prisma.devOpsResource.create({
    data: {
      userId: user.id,
      name: 'prod-analytics-rds',
      provider: 'AWS',
      resourceType: 'RDS',
      environment: 'PRODUCTION',
      regionOrHost: 'ap-south-1',
      backupStatus: 'PENDING',
      sslExpiresAt: new Date(Date.now() + 18 * 86400000),
      status: 'HEALTHY',
      notes: 'Scheduled snapshot verification pending',
    },
  });
  await prisma.devOpsResource.create({
    data: {
      userId: user.id,
      name: 'web-edge-gateway',
      provider: 'AWS',
      resourceType: 'EC2',
      environment: 'PRODUCTION',
      regionOrHost: 'ap-south-1',
      backupStatus: 'OK',
      lastBackupAt: new Date(Date.now() - 6 * 3600000),
      sslExpiresAt: new Date(Date.now() + 72 * 86400000),
      status: 'HEALTHY',
    },
  });
  await prisma.devOpsIncident.create({
    data: {
      userId: user.id,
      resourceId: rds.id,
      title: 'Read replica lag spike > 250ms',
      severity: 'MEDIUM',
      status: 'INVESTIGATING',
      summary: 'Observed during 09:00 batch sync; monitoring connection pool.',
    },
  });
  await prisma.devOpsCommand.createMany({
    data: [
      { userId: user.id, title: 'Check RDS backup snapshots (read-only)', category: 'AWS', command: 'aws rds describe-db-snapshots --db-instance-identifier prod-analytics-rds' },
      { userId: user.id, title: 'Verify TLS certificate expiry', category: 'SSL', command: 'openssl s_client -connect app.example.com:443 -servername app.example.com 2>/dev/null | openssl x509 -noout -dates' },
    ],
  });

  console.log('Seeded demo user:', demoEmail, '/ LifeOS@2026');

  const adminEmail = 'admin@kendra.app';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const adminHash = await bcrypt.hash('KendraAdmin@2026', 12);
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: adminHash,
        name: 'Kendra Administrator',
        role: 'ADMIN',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        locale: 'en-IN',
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.userSettings.create({
      data: {
        userId: adminUser.id,
        theme: 'light',
        aiEnabled: true,
        lifeScoreWeights: DEFAULT_LIFE_SCORE_WEIGHTS,
      },
    });
    await prisma.notification.create({
      data: {
        userId: adminUser.id,
        type: 'SYSTEM',
        title: 'Kendra Admin Console Ready',
        body: 'Administrator access is active. Change your default password and manage users at /admin/.',
      },
    });
    console.log('Seeded admin user:', adminEmail, '/ KendraAdmin@2026');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
