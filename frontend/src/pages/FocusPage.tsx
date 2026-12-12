import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Pause, RotateCcw, CheckCircle2, Timer } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

interface FocusData {
  sessions: Array<{
    id: string;
    title: string;
    durationMin: number;
    mode: string;
    workspace: string;
    completedAt: string;
    task?: { id: string; title: string } | null;
  }>;
  todayFocusHours: number;
  weekFocusHours: number;
  todayMinutes: number;
}

const PRESETS = [
  { label: '25m Pomodoro', mins: 25, mode: 'POMODORO' as const },
  { label: '50m Deep Work', mins: 50, mode: 'DEEP_WORK' as const },
  { label: '5m Short Break', mins: 5, mode: 'BREAK' as const },
  { label: '15m Long Break', mins: 15, mode: 'BREAK' as const },
];

export function FocusPage() {
  const [params] = useSearchParams();
  const initialTaskId = params.get('taskId') || '';
  const { showToast } = useAppStore();
  const qc = useQueryClient();

  const [presetIdx, setPresetIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].mins * 60);
  const [running, setRunning] = useState(false);
  const [taskId, setTaskId] = useState(initialTaskId);
  const [customTitle, setCustomTitle] = useState('');
  const [workspace, setWorkspace] = useState<'PERSONAL' | 'PROFESSIONAL'>('PERSONAL');

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', 'open'],
    queryFn: () =>
      apiFetch<Array<{ id: string; title: string; status: string; workspace: string }>>('/tasks'),
  });

  const openTasks = tasks.filter((t) => t.status !== 'DONE');
  const selectedTask = openTasks.find((t) => t.id === taskId);

  const { data: focusData } = useQuery({
    queryKey: ['focus-sessions'],
    queryFn: () => apiFetch<FocusData>('/focus-sessions'),
  });

  const logSession = useMutation({
    mutationFn: (payload: {
      taskId?: string | null;
      title: string;
      durationMin: number;
      mode: 'POMODORO' | 'DEEP_WORK' | 'BREAK';
      workspace: 'PERSONAL' | 'PROFESSIONAL';
    }) => apiFetch('/focus-sessions', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['focus-sessions'] });
      qc.invalidateQueries({ queryKey: ['dashboard-today'] });
      showToast('Focus session logged!');
    },
  });

  const completeTask = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'DONE' }) }),
    onSuccess: () => {
      qc.invalidateQueries();
      setTaskId('');
      showToast('Active task marked complete!');
    },
  });

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const preset = PRESETS[presetIdx];
          logSession.mutate({
            taskId: taskId || null,
            title: selectedTask?.title || customTitle || preset.label,
            durationMin: preset.mins,
            mode: preset.mode,
            workspace: (selectedTask?.workspace as 'PERSONAL' | 'PROFESSIONAL') || workspace,
          });
          return preset.mins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, presetIdx, taskId, selectedTask, customTitle, workspace]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const preset = PRESETS[presetIdx];

  const handleSelectPreset = (idx: number) => {
    setRunning(false);
    setPresetIdx(idx);
    setSecondsLeft(PRESETS[idx].mins * 60);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Focus Mode</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Distraction-free Pomodoro workspace with automatic focus-hour tracking.
          </p>
        </div>

        <div className="flex gap-3">
          <div className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Today</div>
            <div className="text-base font-semibold">{focusData?.todayFocusHours ?? 0} hrs</div>
          </div>
          <div className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">This Week</div>
            <div className="text-base font-semibold">{focusData?.weekFocusHours ?? 0} hrs</div>
          </div>
        </div>
      </div>

      {/* Timer Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 md:p-8 text-center space-y-6 shadow-sm">
        <div className="flex flex-wrap justify-center gap-2">
          {PRESETS.map((p, idx) => (
            <button
              key={p.label}
              type="button"
              onClick={() => handleSelectPreset(idx)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                presetIdx === idx
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="text-6xl md:text-7xl font-bold tracking-tight font-mono text-slate-900 dark:text-white">
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </div>

        {/* Active Task Binding */}
        <div className="max-w-lg mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <select
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            aria-label="Select active task"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="">Free focus (no linked task)</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          {taskId ? (
            <button
              type="button"
              onClick={() => completeTask.mutate(taskId)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-3 py-2"
            >
              <CheckCircle2 className="w-4 h-4" /> Finish Active Task
            </button>
          ) : (
            <div className="flex gap-2">
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Focus label (optional)"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <select
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value as 'PERSONAL' | 'PROFESSIONAL')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
              >
                <option value="PERSONAL">Personal</option>
                <option value="PROFESSIONAL">Work</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            {running ? 'Pause' : 'Start Focus'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(preset.mins * 60);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button
            type="button"
            onClick={() =>
              logSession.mutate({
                taskId: taskId || null,
                title: selectedTask?.title || customTitle || preset.label,
                durationMin: preset.mins,
                mode: preset.mode,
                workspace: (selectedTask?.workspace as 'PERSONAL' | 'PROFESSIONAL') || workspace,
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm font-medium hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          >
            <Timer className="w-4 h-4" /> Log Completed Session
          </button>
        </div>
      </div>

      {/* Focus History */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <h2 className="font-semibold text-base">Focus Session History</h2>
        {!focusData?.sessions.length ? (
          <p className="text-xs text-slate-600 dark:text-slate-300 py-4">
            No focus sessions recorded yet. Start a Pomodoro timer above.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {focusData.sessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium truncate">{s.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {s.mode} · {s.workspace} · {formatShortDate(s.completedAt)}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200 text-xs font-semibold shrink-0">
                  {s.durationMin}m
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
