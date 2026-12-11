import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export async function generateRuleBasedInsights(userId: string) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 14);

  const [healthLogs, tasks, habits, transactions, budgets, documents] = await Promise.all([
    prisma.healthLog.findMany({ where: { userId, logDate: { gte: since } }, orderBy: { logDate: 'desc' } }),
    prisma.task.findMany({ where: { userId, deletedAt: null, parentTaskId: null } }),
    prisma.habit.findMany({
      where: { userId, active: true },
      include: { logs: { where: { logDate: { gte: since } } } },
    }),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, type: 'EXPENSE', txnDate: { gte: since } },
      include: { category: true },
    }),
    prisma.budget.findMany({
      where: { userId, month: new Date().toISOString().slice(0, 7) },
      include: { category: true },
    }),
    prisma.document.findMany({ where: { userId, expiryDate: { not: null } } }),
  ]);

  const generated: Array<{ type: string; text: string }> = [];

  // 1. Sleep vs task completion insight (BRD FR-AI-01 example)
  const sleepMap = new Map(
    healthLogs
      .filter((h) => h.sleepHours !== null)
      .map((h) => [h.logDate.toISOString().slice(0, 10), Number(h.sleepHours)])
  );
  let highSleepDone = 0;
  let lowSleepDone = 0;
  for (const t of tasks) {
    if (t.status === 'DONE' && t.completedAt) {
      const key = t.completedAt.toISOString().slice(0, 10);
      const sleep = sleepMap.get(key);
      if (sleep !== undefined) {
        if (sleep >= 7) highSleepDone++;
        else lowSleepDone++;
      }
    }
  }
  if (highSleepDone > lowSleepDone && highSleepDone > 0) {
    generated.push({
      type: 'SLEEP_PRODUCTIVITY',
      text: `Your task completion is higher on well-rested days (${highSleepDone} tasks finished on 7+ hour sleep days vs ${lowSleepDone} on shorter-sleep days).`,
    });
  } else if (healthLogs.length >= 2) {
    const avgSleep =
      healthLogs.reduce((s, h) => s + Number(h.sleepHours ?? 0), 0) /
      Math.max(1, healthLogs.filter((h) => h.sleepHours !== null).length);
    if (avgSleep > 0 && avgSleep < 6.8) {
      generated.push({
        type: 'RECOVERY_ALERT',
        text: `Your recent sleep average is ${avgSleep.toFixed(1)} hrs. Aiming for 7+ hours tonight can protect focus and recovery.`,
      });
    }
  }

  // 2. Budget pacing insight
  const monthStart = new Date(`${new Date().toISOString().slice(0, 7)}-01T00:00:00Z`);
  for (const b of budgets) {
    const spent = transactions
      .filter((t) => t.categoryId === b.categoryId && t.txnDate >= monthStart)
      .reduce((s, t) => s + Number(t.amount), 0);
    const limit = Number(b.limitAmount);
    if (limit > 0 && spent >= limit * 0.85) {
      const pct = Math.round((spent / limit) * 100);
      generated.push({
        type: 'BUDGET_PACE',
        text: `You have used ${pct}% of your ${b.category.name} budget this month (${spent.toFixed(0)} / ${limit.toFixed(0)}).`,
      });
    }
  }

  // 3. Habit momentum insight
  if (habits.length > 0) {
    const totalDone = habits.reduce(
      (s, h) => s + h.logs.filter((l) => l.status === 'DONE').length,
      0
    );
    const possible = habits.length * 14;
    const rate = Math.round((totalDone / Math.max(1, possible)) * 100);
    generated.push({
      type: 'HABIT_MOMENTUM',
      text: `Across ${habits.length} active habit${habits.length > 1 ? 's' : ''}, your 14-day consistency is ${rate}%. Remember you can log a Rest day anytime without breaking your streak.`,
    });
  }

  // 4. Document expiry warning
  const now = new Date();
  for (const doc of documents) {
    if (!doc.expiryDate) continue;
    const daysLeft = Math.ceil((doc.expiryDate.getTime() - now.getTime()) / 86400000);
    if (daysLeft <= 30 && daysLeft >= 0) {
      generated.push({
        type: 'DOCUMENT_EXPIRY',
        text: `Document "${doc.title}" expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${doc.expiryDate.toISOString().slice(0, 10)}).`,
      });
    }
  }

  // Fallback onboarding insight if data is sparse
  if (generated.length === 0) {
    generated.push({
      type: 'GETTING_STARTED',
      text: 'Log 2–3 days of sleep, expenses, tasks, and habits to unlock personalized cross-domain insights.',
    });
  }

  // Refresh stored rule insights
  await prisma.insight.deleteMany({ where: { userId, source: 'RULE' } });
  await prisma.insight.createMany({
    data: generated.map((g) => ({
      userId,
      type: g.type,
      text: g.text,
      source: 'RULE',
    })),
  });

  return prisma.insight.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
}

export async function getDailyBriefing(userId: string) {
  const [user, topTasks, dueTasksCount, habits, insights, latestHealth] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, include: { settings: true } }),
    prisma.task.findMany({
      where: { userId, deletedAt: null, status: { not: 'DONE' }, isTopPriority: true },
      take: 3,
      orderBy: { dueAt: 'asc' },
    }),
    prisma.task.count({
      where: { userId, deletedAt: null, status: { not: 'DONE' } },
    }),
    prisma.habit.findMany({ where: { userId, active: true } }),
    generateRuleBasedInsights(userId),
    prisma.healthLog.findFirst({ where: { userId }, orderBy: { logDate: 'desc' } }),
  ]);

  const risks: string[] = [];
  if (latestHealth?.sleepHours && Number(latestHealth.sleepHours) < 6.5) {
    risks.push(`Low recent sleep (${Number(latestHealth.sleepHours)}h) — pace deep work carefully.`);
  }
  if (dueTasksCount > 8) {
    risks.push(`${dueTasksCount} open tasks in your backlog — focus on your Top 3 first.`);
  }

  const suggestedAction =
    topTasks.length > 0
      ? `Start with your top priority: "${topTasks[0].title}".`
      : habits.length > 0
        ? `Check in on your first habit ("${habits[0].title}") to build momentum.`
        : 'Pick 1–3 top priorities for today to anchor your Command Center.';

  return {
    greeting: `Good day, ${user?.name || 'there'}`,
    aiEnabled: Boolean(user?.settings?.aiEnabled),
    topPriorities: topTasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority })),
    risks,
    suggestedAction,
    insights,
    wellnessNotice: 'General wellness & personal productivity insights only — not medical or financial advice.',
  };
}

export async function chatWithAssistant(userId: string, prompt: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { settings: true },
  });

  if (!user?.settings?.aiEnabled) {
    throw new AppError(
      403,
      'AI Assistant is opt-in. Enable AI insights in Settings or the Insights page first.'
    );
  }

  const [tasks, goals, health, transactions, insights] = await Promise.all([
    prisma.task.findMany({ where: { userId, deletedAt: null }, take: 20 }),
    prisma.goal.findMany({ where: { userId }, take: 10 }),
    prisma.healthLog.findMany({ where: { userId }, orderBy: { logDate: 'desc' }, take: 7 }),
    prisma.transaction.findMany({
      where: { userId, deletedAt: null },
      include: { category: true },
      orderBy: { txnDate: 'desc' },
      take: 25,
    }),
    prisma.insight.findMany({ where: { userId }, take: 5 }),
  ]);

  const openTasks = tasks.filter((t) => t.status !== 'DONE').length;
  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const totalSpent = transactions
    .filter((t) => t.type === 'EXPENSE')
    .reduce((s, t) => s + Number(t.amount), 0);
  const avgSleep = health.filter((h) => h.sleepHours !== null);
  const meanSleep = avgSleep.length
    ? (avgSleep.reduce((s, h) => s + Number(h.sleepHours), 0) / avgSleep.length).toFixed(1)
    : 'N/A';

  const contextSummary = {
    openTasks,
    doneTasks,
    activeGoals: goals.map((g) => `${g.title} (${g.progressPct}%)`),
    recentExpenseTotal: totalSpent.toFixed(2),
    currency: user.currency,
    avgSleep7d: meanSleep,
    topInsights: insights.map((i) => i.text),
  };

  if (env.OPENAI_API_KEY) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          messages: [
            {
              role: 'system',
              content:
                'You are LifeOS Assistant. Answer concisely based ONLY on the user data provided. Do not give medical, legal, or financial investment advice.',
            },
            {
              role: 'user',
              content: `User data summary: ${JSON.stringify(contextSummary)}\n\nQuestion: ${prompt}`,
            },
          ],
          max_tokens: 300,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const reply = json.choices?.[0]?.message?.content;
        if (reply) {
          return { reply, source: 'AI', sharedContext: contextSummary };
        }
      }
    } catch {
      // Fall back gracefully to local rule-based summary
    }
  }

  // Deterministic local assistant fallback when no external LLM key is configured
  const q = prompt.toLowerCase();
  let reply = `Here is your live LifeOS snapshot: You have ${openTasks} open task(s) (${doneTasks} completed), ${goals.length} goal(s), ${user.currency} ${totalSpent.toFixed(2)} in recent expenses, and a 7-day average sleep of ${meanSleep} hrs.`;

  if (q.includes('spend') || q.includes('money') || q.includes('budget') || q.includes('expense')) {
    reply = `Your recent tracked expenses total ${user.currency} ${totalSpent.toFixed(2)} across ${transactions.filter((t) => t.type === 'EXPENSE').length} transactions. Check the Finance tab for category breakdowns and budget thresholds.`;
  } else if (q.includes('sleep') || q.includes('health') || q.includes('burnout') || q.includes('energy')) {
    reply = `Over your last ${health.length} health logs, your average sleep is ${meanSleep} hours. ${insights[0]?.text ?? ''}`;
  } else if (q.includes('goal') || q.includes('task') || q.includes('focus') || q.includes('priority')) {
    reply = `You currently have ${openTasks} open tasks and ${goals.length} tracked goal(s): ${contextSummary.activeGoals.join(', ') || 'none yet'}. Focus on marking up to 3 Top Priorities today.`;
  }

  return {
    reply,
    source: 'RULE_FALLBACK',
    sharedContext: contextSummary,
  };
}
