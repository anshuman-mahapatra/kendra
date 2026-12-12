import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface ReviewSummary {
  weekStart: string;
  tasksCompleted: number;
  totalTasksDue: number;
  habitCheckIns: number;
  habitCompletionRate: number;
  focusHours?: number;
  learningSessions?: number;
  productivityScore?: number;
  intelligenceSummary?: string;
  weeklyIncome: number;
  weeklySpending: number;
  avgSleepHours: number | null;
  avgMood: number | null;
  avgEnergy: number | null;
}

interface ReviewResponse {
  weekStart: string;
  summary: ReviewSummary;
  saved: {
    id: string;
    reflections: { wins?: string; challenges?: string; lessons?: string } | null;
    nextPriorities: string[] | null;
  } | null;
  history: Array<{ id: string; weekStart: string; summaryJson: ReviewSummary }>;
}

export function ReviewPage() {
  const { user } = useAppStore();
  const qc = useQueryClient();
  const [wins, setWins] = useState('');
  const [challenges, setChallenges] = useState('');
  const [lessons, setLessons] = useState('');
  const [prioritiesText, setPrioritiesText] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const { data } = useQuery({
    queryKey: ['weekly-review'],
    queryFn: () => apiFetch<ReviewResponse>('/reviews/current'),
  });

  useEffect(() => {
    if (data?.saved) {
      setWins(data.saved.reflections?.wins || '');
      setChallenges(data.saved.reflections?.challenges || '');
      setLessons(data.saved.reflections?.lessons || '');
      setPrioritiesText((data.saved.nextPriorities || []).join('\n'));
    }
  }, [data?.saved]);

  const saveReview = useMutation({
    mutationFn: () =>
      apiFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          weekStart: data?.weekStart,
          reflections: { wins, challenges, lessons },
          nextPriorities: prioritiesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 5),
        }),
      }),
    onSuccess: () => {
      setSavedBanner(true);
      qc.invalidateQueries({ queryKey: ['weekly-review'] });
    },
  });

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Weekly Intelligence Report</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Week starting {data?.weekStart} — automated productivity, focus, habits, spending, and learning summary.
        </p>
      </div>

      {s?.intelligenceSummary && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 p-4 text-sm text-indigo-950 dark:text-indigo-100">
          {s.intelligenceSummary}
        </div>
      )}

      {s && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Productivity</div>
            <div className="text-xl font-bold mt-1">{s.productivityScore ?? '—'}/100</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Tasks Done</div>
            <div className="text-xl font-bold mt-1">{s.tasksCompleted}</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Focus Hours</div>
            <div className="text-xl font-bold mt-1">{s.focusHours ?? 0}h</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Habit Rate</div>
            <div className="text-xl font-bold mt-1">{s.habitCompletionRate}%</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Learning / Notes</div>
            <div className="text-xl font-bold mt-1">{s.learningSessions ?? 0}</div>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-600 dark:text-slate-300">Spending</div>
            <div className="text-xl font-bold mt-1">
              {formatCurrency(s.weeklySpending, user?.currency, user?.locale)}
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveReview.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <h2 className="font-semibold">Guided Reflection & Next-Week Priorities</h2>

        <div>
          <label className="text-xs font-medium text-slate-500 block mb-1">1. Biggest wins this week</label>
          <textarea
            rows={2}
            value={wins}
            onChange={(e) => setWins(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500 block mb-1">2. Friction or challenges</label>
          <textarea
            rows={2}
            value={challenges}
            onChange={(e) => setChallenges(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500 block mb-1">3. Key lesson to carry forward</label>
          <textarea
            rows={2}
            value={lessons}
            onChange={(e) => setLessons(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500 block mb-1">
            4. Next week's top priorities (one per line)
          </label>
          <textarea
            rows={3}
            value={prioritiesText}
            onChange={(e) => setPrioritiesText(e.target.value)}
            placeholder="Ship project milestone&#10;Sleep 7.5+ hrs on 5 nights&#10;Review monthly budget"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
        </div>

        {savedBanner && <p className="text-xs text-emerald-600">Weekly review saved!</p>}

        <button className="px-5 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">
          Save Weekly Review
        </button>
      </form>

      {data?.history && data.history.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-3">Saved Review History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2">Week</th>
                  <th className="py-2">Tasks</th>
                  <th className="py-2">Habit Rate</th>
                  <th className="py-2">Spending</th>
                  <th className="py-2">Avg Sleep</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((rev) => (
                  <tr key={rev.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2 font-medium">{rev.weekStart.slice(0, 10)}</td>
                    <td className="py-2">{rev.summaryJson.tasksCompleted}</td>
                    <td className="py-2">{rev.summaryJson.habitCompletionRate}%</td>
                    <td className="py-2">
                      {formatCurrency(rev.summaryJson.weeklySpending, user?.currency, user?.locale)}
                    </td>
                    <td className="py-2">{rev.summaryJson.avgSleepHours ?? '—'}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
