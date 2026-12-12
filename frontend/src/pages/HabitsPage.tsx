import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flame, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface HabitItem {
  id: string;
  title: string;
  frequency: 'DAILY' | 'WEEKLY' | 'CUSTOM';
  reminderTime: string | null;
  goal?: { id: string; title: string } | null;
  logs: Array<{ logDate: string; status: 'DONE' | 'REST' | 'SKIPPED' }>;
  stats: {
    currentStreak: number;
    bestStreak: number;
    completionRate: number;
    todayStatus: string | null;
  };
}

export function HabitsPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<'DAILY' | 'WEEKLY'>('DAILY');
  const [goalId, setGoalId] = useState('');

  const { data: habits = [] } = useQuery({
    queryKey: ['habits'],
    queryFn: () => apiFetch<HabitItem[]>('/habits'),
  });

  const { data: goals = [] } = useQuery({
    queryKey: ['goals'],
    queryFn: () => apiFetch<Array<{ id: string; title: string }>>('/goals'),
  });

  const createHabit = useMutation({
    mutationFn: () =>
      apiFetch('/habits', {
        method: 'POST',
        body: JSON.stringify({ title, frequency, goalId: goalId || null }),
      }),
    onSuccess: () => {
      setTitle('');
      qc.invalidateQueries({ queryKey: ['habits'] });
    },
  });

  const checkIn = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'DONE' | 'REST' | 'SKIPPED' }) =>
      apiFetch(`/habits/${id}/check-in`, { method: 'POST', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['habits'] });
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const deleteHabit = useMutation({
    mutationFn: (id: string) => apiFetch(`/habits/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });

  const last28Days = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (27 - i));
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Habits & Streaks</h1>
        <p className="text-sm text-slate-500">
          Non-judgmental tracking: mark a <strong>Rest</strong> day whenever you need recovery without breaking your streak.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createHabit.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New habit (e.g., 20m Walk, Read 10 pages)..."
          className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <select
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">Optional goal link</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as 'DAILY' | 'WEEKLY')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm"
          >
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
          </select>
          <button className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-3 py-2">
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {habits.map((h) => {
          const logMap = new Map(h.logs.map((l) => [l.logDate.slice(0, 10), l.status]));
          return (
            <div
              key={h.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-base">{h.title}</h2>
                  <p className="text-xs text-slate-500">
                    {h.frequency} {h.goal ? `· Goal: ${h.goal.title}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => deleteHabit.mutate(h.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                  <div className="text-lg font-bold text-amber-700 dark:text-amber-400 flex items-center justify-center gap-1">
                    {h.stats.currentStreak > 0 ? (
                      <>
                        <Flame className="w-4 h-4" /> {h.stats.currentStreak}
                      </>
                    ) : (
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        No streak yet
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">Current Streak</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-lg font-bold">{h.stats.bestStreak}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">Best Streak</div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {h.stats.completionRate}%
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">Completion Rate</div>
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mb-1.5">28-Day Heatmap</div>
                <div className="grid grid-cols-14 gap-1" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
                  {last28Days.map((d) => {
                    const st = logMap.get(d);
                    const cls =
                      st === 'DONE'
                        ? 'bg-emerald-500'
                        : st === 'REST'
                          ? 'bg-sky-400'
                          : st === 'SKIPPED'
                            ? 'bg-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800';
                    return <div key={d} title={`${d}: ${st || 'No log'}`} className={`h-4 rounded-sm ${cls}`} />;
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => checkIn.mutate({ id: h.id, status: 'DONE' })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium ${
                    h.stats.todayStatus === 'DONE'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
                  }`}
                >
                  Done Today
                </button>
                <button
                  onClick={() => checkIn.mutate({ id: h.id, status: 'REST' })}
                  className={`px-3 py-2 rounded-lg text-xs font-medium ${
                    h.stats.todayStatus === 'REST'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-200'
                  }`}
                >
                  Rest Day
                </button>
                <button
                  onClick={() => checkIn.mutate({ id: h.id, status: 'SKIPPED' })}
                  className="px-3 py-2 rounded-lg text-xs text-slate-500 bg-slate-100 dark:bg-slate-800"
                >
                  Skip
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
