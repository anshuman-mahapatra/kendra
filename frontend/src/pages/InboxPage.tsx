import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, CheckSquare, CalendarClock, BookLock, Archive, Trash2, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface InboxItem {
  id: string;
  content: string;
  kind: 'IDEA' | 'TASK' | 'LINK' | 'EXPENSE' | 'WORK_ISSUE' | 'REMINDER';
  workspace: 'PERSONAL' | 'PROFESSIONAL';
  url: string | null;
  amount: number | null;
  status: 'UNTRIAGED' | 'CONVERTED' | 'ARCHIVED';
  convertedTo: string | null;
  createdAt: string;
}

export function InboxPage() {
  const { user, showToast } = useAppStore();
  const qc = useQueryClient();
  const [content, setContent] = useState('');
  const [kind, setKind] = useState<InboxItem['kind']>('IDEA');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');
  const [url, setUrl] = useState('');
  const [amount, setAmount] = useState('');
  const [filter, setFilter] = useState<'UNTRIAGED' | 'ALL'>('UNTRIAGED');

  const { data: items = [] } = useQuery({
    queryKey: ['inbox', filter],
    queryFn: () =>
      apiFetch<InboxItem[]>(filter === 'UNTRIAGED' ? '/inbox?status=UNTRIAGED' : '/inbox'),
  });

  const addItem = useMutation({
    mutationFn: () =>
      apiFetch('/inbox', {
        method: 'POST',
        body: JSON.stringify({
          content,
          kind,
          workspace,
          url: url || null,
          amount: amount ? Number(amount) : null,
        }),
      }),
    onSuccess: () => {
      setContent('');
      setUrl('');
      setAmount('');
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  const convertItem = useMutation({
    mutationFn: ({ id, target }: { id: string; target: 'TASK' | 'REMINDER' | 'JOURNAL' | 'ARCHIVE' }) =>
      apiFetch(`/inbox/${id}/convert`, {
        method: 'POST',
        body: JSON.stringify({ target }),
      }),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries();
      showToast(`Converted item to ${vars.target.toLowerCase()}`);
    },
  });

  const deleteItem = useMutation({
    mutationFn: (id: string) => apiFetch(`/inbox/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inbox'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Inbox className="w-6 h-6 text-brand-600" /> Life Inbox
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Capture any thought, link, expense, work issue, or reminder fast — categorize later.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5">
          {(['UNTRIAGED', 'ALL'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                filter === f ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {f === 'UNTRIAGED' ? 'To Triage' : 'All'}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addItem.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
      >
        <textarea
          required
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Dump anything on your mind..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InboxItem['kind'])}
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
            <option value="PROFESSIONAL">Work / Professional</option>
          </select>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL (optional)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
          />
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (opt)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
          />
          <button className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium px-4 py-2">
            <Plus className="w-4 h-4" /> Capture
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-600 dark:text-slate-300">
            Inbox zero! Nothing waiting to be triaged.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200 font-medium">
                    {item.kind.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {item.workspace === 'PROFESSIONAL' ? 'Work' : 'Personal'}
                  </span>
                  {item.amount !== null && (
                    <span className="font-semibold">
                      {formatCurrency(item.amount, user?.currency, user?.locale)}
                    </span>
                  )}
                  <span className="text-slate-500">{formatShortDate(item.createdAt)}</span>
                  {item.status !== 'UNTRIAGED' && (
                    <span className="text-emerald-600 font-medium">· {item.status}</span>
                  )}
                </div>
                <p className="text-sm font-medium">{item.content}</p>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-brand-600 hover:underline break-all"
                  >
                    {item.url}
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {item.status === 'UNTRIAGED' && (
                  <>
                    <button
                      type="button"
                      onClick={() => convertItem.mutate({ id: item.id, target: 'TASK' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-xs font-medium"
                      title="Convert to Task"
                    >
                      <CheckSquare className="w-3.5 h-3.5" /> Task
                    </button>
                    <button
                      type="button"
                      onClick={() => convertItem.mutate({ id: item.id, target: 'REMINDER' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-xs font-medium"
                      title="Convert to Reminder"
                    >
                      <CalendarClock className="w-3.5 h-3.5" /> Reminder
                    </button>
                    <button
                      type="button"
                      onClick={() => convertItem.mutate({ id: item.id, target: 'JOURNAL' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 text-xs font-medium"
                      title="Save to Encrypted Journal"
                    >
                      <BookLock className="w-3.5 h-3.5" /> Journal
                    </button>
                    <button
                      type="button"
                      onClick={() => convertItem.mutate({ id: item.id, target: 'ARCHIVE' })}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Archive"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => deleteItem.mutate(item.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
