import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts';
import { ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { todayISO } from '../lib/format';

interface HealthTrends {
  range: '7d' | '30d';
  disclaimer: string;
  averages: {
    sleepHours: number | null;
    mood: number | null;
    energy: number | null;
    exerciseMin: number | null;
    waterMl: number | null;
  };
  burnoutRisk: 'LOW' | 'MODERATE' | 'ELEVATED' | 'INSUFFICIENT_DATA';
  series: Array<{
    date: string;
    sleepHours: number | null;
    mood: number | null;
    energy: number | null;
  }>;
}

export function HealthPage() {
  const qc = useQueryClient();
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [logDate, setLogDate] = useState(todayISO());
  const [sleepHours, setSleepHours] = useState('7.5');
  const [mood, setMood] = useState('4');
  const [energy, setEnergy] = useState('4');
  const [exerciseMin, setExerciseMin] = useState('30');
  const [waterMl, setWaterMl] = useState('2200');
  const [weight, setWeight] = useState('');

  const { data: trends } = useQuery({
    queryKey: ['health-trends', range],
    queryFn: () => apiFetch<HealthTrends>(`/health/trends?range=${range}`),
  });

  const saveLog = useMutation({
    mutationFn: () =>
      apiFetch('/health-logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate,
          sleepHours: sleepHours ? Number(sleepHours) : null,
          mood: mood ? Number(mood) : null,
          energy: energy ? Number(energy) : null,
          exerciseMin: exerciseMin ? Number(exerciseMin) : null,
          waterMl: waterMl ? Number(waterMl) : null,
          weight: weight ? Number(weight) : null,
        }),
      }),
    onSuccess: () => qc.invalidateQueries(),
  });

  const riskBadgeColor =
    trends?.burnoutRisk === 'LOW'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
      : trends?.burnoutRisk === 'MODERATE'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Health & Wellness</h1>
          <p className="text-sm text-slate-500">Log sleep, mood, energy, exercise, hydration, and weight.</p>
        </div>

        <div className="flex items-center gap-2">
          {trends && (
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${riskBadgeColor}`}>
              Burnout Risk: {trends.burnoutRisk.replace('_', ' ')}
            </span>
          )}
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </div>
      </div>

      {/* Mandatory General Wellness Disclaimer (FR-HLT-04) */}
      <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3.5 flex items-center gap-2.5 text-xs text-sky-800 dark:text-sky-200">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>
          {trends?.disclaimer ||
            'Kendra provides general wellness tracking and information only, not medical diagnosis or treatment advice.'}
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveLog.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-2 md:grid-cols-7 gap-3 items-end"
      >
        <div>
          <label className="text-xs text-slate-500 block mb-1">Date</label>
          <input
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Sleep (hrs)</label>
          <input
            type="number"
            step="0.1"
            value={sleepHours}
            onChange={(e) => setSleepHours(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Mood (1-5)</label>
          <input
            type="number"
            min="1"
            max="5"
            value={mood}
            onChange={(e) => setMood(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Energy (1-5)</label>
          <input
            type="number"
            min="1"
            max="5"
            value={energy}
            onChange={(e) => setEnergy(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Exercise (m)</label>
          <input
            type="number"
            value={exerciseMin}
            onChange={(e) => setExerciseMin(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">Water (ml)</label>
          <input
            type="number"
            value={waterMl}
            onChange={(e) => setWaterMl(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm"
          />
        </div>
        <button className="py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">
          Save Log
        </button>
      </form>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="font-semibold mb-4">Sleep, Mood & Energy Trends ({range})</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trends?.series ?? []}>
              <XAxis dataKey="date" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Line type="monotone" dataKey="sleepHours" stroke="#4f46e5" name="Sleep (hrs)" strokeWidth={2} />
              <Line type="monotone" dataKey="mood" stroke="#10b981" name="Mood" strokeWidth={2} />
              <Line type="monotone" dataKey="energy" stroke="#f59e0b" name="Energy" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
