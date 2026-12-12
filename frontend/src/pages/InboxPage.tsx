import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Inbox,
  CheckSquare,
  CalendarClock,
  BookLock,
  Archive,
  ArchiveRestore,
  Trash2,
  Plus,
  ExternalLink,
} from 'lucide-react';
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

const KIND_BADGE: Record<InboxItem['kind'], string> = {
  IDEA: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-200 border-violet-200 dark:border-violet-800',
  TASK: 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-200 border-brand-200 dark:border-brand-800',
  LINK: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-200 border-sky-200 dark:border-sky-800',
  EXPENSE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
  WORK_ISSUE: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200 border-amber-200 dark:border-amber-800',
  REMINDER: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200 border-rose-200 dark:border-rose-800',
};

export function InboxPage() {
  const { user, showToast } = useAppStore();
  const qc = useQueryClient();
  const [content, setContent] = useState('');
  const [kind, setKind] = useState<InboxItem['kind']>('IDEA');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');
  const [url, setUrl] = useState('');
  const [amount, setAmount] = useState('');
  const [filter, setFilter] = useState<'UNTRIAGED' | 'CONVERTED' | 'ARCHIVED' | 'ALL'>('UNTRIAGED');

  const { data: items = [] } = useQuery({
    queryKey: ['inbox', filter],
    queryFn: () =>
      apiFetch<InboxItem[]>(filter === 'ALL' ? '/inbox' : `/inbox?status=${filter}`),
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
      showToast(
        vars.target === 'ARCHIVE'
          ? 'Moved item to Archive'
          : `Converted item to ${vars.target.toLowerCase()}`
      );
    },
  });

  const unarchiveItem = useMutation({
    mutationFn: (id: string) => apiFetch(`/inbox/${id}/unarchive`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries();
      showToast('Restored item back to To Triage');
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
            Capture thoughts, links, expenses, work issues, or reminders fast — organize or unarchive anytime.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-0.5">
          {([
            { id: 'UNTRIAGED', label: 'To Triage' },
            { id: 'CONVERTED', label: 'Converted' },
            { id: 'ARCHIVED', label: 'Archived' },
            { id: 'ALL', label: 'All' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Capture Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          addItem.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-sm"
      >
        <textarea
          required
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Dump anything on your mind..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InboxItem['kind'])}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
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
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
          >
            <option value="PERSONAL">Personal</option>
            <option value="PROFESSIONAL">Work</option>
          </select>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL (optional)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
          />
          <input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (opt)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-xs"
          />
          <button
            disabled={addItem.isPending}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold px-4 py-2 transition-colors disabled:opacity-60"
          >
            <Plus className="w-4 h-4" /> Capture
          </button>
        </div>
      </form>

      {/* Clean Captured Entries Log */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-600 dark:text-slate-300">
            {filter === 'ARCHIVED'
              ? 'No archived inbox entries.'
              : filter === 'CONVERTED'
                ? 'No converted entries yet.'
                : 'Inbox zero! Capture a thought above to get started.'}
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
            >
              {/* Top Header Strip */}
              <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full border font-semibold text-[11px] ${KIND_BADGE[item.kind]}`}
                  >
                    {item.kind.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium">
                    {item.workspace === 'PROFESSIONAL' ? 'Work' : 'Personal'}
                  </span>
                  {item.status !== 'UNTRIAGED' && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        item.status === 'ARCHIVED'
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {item.status === 'CONVERTED' && item.convertedTo
                        ? `Converted → ${item.convertedTo}`
                        : 'Archived'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                  {item.amount !== null && (
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.amount, user?.currency, user?.locale)}
                    </span>
                  )}
                  <span>{formatShortDate(item.createdAt)}</span>
                </div>
              </div>

              {/* Body */}
              <div className="p-4 space-y-2">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {item.content}
                </p>
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-brand-600 dark:text-brand-300 hover:underline break-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    {item.url}
                  </a>
                )}
              </div>

              {/* Clean Footer Action Bar */}
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.status === 'UNTRIAGED' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => convertItem.mutate({ id: item.id, target: 'TASK' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950 text-xs font-medium"
                      >
                        <CheckSquare className="w-3.5 h-3.5" /> Task
                      </button>
                      <button
                        type="button"
                        onClick={() => convertItem.mutate({ id: item.id, target: 'REMINDER' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950 text-xs font-medium"
                      >
                        <CalendarClock className="w-3.5 h-3.5" /> Reminder
                      </button>
                      <button
                        type="button"
                        onClick={() => convertItem.mutate({ id: item.id, target: 'JOURNAL' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950 text-xs font-medium"
                      >
                        <BookLock className="w-3.5 h-3.5" /> Journal
                      </button>
                      <button
                        type="button"
                        onClick={() => convertItem.mutate({ id: item.id, target: 'ARCHIVE' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                      >
                        <Archive className="w-3.5 h-3.5" /> Archive
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => unarchiveItem.mutate(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-200 hover:bg-brand-100 text-xs font-semibold"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      {item.status === 'ARCHIVED' ? 'Unarchive' : 'Move Back to To Triage'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => deleteItem.mutate(item.id)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-slate-500 hover:text-rose-600 text-xs font-medium"
                  title="Delete entry"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
