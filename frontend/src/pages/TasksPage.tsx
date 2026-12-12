import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star, Trash2, List, Columns3, Calendar as CalendarIcon, Plus, Play } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate, todayISO } from '../lib/format';

interface TaskItem {
  id: string;
  title: string;
  notes: string | null;
  dueAt: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  recurrenceRule: string | null;
  isTopPriority: boolean;
  workspace: string;
  estimatedMinutes: number | null;
  scheduledTime: string | null;
  goal?: { id: string; title: string } | null;
  subtasks: Array<{ id: string; title: string; status: string }>;
}

export function TasksPage() {
  const [params] = useSearchParams();
  const highlightId = params.get('highlight');
  const qc = useQueryClient();
  const [view, setView] = useState<'list' | 'board' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState('');
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState(todayISO());
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [goalId, setGoalId] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState('NONE');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');
  const [estimatedMinutes, setEstimatedMinutes] = useState('30');
  const [scheduledTime, setScheduledTime] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', statusFilter],
    queryFn: () => apiFetch<TaskItem[]>(statusFilter ? `/tasks?status=${statusFilter}` : '/tasks'),
  });

  const { data: goals = [] } = useQuery({
    queryKey: ['goals'],
    queryFn: () => apiFetch<Array<{ id: string; title: string }>>('/goals'),
  });

  const createTask = useMutation({
    mutationFn: () =>
      apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          dueAt: dueAt || null,
          priority,
          goalId: goalId || null,
          recurrenceRule,
          workspace,
          estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : null,
          scheduledTime: scheduledTime || null,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      setScheduledTime('');
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['goals'] });
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  const updateTask = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['goals'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
    },
    onError: (e: Error) => setErrorMsg(e.message),
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) => apiFetch(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Tasks & Calendar</h1>
          <p className="text-sm text-slate-500">Star up to 3 daily priorities. Supports recurring tasks and goal links.</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DONE">Done</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5">
            {[
              { id: 'list', icon: List, label: 'List' },
              { id: 'board', icon: Columns3, label: 'Board' },
              { id: 'calendar', icon: CalendarIcon, label: 'Calendar' },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  onClick={() => setView(v.id as 'list' | 'board' | 'calendar')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                    view === v.id
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createTask.mutate();
        }}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-6 gap-3"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task..."
          className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="LOW">Low</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="URGENT">Urgent</option>
        </select>
        <select
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">No goal link</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
        <div className="flex gap-2 md:col-span-6 flex-wrap">
          <select
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
          >
            <option value="PERSONAL">Personal</option>
            <option value="PROFESSIONAL">Work</option>
          </select>
          <input
            type="time"
            value={scheduledTime}
            onChange={(e) => setScheduledTime(e.target.value)}
            title="Scheduled time (Up Next)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs"
          />
          <input
            type="number"
            min="5"
            max="480"
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            placeholder="Est. mins"
            title="Estimated duration (minutes)"
            className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs"
          />
          <select
            value={recurrenceRule}
            onChange={(e) => setRecurrenceRule(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
            title="Recurrence"
          >
            <option value="NONE">Once</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
          <button className="ml-auto inline-flex items-center justify-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2">
            <Plus className="w-4 h-4" /> Add Task
          </button>
        </div>
      </form>

      {errorMsg && <p className="text-sm text-rose-600">{errorMsg}</p>}

      {view === 'list' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {tasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No tasks match your filters.</div>
          ) : (
            tasks.map((t) => (
              <div
                key={t.id}
                className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                  highlightId === t.id ? 'bg-brand-50/70 dark:bg-brand-950/40 ring-1 ring-inset ring-brand-500' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() =>
                      updateTask.mutate({
                        id: t.id,
                        payload: { isTopPriority: !t.isTopPriority },
                      })
                    }
                    className={`p-1 rounded ${
                      t.isTopPriority ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                    }`}
                    title="Toggle Daily Top 3 Priority"
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${t.status === 'DONE' ? 'line-through text-slate-400' : ''}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-2 mt-0.5">
                      <span>{t.priority}</span>
                      <span>· {t.workspace === 'PROFESSIONAL' ? 'Work' : 'Personal'}</span>
                      {t.scheduledTime && <span>· {t.scheduledTime}</span>}
                      {t.estimatedMinutes && <span>· {t.estimatedMinutes}m</span>}
                      {t.dueAt && <span>· Due {formatShortDate(t.dueAt)}</span>}
                      {t.goal && <span>· Goal: {t.goal.title}</span>}
                      {t.recurrenceRule && t.recurrenceRule !== 'NONE' && (
                        <span>· Repeats {t.recurrenceRule}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/focus?taskId=${t.id}`}
                    title="Focus on this task"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </Link>
                  <select
                    value={t.status}
                    onChange={(e) =>
                      updateTask.mutate({ id: t.id, payload: { status: e.target.value } })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                  >
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="DONE">Done</option>
                  </select>
                  <button
                    onClick={() => deleteTask.mutate(t.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {view === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((col) => (
            <div
              key={col}
              className="rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {col.replace('_', ' ')} ({tasks.filter((t) => t.status === col).length})
              </h2>
              <div className="space-y-2">
                {tasks
                  .filter((t) => t.status === col)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="text-sm font-medium">{t.title}</div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{t.priority}</span>
                        <select
                          value={t.status}
                          onChange={(e) =>
                            updateTask.mutate({ id: t.id, payload: { status: e.target.value } })
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5"
                        >
                          <option value="TODO">To Do</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="DONE">Done</option>
                        </select>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'calendar' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-semibold mb-4">Scheduled Tasks by Due Date</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from(
              tasks.reduce((acc, t) => {
                const key = t.dueAt ? t.dueAt.slice(0, 10) : 'Unscheduled';
                if (!acc.has(key)) acc.set(key, []);
                acc.get(key)!.push(t);
                return acc;
              }, new Map<string, TaskItem[]>())
            )
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dateKey, items]) => (
                <div
                  key={dateKey}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="text-xs font-bold text-brand-600">{dateKey}</div>
                  {items.map((t) => (
                    <div key={t.id} className="text-sm flex justify-between gap-2">
                      <span className={t.status === 'DONE' ? 'line-through text-slate-400' : ''}>
                        {t.title}
                      </span>
                      <span className="text-[11px] text-slate-500">{t.status}</span>
                    </div>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
