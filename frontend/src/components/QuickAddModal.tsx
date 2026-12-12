import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { apiFetch } from '../lib/api';
import { todayISO } from '../lib/format';

type QuickTab = 'inbox' | 'task' | 'expense' | 'mood' | 'water' | 'note';

export function QuickAddModal() {
  const { quickAddOpen, setQuickAddOpen } = useAppStore();
  const [tab, setTab] = useState<QuickTab>('inbox');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [mood, setMood] = useState('4');
  const [waterMl, setWaterMl] = useState('500');
  const [note, setNote] = useState('');
  const [inboxKind, setInboxKind] = useState<'IDEA' | 'TASK' | 'LINK' | 'EXPENSE' | 'WORK_ISSUE' | 'REMINDER'>('IDEA');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');
  const [msg, setMsg] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data: accounts = [] } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/accounts'),
    enabled: quickAddOpen && tab === 'expense',
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<Array<{ id: string; name: string; type: string }>>('/categories'),
    enabled: quickAddOpen && tab === 'expense',
  });

  const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (tab === 'inbox') {
        return apiFetch('/inbox', {
          method: 'POST',
          body: JSON.stringify({ content: title, kind: inboxKind, workspace }),
        });
      }
      if (tab === 'task') {
        return apiFetch('/tasks', {
          method: 'POST',
          body: JSON.stringify({ title, dueAt: todayISO(), priority: 'MEDIUM', workspace }),
        });
      }
      if (tab === 'expense') {
        return apiFetch('/transactions', {
          method: 'POST',
          body: JSON.stringify({
            accountId: accountId || accounts[0]?.id,
            categoryId: categoryId || expenseCategories[0]?.id,
            amount: Number(amount),
            type: 'EXPENSE',
            txnDate: todayISO(),
            notes: title || undefined,
          }),
        });
      }
      if (tab === 'mood') {
        return apiFetch('/health-logs', {
          method: 'POST',
          body: JSON.stringify({ logDate: todayISO(), mood: Number(mood) }),
        });
      }
      if (tab === 'water') {
        return apiFetch('/health-logs', {
          method: 'POST',
          body: JSON.stringify({ logDate: todayISO(), waterMl: Number(waterMl) }),
        });
      }
      return apiFetch('/journal', {
        method: 'POST',
        body: JSON.stringify({ entryDate: todayISO(), content: note, title: 'Quick note' }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries();
      setTitle('');
      setAmount('');
      setNote('');
      setMsg('Saved!');
      setTimeout(() => {
        setMsg(null);
        setQuickAddOpen(false);
      }, 450);
    },
  });

  if (!quickAddOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Add"
      onClick={() => setQuickAddOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-semibold text-base">Quick Capture</h2>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            aria-label="Close quick capture"
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-1.5 flex-wrap">
          {(['inbox', 'task', 'expense', 'mood', 'water', 'note'] as QuickTab[]).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => {
                setTab(t);
                setMsg(null);
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium capitalize ${
                tab === t
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMutation.mutate();
          }}
          className="p-5 space-y-4"
        >
          {tab === 'inbox' && (
            <>
              <textarea
                required
                rows={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Capture an idea, task, link, expense, or work issue..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={inboxKind}
                  onChange={(e) => setInboxKind(e.target.value as typeof inboxKind)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="IDEA">Idea</option>
                  <option value="TASK">Task</option>
                  <option value="LINK">Link</option>
                  <option value="EXPENSE">Expense</option>
                  <option value="WORK_ISSUE">Work Issue</option>
                  <option value="REMINDER">Reminder</option>
                </select>
                <select
                  value={workspace}
                  onChange={(e) => setWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="PERSONAL">Personal</option>
                  <option value="PROFESSIONAL">Professional</option>
                </select>
              </div>
            </>
          )}

          {tab === 'task' && (
            <>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What needs to be done?"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="PERSONAL">Personal Workspace</option>
                <option value="PROFESSIONAL">Professional Workspace</option>
              </select>
            </>
          )}

          {tab === 'expense' && (
            <>
              <input
                required
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={accountId || accounts[0]?.id || ''}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={categoryId || expenseCategories[0]?.id || ''}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </>
          )}

          {tab === 'mood' && (
            <div>
              <label className="text-xs text-slate-600 dark:text-slate-300 block mb-2">
                Today's Mood (1 = Low, 5 = Great)
              </label>
              <div className="flex gap-2">
                {['1', '2', '3', '4', '5'].map((v) => (
                  <button
                    type="button"
                    key={v}
                    onClick={() => setMood(v)}
                    className={`flex-1 py-2 rounded-lg border text-sm font-medium ${
                      mood === v
                        ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-200'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'water' && (
            <div>
              <label className="text-xs text-slate-600 dark:text-slate-300 block mb-1">
                Water Intake (ml)
              </label>
              <input
                required
                type="number"
                value={waterMl}
                onChange={(e) => setWaterMl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
          )}

          {tab === 'note' && (
            <textarea
              required
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write an encrypted quick note..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          )}

          {submitMutation.isError && (
            <p className="text-xs text-rose-600">{(submitMutation.error as Error).message}</p>
          )}
          {msg && <p className="text-xs text-emerald-600 font-medium">{msg}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="px-4 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
            >
              {submitMutation.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
