import { prisma } from '../lib/prisma';

export async function listHealthLogs(userId: string, days = 30) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - days);

  return prisma.healthLog.findMany({
    where: { userId, logDate: { gte: since } },
    orderBy: { logDate: 'desc' },
  });
}

export async function upsertHealthLog(
  userId: string,
  data: {
    logDate: string;
    sleepHours?: number | null;
    mood?: number | null;
    energy?: number | null;
    exerciseMin?: number | null;
    waterMl?: number | null;
    weight?: number | null;
  }
) {
  const logDate = new Date(`${data.logDate.slice(0, 10)}T00:00:00Z`);

  return prisma.healthLog.upsert({
    where: { userId_logDate: { userId, logDate } },
    update: {
      ...(data.sleepHours !== undefined ? { sleepHours: data.sleepHours } : {}),
      ...(data.mood !== undefined ? { mood: data.mood } : {}),
      ...(data.energy !== undefined ? { energy: data.energy } : {}),
      ...(data.exerciseMin !== undefined ? { exerciseMin: data.exerciseMin } : {}),
      ...(data.waterMl !== undefined ? { waterMl: data.waterMl } : {}),
      ...(data.weight !== undefined ? { weight: data.weight } : {}),
    },
    create: {
      userId,
      logDate,
      sleepHours: data.sleepHours ?? null,
      mood: data.mood ?? null,
      energy: data.energy ?? null,
      exerciseMin: data.exerciseMin ?? null,
      waterMl: data.waterMl ?? null,
      weight: data.weight ?? null,
    },
  });
}

export async function getHealthTrends(userId: string, range: '7d' | '30d' = '7d') {
  const days = range === '30d' ? 30 : 7;
  const logs = await listHealthLogs(userId, days);
  const chronological = [...logs].reverse();

  const avg = (values: Array<number | null | undefined>) => {
    const valid = values.filter((v): v is number => v !== null && v !== undefined);
    if (valid.length === 0) return null;
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2));
  };

  const avgSleep = avg(logs.map((l) => (l.sleepHours !== null ? Number(l.sleepHours) : null)));
  const avgMood = avg(logs.map((l) => l.mood));
  const avgEnergy = avg(logs.map((l) => l.energy));
  const avgExercise = avg(logs.map((l) => l.exerciseMin));
  const avgWater = avg(logs.map((l) => l.waterMl));

  // Recovery / burnout-risk heuristic (FR-HLT-03, general wellness info only)
  let burnoutRisk: 'LOW' | 'MODERATE' | 'ELEVATED' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA';
  if (logs.length >= 2) {
    let riskPoints = 0;
    if (avgSleep !== null && avgSleep < 6.5) riskPoints += 2;
    else if (avgSleep !== null && avgSleep < 7.2) riskPoints += 1;
    if (avgEnergy !== null && avgEnergy < 2.8) riskPoints += 2;
    else if (avgEnergy !== null && avgEnergy < 3.5) riskPoints += 1;
    if (avgMood !== null && avgMood < 2.8) riskPoints += 1;

    burnoutRisk = riskPoints >= 3 ? 'ELEVATED' : riskPoints >= 1 ? 'MODERATE' : 'LOW';
  }

  return {
    range,
    disclaimer:
      'LifeOS provides general wellness tracking and insights only, not medical diagnosis or treatment advice.',
    averages: {
      sleepHours: avgSleep,
      mood: avgMood,
      energy: avgEnergy,
      exerciseMin: avgExercise,
      waterMl: avgWater,
    },
    burnoutRisk,
    series: chronological.map((l) => ({
      date: l.logDate.toISOString().slice(0, 10),
      sleepHours: l.sleepHours !== null ? Number(l.sleepHours) : null,
      mood: l.mood,
      energy: l.energy,
      exerciseMin: l.exerciseMin,
      waterMl: l.waterMl,
      weight: l.weight !== null ? Number(l.weight) : null,
    })),
  };
}
