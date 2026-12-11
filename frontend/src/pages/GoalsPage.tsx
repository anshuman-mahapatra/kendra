import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, CheckCircle2, Circle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface GoalItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  targetDate: string | null;
  targetAmount: string | null;
  currentAmount: string | null;
  status: string;
  progressPct: number;
  milestones: Array<{ id: string; title: string; done: boolean }>;
  _count?: { tasks: number; habits: number };
}

export function GoalsPage() {
  const { user } = useAppStore();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Growth');
  const [targetDate, setTargetDate] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const { data: goals = [], isLoading } = useQuery({
    queryKey: ['goals'],
    queryFn: () => apiFetch<GoalItem[]>('/goals'),
  });

  const createGoal = useMutation({
    mutationFn: () =>
      apiFetch('/goals', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          targetDate: targetDate || null,
          targetAmount: targetAmount ? Number(targetAmount) : null,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setTargetDate('');
      setTargetAmount('');
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const addMilestone = useMutation({
    mutationFn: ({ goalId, mTitle }: { goalId: string; mTitle: string }) =>
      apiFetch(`/goals/${goalId}/milestones`, {
        method: 'POST',
        body: JSON.stringify({ title: mTitle }),
      }),
    onSuccess: (_d, vars) => {
      setMilestoneInputs((prev) => ({ ...prev, [vars.goalId]: '' }));
      qc.invalidateQueries({ queryKey: ['goals'] });
    },
  });

  const toggleMilestone = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      apiFetch(`/milestones/${id}`, { method: 'PATCH', body: JSON.stringify({ done }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const deleteGoal = useMutation({
    mutationFn: (id: string) => apiFetch(`/goals/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['goals'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Goals & Milestones</h1>
        <p className="text-sm text-slate-500">
          Progress updates automatically as you complete milestones, linked tasks, and habits.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createGoal.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New goal title..."
          className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="Growth">Growth</option>
          <option value="Health">Health</option>
          <option value="Money">Money</option>
          <option value="Focus">Focus</option>
          <option value="Relationships">Relationships</option>
        </select>
        <input
          type="number"
          value={targetAmount}
          onChange={(e) => setTargetAmount(e.target.value)}
          placeholder="Savings target (opt)"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <button className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2">
          <Plus className="w-4 h-4" /> Add Goal
        </button>
      </form>

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading goals...</div>
      ) : goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
          No goals yet. Create your first goal above and break it down into milestones.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {goals.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200 mb-1">
                    {g.category} · {g.status}
                  </span>
                  <h2 className="font-semibold text-base">{g.title}</h2>
                  {g.targetDate && (
                    <p className="text-xs text-slate-500">Target: {formatShortDate(g.targetDate)}</p>
                  )}
                  {g.targetAmount && (
                    <p className="text-xs text-slate-500">
                      Financial target: {formatCurrency(g.currentAmount || 0, user?.currency, user?.locale)} /{' '}
                      {formatCurrency(g.targetAmount, user?.currency, user?.locale)}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => deleteGoal.mutate(g.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Delete goal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500">
                    Computed Progress ({g._count?.tasks ?? 0} tasks, {g._count?.habits ?? 0} habits)
                  </span>
                  <span className="font-semibold">{g.progressPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all"
                    style={{ width: `${g.progressPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500">Milestones</div>
                {g.milestones.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => toggleMilestone.mutate({ id: m.id, done: !m.done })}
                    className="w-full flex items-center gap-2 text-left text-sm py-1 hover:text-brand-600"
                  >
                    {m.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={m.done ? 'line-through text-slate-400' : ''}>{m.title}</span>
                  </button>
                ))}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = (milestoneInputs[g.id] || '').trim();
                    if (val) addMilestone.mutate({ goalId: g.id, mTitle: val });
                  }}
                  className="flex gap-2 pt-1"
                >
                  <input
                    value={milestoneInputs[g.id] || ''}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({ ...prev, [g.id]: e.target.value }))
                    }
                    placeholder="Add milestone..."
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1 text-xs"
                  />
                  <button className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
                    Add
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
