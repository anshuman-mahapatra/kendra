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
        dueAt: today,
      },
      {
        userId: user.id,
        title: 'Prepare Q4 product roadmap slides',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        isTopPriority: true,
        dueAt: today,
      },
      {
        userId: user.id,
        title: 'Book annual dental checkup',
        priority: 'MEDIUM',
        status: 'TODO',
        isTopPriority: true,
        dueAt: new Date(Date.now() + 86400000),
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

  console.log('Seeded demo user:', demoEmail, '/ LifeOS@2026');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
