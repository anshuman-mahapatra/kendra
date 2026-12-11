import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { createNotification } from './notifications.service';

export async function listAccounts(userId: string) {
  const accounts = await prisma.account.findMany({
    where: { userId },
    include: {
      transactions: {
        where: { deletedAt: null },
        select: { amount: true, type: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return accounts.map((acc) => {
    let balance = Number(acc.openingBalance);
    for (const t of acc.transactions) {
      balance += t.type === 'INCOME' ? Number(t.amount) : -Number(t.amount);
    }
    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      openingBalance: Number(acc.openingBalance),
      currentBalance: Number(balance.toFixed(2)),
    };
  });
}

export async function createAccount(
  userId: string,
  data: { name: string; type: 'CASH' | 'BANK' | 'CARD' | 'WALLET'; openingBalance?: number }
) {
  return prisma.account.create({
    data: {
      userId,
      name: data.name,
      type: data.type,
      openingBalance: data.openingBalance ?? 0,
    },
  });
}

export async function listCategories(userId: string) {
  return prisma.category.findMany({
    where: { userId },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });
}

export async function createCategory(
  userId: string,
  data: { name: string; type: 'INCOME' | 'EXPENSE' }
) {
  return prisma.category.create({
    data: { userId, name: data.name, type: data.type },
  });
}

export async function listTransactions(
  userId: string,
  filters?: { month?: string; type?: 'INCOME' | 'EXPENSE'; categoryId?: string }
) {
  let dateFilter: { gte?: Date; lt?: Date } | undefined;
  if (filters?.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const start = new Date(`${filters.month}-01T00:00:00Z`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    dateFilter = { gte: start, lt: end };
  }

  return prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(dateFilter ? { txnDate: dateFilter } : {}),
      ...(filters?.type ? { type: filters.type } : {}),
      ...(filters?.categoryId ? { categoryId: filters.categoryId } : {}),
    },
    include: {
      account: { select: { id: true, name: true, type: true } },
      category: { select: { id: true, name: true, type: true } },
    },
    orderBy: [{ txnDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function createTransaction(
  userId: string,
  data: {
    accountId: string;
    categoryId: string;
    amount: number;
    type: 'INCOME' | 'EXPENSE';
    txnDate: string;
    notes?: string;
  }
) {
  const [account, category] = await Promise.all([
    prisma.account.findFirst({ where: { id: data.accountId, userId } }),
    prisma.category.findFirst({ where: { id: data.categoryId, userId } }),
  ]);
  if (!account) throw new AppError(404, 'Account not found');
  if (!category) throw new AppError(404, 'Category not found');

  const txnDate = new Date(`${data.txnDate.slice(0, 10)}T00:00:00Z`);
  const transaction = await prisma.transaction.create({
    data: {
      userId,
      accountId: data.accountId,
      categoryId: data.categoryId,
      amount: data.amount.toFixed(2),
      type: data.type,
      txnDate,
      notes: data.notes,
    },
    include: {
      account: { select: { id: true, name: true } },
      category: { select: { id: true, name: true } },
    },
  });

  let budgetAlert: { categoryName: string; spent: number; limit: number } | null = null;

  // Check monthly budget threshold after saving expense (BRD 11.5)
  if (data.type === 'EXPENSE') {
    const month = data.txnDate.slice(0, 7);
    const budget = await prisma.budget.findUnique({
      where: { userId_categoryId_month: { userId, categoryId: data.categoryId, month } },
    });

    if (budget) {
      const start = new Date(`${month}-01T00:00:00Z`);
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);

      const agg = await prisma.transaction.aggregate({
        where: {
          userId,
          categoryId: data.categoryId,
          type: 'EXPENSE',
          deletedAt: null,
          txnDate: { gte: start, lt: end },
        },
        _sum: { amount: true },
      });

      const spent = Number(agg._sum.amount ?? 0);
      const limit = Number(budget.limitAmount);
      if (spent > limit) {
        budgetAlert = { categoryName: category.name, spent, limit };
        await createNotification({
          userId,
          type: 'BUDGET_ALERT',
          title: `Budget exceeded: ${category.name}`,
          body: `You have spent ${spent.toFixed(2)} against your ${month} limit of ${limit.toFixed(2)} for ${category.name}.`,
          sendEmailToo: true,
        });
      }
    }
  }

  return { transaction, budgetAlert };
}

export async function deleteTransaction(userId: string, transactionId: string) {
  const existing = await prisma.transaction.findFirst({
    where: { id: transactionId, userId, deletedAt: null },
  });
  if (!existing) throw new AppError(404, 'Transaction not found');
  await prisma.transaction.update({
    where: { id: transactionId },
    data: { deletedAt: new Date() },
  });
}

export async function upsertBudget(
  userId: string,
  data: { categoryId: string; month: string; limitAmount: number }
) {
  const category = await prisma.category.findFirst({ where: { id: data.categoryId, userId } });
  if (!category) throw new AppError(404, 'Category not found');

  return prisma.budget.upsert({
    where: {
      userId_categoryId_month: { userId, categoryId: data.categoryId, month: data.month },
    },
    update: { limitAmount: data.limitAmount.toFixed(2) },
    create: {
      userId,
      categoryId: data.categoryId,
      month: data.month,
      limitAmount: data.limitAmount.toFixed(2),
    },
    include: { category: { select: { id: true, name: true } } },
  });
}

export async function listBudgets(userId: string, month: string) {
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const [budgets, txns] = await Promise.all([
    prisma.budget.findMany({
      where: { userId, month },
      include: { category: { select: { id: true, name: true } } },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'EXPENSE', deletedAt: null, txnDate: { gte: start, lt: end } },
      _sum: { amount: true },
    }),
  ]);

  const spentMap = new Map(txns.map((t) => [t.categoryId, Number(t._sum.amount ?? 0)]));
  return budgets.map((b) => {
    const spent = spentMap.get(b.categoryId) ?? 0;
    const limit = Number(b.limitAmount);
    return {
      ...b,
      limitAmount: limit,
      spent,
      pct: limit > 0 ? Math.round((spent / limit) * 100) : 0,
      exceeded: spent > limit,
    };
  });
}

export async function getFinanceSummary(userId: string, month: string) {
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  // Also grab last 6 months for monthly trend
  const trendStart = new Date(start);
  trendStart.setUTCMonth(trendStart.getUTCMonth() - 5);

  const [monthTxns, trendTxns, accounts, budgets] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, txnDate: { gte: start, lt: end } },
      include: { category: true },
    }),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, txnDate: { gte: trendStart, lt: end } },
      select: { amount: true, type: true, txnDate: true },
    }),
    listAccounts(userId),
    listBudgets(userId, month),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;
  const byCategoryMap = new Map<string, number>();

  for (const t of monthTxns) {
    const amt = Number(t.amount);
    if (t.type === 'INCOME') {
      totalIncome += amt;
    } else {
      totalExpense += amt;
      const cat = t.category.name;
      byCategoryMap.set(cat, (byCategoryMap.get(cat) ?? 0) + amt);
    }
  }

  const savings = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round((savings / totalIncome) * 100) : 0;

  const byCategory = Array.from(byCategoryMap.entries())
    .map(([name, amount]) => ({ name, amount: Number(amount.toFixed(2)) }))
    .sort((a, b) => b.amount - a.amount);

  const monthlyTrendMap = new Map<string, { month: string; income: number; expense: number }>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(start);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    monthlyTrendMap.set(key, { month: key, income: 0, expense: 0 });
  }
  for (const t of trendTxns) {
    const key = t.txnDate.toISOString().slice(0, 7);
    const bucket = monthlyTrendMap.get(key);
    if (!bucket) continue;
    if (t.type === 'INCOME') bucket.income += Number(t.amount);
    else bucket.expense += Number(t.amount);
  }

  return {
    month,
    totalIncome: Number(totalIncome.toFixed(2)),
    totalExpense: Number(totalExpense.toFixed(2)),
    savings: Number(savings.toFixed(2)),
    savingsRate,
    netBalance: Number(accounts.reduce((s, a) => s + a.currentBalance, 0).toFixed(2)),
    byCategory,
    monthlyTrend: Array.from(monthlyTrendMap.values()),
    budgets,
  };
}
